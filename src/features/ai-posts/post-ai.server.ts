// The AI side of AI Posts: writing the post in a chat, and drawing its image.
//
// Text goes straight to OpenRouter's strongest models when OpenRouter is on;
// otherwise through the same aiChat() the agents use, on whichever provider has
// a key. Images need a model that can
// draw, which none of the chat models can: through OpenRouter when it is on,
// otherwise straight to Gemini's image models on the Gemini key saved for chat.

import { sql } from "@/lib/db.server";
import {
  AiModelUnavailableError,
  REMOTE_MODELS,
  aiChat,
  aiProviderStatus,
  openRouterGateway,
  openRouterModelId,
  ownBrands,
  resolveAiModel,
} from "@/lib/ai-provider.server";

import { observeUsage, recordUsage, usageFromJson } from "@/features/accounting/record.server";
import type { AiUsageContext } from "@/features/accounting/types";
// [BYOK · Ahasanul] A workspace on its own keys writes and draws with them.
import { getAiAccess } from "@/features/byok/access.server";
import { ownCredentials, type OwnCredentials } from "@/features/byok/keys.server";

import { draftForHistory, parseModelAnswer, type ModelAnswer } from "./parse";
import { saveImage } from "./storage.server";
import type { ChatMessage } from "./types";

/* ------------------------------------------------------------------ */
/*  Choosing a model                                                   */
/* ------------------------------------------------------------------ */

// Best writers first. Only ids that exist in REMOTE_MODELS are usable.
const TEXT_MODEL_PREFERENCE = [
  "google/gemini-3.6-flash",
  "google/gemini-3.5-flash",
  "openai/gpt-5.6-terra",
  "anthropic/claude-sonnet-5",
  "openai/gpt-5.6-sol",
  "anthropic/claude-haiku-4.5",
  "google/gemini-3.5-flash-lite",
  "deepseek/deepseek-chat",
  "qwen/qwen-plus",
];

// With OpenRouter on, posts are written by the strongest models on that one
// key, asked by exact name: no free-tier key in front, no stepping down a
// brand's chain. Best first; the next answers when one is busy.
const OPENROUTER_TEXT_MODELS = [
  "openai/gpt-5.6-sol",
  "anthropic/claude-opus-5.5",
  "google/gemini-3.8-flash",
];

// A model that hasn't answered by then is treated as busy and the next is
// asked, so one slow model can't keep the chat waiting for minutes.
const TEXT_TIMEOUT_MS = 30_000;

// These can look at a photo the user attaches; the others only read text.
const VISION_PROVIDERS = new Set(["gemini", "openai", "anthropic"]);

type TextModel = { id: string; provider: string };

// How many models to try before giving up, when the first is overloaded.
const MAX_TEXT_ATTEMPTS = 3;

/** Models to try, best first. The provider switch in Settings decides what
 *  customers may pick for their agents; it does not mean the key stopped
 *  working. So any provider with a key will do here. */
async function textModelCandidates(): Promise<TextModel[]> {
  const [status, gateway] = await Promise.all([aiProviderStatus(), openRouterGateway()]);
  const override = process.env.AI_POSTS_TEXT_MODEL?.trim();
  const preference = gateway ? OPENROUTER_TEXT_MODELS : TEXT_MODEL_PREFERENCE;
  const ids = override && REMOTE_MODELS[override] ? [override, ...preference] : preference;
  const candidates: TextModel[] = [];
  for (const id of new Set(ids)) {
    const provider = REMOTE_MODELS[id]?.provider;
    // With OpenRouter on, every model answers on its one key.
    if (provider && (gateway || status[provider]?.hasKey)) candidates.push({ id, provider });
  }
  if (candidates.length === 0) {
    throw new Error(
      "No AI provider is set up yet. Ask your platform admin to add an OpenRouter or Gemini key in Settings.",
    );
  }
  return candidates.slice(0, MAX_TEXT_ATTEMPTS);
}

/** One model, one try. Through OpenRouter by exact name when it is on, so the
 *  model asked is the model that answers; otherwise through aiChat(). */
async function askTextModel(
  model: TextModel,
  body: Record<string, unknown>,
  gateway: { apiKey: string; baseUrl: string } | null,
  usage: AiUsageContext,
): Promise<Response> {
  const routed = gateway ? openRouterModelId(model.id) : null;
  if (!gateway || !routed) return aiChat(body, usage);
  try {
    const res = await fetch(`${gateway.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${gateway.apiKey}`,
        "X-Title": "Orbit Chatbot",
      },
      body: JSON.stringify({ ...body, model: routed, usage: { include: true } }),
      signal: AbortSignal.timeout(TEXT_TIMEOUT_MS),
    });
    // [ACCOUNTING · Ahasanul] Billed to the person writing the post.
    return observeUsage(res, { ...usage, model: routed, route: "openrouter" });
  } catch (error) {
    // Timed out or unreachable: let the next model answer.
    return new Response(String((error as Error)?.message ?? error), { status: 504 });
  }
}

/** Overloaded or rate-limited: another model may well answer. */
function worthRetrying(status: number): boolean {
  return status === 429 || status === 404 || status >= 500;
}

/* ------------------------------------------------------------------ */
/*  Business context                                                   */
/* ------------------------------------------------------------------ */

const KNOWLEDGE_BUDGET = 6000;
const PER_SOURCE_LIMIT = 1500;

/** What the workspace has taught Orbit about itself, trimmed to fit. Plain
 *  text rather than a vector search: a post needs the gist of the business
 *  (offers, products, tone), not the answer to one question. */
async function businessContext(workspaceId: string): Promise<string> {
  const [{ rows: ws }, { rows: sources }] = await Promise.all([
    sql<{ name: string }>(`select name from public.workspaces where id = $1`, [workspaceId]),
    sql<{ title: string; content: string | null }>(
      `select title, content from public.knowledge_sources
       where workspace_id = $1 and status = 'ready' and coalesce(content, '') <> ''
       order by updated_at desc limit 20`,
      [workspaceId],
    ),
  ]);

  const parts: string[] = [];
  if (ws[0]?.name) parts.push(`Business name: ${ws[0].name}`);

  let used = 0;
  for (const s of sources) {
    if (used >= KNOWLEDGE_BUDGET) break;
    const text = (s.content ?? "").replace(/\s+/g, " ").trim().slice(0, PER_SOURCE_LIMIT);
    const piece = `## ${s.title}\n${text}`;
    parts.push(piece.slice(0, KNOWLEDGE_BUDGET - used));
    used += piece.length;
  }
  return parts.join("\n\n");
}

/* ------------------------------------------------------------------ */
/*  Writing the post                                                   */
/* ------------------------------------------------------------------ */

function systemPrompt(context: string, now: Date, timeZone: string): string {
  const localNow = now.toLocaleString("en-GB", { timeZone, dateStyle: "full", timeStyle: "short" });
  return `You are the social media writer inside Orbit, helping a business create Facebook and Instagram posts.

Talk with the user like a helpful colleague. When they give an idea, a photo, or ask you to come up with something, write a ready-to-publish post.

ALWAYS answer with one JSON object and nothing else:
{
  "reply": "short message to the user, in the language they wrote in",
  "draft": null or {
    "caption": "the full post text, ready to publish",
    "image": "new" | "keep" | "uploaded" | "none",
    "image_prompt": "English description of the picture to generate (only when image is \\"new\\")",
    "platforms": ["facebook", "instagram"],
    "scheduled_at": "ISO 8601 date-time with offset"
  }
}

Rules:
- draft is null only when the user is asking a question or chatting, not asking for a post.
- When they ask to change a draft ("shorter", "more formal", "new picture"), return the whole updated draft.
- Write the caption in the language the user asks for; if they don't say, use the language of their message. Bangla, English or a mix are all fine.
- Keep it natural for social media: a hook in the first line, short paragraphs, a clear call to action, a few relevant emojis and 3-6 hashtags at the end.
- Use only facts from the user's message and the business information below. Never invent prices, discounts, dates, phone numbers or addresses. If something important is missing, write around it or ask in "reply".
- image: "new" to generate a picture, "keep" to reuse the current draft's picture, "uploaded" to use the photo the user attached, "none" for a text-only post. Posts do better with a picture, so prefer "new" or "uploaded" unless they ask for text only.
- image_prompt: describe a clean, eye-catching square image — subject, setting, style, colours, mood. Avoid words or letters inside the image unless the user asks for them. Don't include real people's faces or logos you haven't been given.
- platforms: both by default. Instagram cannot post without an image, so if image is "none" use ["facebook"].
- scheduled_at: if the user names a time, use it. Otherwise suggest a good time in the next 1-7 days, usually 11:00-13:00 or 19:00-21:00 local time. Must be in the future.

Current time: ${localNow} (${timeZone}).

Business information:
${context || "(The business has not added anything to its Knowledge Base yet.)"}`;
}

type OpenAiMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
};

function historyMessages(history: ChatMessage[]): OpenAiMessage[] {
  return history.slice(-12).map((m) => {
    if (m.role === "assistant") {
      const draft = m.draft ? `\nDRAFT: ${draftForHistory(m.draft)}` : "";
      return { role: "assistant", content: `${m.content}${draft}` };
    }
    const photo = m.image_url ? "\n[The user attached a photo]" : "";
    return { role: "user", content: `${m.content}${photo}` };
  });
}

function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part ? String(part.text) : ""))
      .join("");
  }
  return "";
}

/** [BYOK · Ahasanul] Text models for a workspace on its own keys: its brands,
 *  in the usual order. aiChat() picks the model inside each brand. */
const BRAND_PROVIDER: Record<string, string> = {
  chatgpt: "openai",
  claude: "anthropic",
  gemini: "gemini",
  deepseek: "deepseek",
  qwen: "qwen",
  openrouter: "gemini",
};
function ownTextCandidates(brands: string[]): TextModel[] {
  return brands.slice(0, MAX_TEXT_ATTEMPTS).map((b) => ({
    id: `brand/${b}`,
    provider: BRAND_PROVIDER[b] ?? "gemini",
  }));
}

export async function writePost(params: {
  workspaceId: string;
  history: ChatMessage[];
  message: string;
  /** A photo attached to this message, as a data URL. */
  imageDataUrl: string | null;
  hasUpload: boolean;
  hasPreviousImage: boolean;
  timeZone: string;
  /** Who the AI's cost is billed to. */
  userId?: string | null;
}): Promise<ModelAnswer> {
  const [orbitCandidates, context, orbitGateway, access] = await Promise.all([
    textModelCandidates(),
    businessContext(params.workspaceId),
    openRouterGateway(),
    getAiAccess(params.workspaceId),
  ]);
  // [BYOK · Ahasanul] On its own keys, the workspace's brands answer through
  // aiChat() (which routes to those keys); Orbit's gateway isn't used.
  if (access.effective === "off") throw new Error(access.off_reason ?? "AI replies are off.");
  const own = access.effective === "own";
  const gateway = own ? null : orbitGateway;
  const candidates = own
    ? ownTextCandidates(ownBrands(await ownCredentials(params.workspaceId).catch(() => ({}))))
    : orbitCandidates;
  const now = new Date();
  const text = params.message.trim() || "Create a post from this photo.";
  const system = systemPrompt(context, now, params.timeZone);
  const history = historyMessages(params.history);

  let lastStatus = 0;
  for (const model of candidates) {
    const canSee = VISION_PROVIDERS.has(model.provider);
    const userContent: OpenAiMessage["content"] =
      params.imageDataUrl && canSee
        ? [
            { type: "text", text },
            { type: "image_url", image_url: { url: params.imageDataUrl } },
          ]
        : params.imageDataUrl
          ? `${text}\n[The user attached a photo]`
          : text;

    const body: Record<string, unknown> = {
      model: model.id,
      temperature: 0.8,
      messages: [
        { role: "system", content: system },
        ...history,
        { role: "user", content: userContent },
      ],
    };
    // Asking for JSON outright keeps Gemini and OpenAI from wrapping it in prose.
    if (model.provider === "gemini" || model.provider === "openai") {
      body.response_format = { type: "json_object" };
    }

    const res = await askTextModel(model, body, gateway, {
      workspaceId: params.workspaceId,
      userId: params.userId ?? null,
      feature: "ai_post_text",
    });
    if (!res.ok) {
      lastStatus = res.status;
      const detail = await res.text().catch(() => "");
      console.error("[ai-posts] text model failed", model.id, res.status, detail.slice(0, 300));
      if (worthRetrying(res.status)) continue;
      break;
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
    const answer = messageText(json.choices?.[0]?.message?.content);

    return parseModelAnswer(answer, {
      hasUpload: params.hasUpload,
      hasPreviousImage: params.hasPreviousImage,
      now,
    });
  }

  if (lastStatus === 429 || lastStatus === 503) {
    throw new Error("The AI is busy right now. Please try again in a minute.");
  }
  throw new Error("The AI couldn't write the post just now. Please try again.");
}

/* ------------------------------------------------------------------ */
/*  Drawing the image                                                  */
/* ------------------------------------------------------------------ */

// Cheapest first. AI_POSTS_IMAGE_MODEL puts a specific one in front.
const IMAGE_MODELS = [
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image",
  "gemini-2.5-flash-image",
];

const GEMINI_NATIVE_BASE = "https://generativelanguage.googleapis.com/v1beta";

export class ImageGenerationError extends Error {}

/** The Gemini key saved for chat, and the native endpoint beside the
 *  OpenAI-compatible one chat uses. */
async function geminiCredentials(): Promise<{ apiKey: string; base: string }> {
  for (const id of [
    "google/gemini-3.6-flash",
    "google/gemini-3.5-flash",
    "google/gemini-3.5-flash-lite",
  ]) {
    try {
      const resolved = await resolveAiModel(id);
      if (resolved.provider === "gemini") {
        const base =
          resolved.endpoint.match(/^(.*)\/openai\/chat\/completions$/)?.[1] ?? GEMINI_NATIVE_BASE;
        return { apiKey: resolved.apiKey, base };
      }
    } catch (error) {
      if (!(error instanceof AiModelUnavailableError)) throw error;
    }
  }
  throw new ImageGenerationError(
    "Image generation needs a Gemini key. Ask your platform admin to add one in Settings.",
  );
}

type GeminiImageResponse = {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }>;
    };
  }>;
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { code?: number; message?: string };
};

const IMAGE_TIMEOUT_MS = 60_000;

// OpenRouter's ids for the same image models, cheapest first.
const OPENROUTER_IMAGE_MODELS = [
  "google/gemini-3.1-flash-image",
  "google/gemini-3.1-flash-lite-image",
  "google/gemini-2.5-flash-image",
];

type OpenRouterImageResponse = {
  choices?: Array<{
    message?: { content?: unknown; images?: Array<{ image_url?: { url?: string } }> };
  }>;
  error?: { code?: number; message?: string };
};

/** Turns a data URL (or, rarely, a plain link) from OpenRouter into bytes. */
async function imageBytes(url: string): Promise<{ bytes: Buffer; mime: string } | null> {
  const data = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(url);
  if (data) return { bytes: Buffer.from(data[2], "base64"), mime: data[1].toLowerCase() };
  if (!/^https:\/\//.test(url)) return null;
  const res = await fetch(url);
  if (!res.ok) return null;
  return {
    bytes: Buffer.from(await res.arrayBuffer()),
    mime: res.headers.get("content-type")?.split(";")[0] ?? "image/png",
  };
}

async function generateImageViaOpenRouter(
  workspaceId: string,
  prompt: string,
  gateway: { apiKey: string; baseUrl: string },
  userId: string | null,
  /** [BYOK · Ahasanul] Drawn on the workspace's own OpenRouter key. */
  ownKey = false,
): Promise<string> {
  const override = process.env.AI_POSTS_IMAGE_MODEL?.trim();
  const preferred = override ? (override.includes("/") ? override : `google/${override}`) : null;
  const models = preferred
    ? [preferred, ...OPENROUTER_IMAGE_MODELS.filter((m) => m !== preferred)]
    : OPENROUTER_IMAGE_MODELS;
  const endpoint = `${gateway.baseUrl.replace(/\/$/, "")}/chat/completions`;

  let lastProblem = "The image couldn't be created. Please try again.";
  for (const model of models) {
    // A drawing normally takes 10–20 seconds; past this, try the next model
    // instead of leaving the user waiting.
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${gateway.apiKey}`,
        "X-Title": "Orbit Chatbot",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "user", content: `${prompt}\n\nSquare social media image, high quality.` },
        ],
        modalities: ["image", "text"],
        image_config: { aspect_ratio: "1:1" },
      }),
    }).catch((error: unknown) => {
      console.error("[ai-posts] OpenRouter image timed out", model, (error as Error)?.message);
      return null;
    });
    if (!res) {
      lastProblem = "The image took too long. Please try again.";
      continue;
    }
    const json = (await res.json().catch(() => ({}))) as OpenRouterImageResponse;
    // [ACCOUNTING · Ahasanul] A drawing is billed whether or not it came back usable.
    if (res.ok) {
      void recordUsage(
        { workspaceId, userId, feature: "ai_post_image", model, route: "openrouter", ownKey },
        usageFromJson(json as Parameters<typeof usageFromJson>[0]),
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new ImageGenerationError(
        "The OpenRouter key was rejected. Check it in Settings → Model API keys.",
      );
    }
    if (res.status === 402) {
      throw new ImageGenerationError(
        "OpenRouter has run out of credit. Add credit at openrouter.ai, then try again.",
      );
    }
    if (res.status === 429) {
      throw new ImageGenerationError("The image service is busy. Please try again in a minute.");
    }
    if (res.status === 404 || res.status === 400) {
      // This model isn't available (or doesn't draw) on this account; try the next.
      console.error("[ai-posts] OpenRouter image model unavailable", model, json.error?.message);
      continue;
    }
    if (!res.ok) {
      console.error("[ai-posts] OpenRouter image failed", model, res.status, json.error?.message);
      continue;
    }

    const url = json.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    const image = url ? await imageBytes(url) : null;
    if (!image) {
      lastProblem = "The AI didn't return an image. Try describing it differently.";
      continue;
    }
    const mime = ["image/jpeg", "image/webp"].includes(image.mime) ? image.mime : "image/png";
    return saveImage(workspaceId, image.bytes, mime);
  }
  throw new ImageGenerationError(lastProblem);
}

/** Draws one square image and stores it. Returns the relative /uploads path. */
export async function generateImage(
  workspaceId: string,
  prompt: string,
  /** Who the drawing is billed to. */
  userId: string | null = null,
): Promise<string> {
  // [BYOK · Ahasanul] On its own keys: its OpenRouter key, else its Gemini key.
  const access = await getAiAccess(workspaceId);
  if (access.effective === "off") throw new ImageGenerationError(access.off_reason ?? "AI is off.");
  let ownKey = false;
  let own: OwnCredentials = {};
  if (access.effective === "own") {
    own = await ownCredentials(workspaceId).catch(() => ({}));
    if (own.openrouter) {
      return generateImageViaOpenRouter(
        workspaceId,
        prompt,
        {
          apiKey: own.openrouter.apiKey,
          baseUrl: own.openrouter.baseUrl ?? "https://openrouter.ai/api/v1",
        },
        userId,
        true,
      );
    }
    if (!own.gemini) {
      throw new ImageGenerationError(
        "Images need a Gemini or OpenRouter key. Add one under My API keys, or switch to Orbit AI.",
      );
    }
    ownKey = true;
  }

  const gateway = ownKey ? null : await openRouterGateway();
  if (gateway) return generateImageViaOpenRouter(workspaceId, prompt, gateway, userId);

  const { apiKey, base } = ownKey
    ? { apiKey: own.gemini!.apiKey, base: GEMINI_NATIVE_BASE }
    : await geminiCredentials();
  const override = process.env.AI_POSTS_IMAGE_MODEL?.trim();
  const models = override
    ? [override, ...IMAGE_MODELS.filter((m) => m !== override)]
    : IMAGE_MODELS;

  let lastProblem = "The image couldn't be created. Please try again.";
  for (const model of models) {
    const res = await fetch(`${base}/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: `${prompt}\n\nSquare social media image, high quality.` }],
          },
        ],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
      }),
    });
    const json = (await res.json().catch(() => ({}))) as GeminiImageResponse;
    // [ACCOUNTING · Ahasanul] Gemini reports tokens; the price comes from the price list.
    if (res.ok) {
      void recordUsage(
        {
          workspaceId,
          userId,
          feature: "ai_post_image",
          model: `google/${model}`,
          route: "direct",
          ownKey,
        },
        {
          input: json.usageMetadata?.promptTokenCount ?? 0,
          output: json.usageMetadata?.candidatesTokenCount ?? 0,
          cost: null,
          model: null,
        },
      );
    }

    if (res.status === 404) continue; // this key has no such model; try the next
    if (res.status === 429) {
      // "limit: 0" means the key is on the free tier, which cannot draw at all.
      if (json.error?.message?.includes("limit: 0")) {
        lastProblem =
          "Image generation isn't enabled on this Gemini key. Turn on billing for the key in Google AI Studio, then try again.";
        continue;
      }
      throw new ImageGenerationError("The image service is busy. Please try again in a minute.");
    }
    if (!res.ok) {
      console.error("[ai-posts] image model failed", model, res.status, json.error?.message);
      lastProblem = "The image couldn't be created. Please try again.";
      continue;
    }

    const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (!part?.inlineData?.data) {
      if (json.promptFeedback?.blockReason || json.candidates?.[0]?.finishReason === "SAFETY") {
        throw new ImageGenerationError(
          "The AI declined to draw that picture. Try describing it differently.",
        );
      }
      lastProblem = "The AI didn't return an image. Please try again.";
      continue;
    }

    const returned = part.inlineData.mimeType ?? "";
    const mime = ["image/jpeg", "image/webp"].includes(returned) ? returned : "image/png";
    return saveImage(workspaceId, Buffer.from(part.inlineData.data, "base64"), mime);
  }
  throw new ImageGenerationError(lastProblem);
}
