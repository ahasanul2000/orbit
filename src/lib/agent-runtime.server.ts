// Server-only agent runner: single-turn LLM call with tool loop.
// Used by inbound webhook auto-reply. Not imported by client code.

import type { AiUsageContext } from "@/features/accounting/types"; // [ACCOUNTING · Ahasanul]
import { AGENT_TOOLS, getToolDefs, type AgentToolDef } from "@/lib/agent-tools";
import {
  aiChat,
  AiModelUnavailableError,
  MODEL_NOT_AVAILABLE_MESSAGE,
  resolveAiModel,
} from "@/lib/ai-provider.server";
import { buildMediaContent, type MediaAttachment } from "@/lib/media.server";
import {
  PHOTO_HANDOVER_REASON,
  PHOTO_TURN_RULES,
  type KnowledgePhoto,
} from "@/features/knowledge-images/types"; // [KNOWLEDGE-IMAGES · Ahasanul]

type Msg = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
  name?: string;
};

export type AgentRunResult = {
  content: string;
  escalate: boolean;
  escalate_reason: string | null;
  toolsUsed: string[];
  /** [KNOWLEDGE-IMAGES · Ahasanul] Knowledge base photos to send after the text. */
  photos: KnowledgePhoto[];
};

type ExecuteCtx = {
  workspaceId: string;
  agentId: string | null;
  // orbit admin client (already imported by caller) — passed in to avoid re-import
  orbit: {
    from: (table: string) => any;
    rpc: (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: unknown }>;
  };
  onEscalate: (reason: string) => void;
};

async function retrieveKnowledge(
  orbit: ExecuteCtx["orbit"],
  agentId: string,
  query: string,
  apiKey: string,
  recent: string[] = [],
  photoWords?: () => Promise<string>, // [KNOWLEDGE-IMAGES · Ahasanul]
): Promise<{ text: string; whole: boolean } | null> {
  try {
    // [KNOWLEDGE-CONTEXT · Ahasanul] A small knowledge base is read whole; a large one
    // is searched with the recent messages, keeping every source's best match.
    const { knowledgeContext } = await import("@/features/knowledge-context/context.server");
    return await knowledgeContext({ orbit, agentId, query, recent, apiKey, photoWords });
  } catch (e) {
    console.warn("[retrieveKnowledge] retrieval failed", e);
    return null;
  }
}

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ExecuteCtx,
  apiKey: string,
): Promise<string> {
  try {
    if (name === "get_current_time") {
      return JSON.stringify({ now_utc: new Date().toISOString() });
    }
    if (name === "escalate_to_human") {
      const reason = String(args.reason ?? "user requested human");
      ctx.onEscalate(reason);
      return JSON.stringify({
        ok: true,
        message: "Handoff triggered. Stop replying and let a human take over.",
      });
    }
    if (name === "search_knowledge") {
      if (!ctx.agentId) return JSON.stringify({ error: "no agent" });
      const passages = await retrieveKnowledge(
        ctx.orbit,
        ctx.agentId,
        String(args.query ?? ""),
        apiKey,
      );
      return JSON.stringify({ result: passages ?? "No matching passages." });
    }
    if (name === "list_contacts") {
      const query = String(args.query ?? "").trim();
      if (!query) return JSON.stringify({ contacts: [] });
      const pattern = `%${query.replace(/[%_]/g, "")}%`;
      const { data, error } = await ctx.orbit
        .from("contacts")
        .select("id, full_name, email, phone")
        .eq("workspace_id", ctx.workspaceId)
        .or(`full_name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`)
        .limit(10);
      if (error) return JSON.stringify({ error: String(error) });
      return JSON.stringify({ contacts: data ?? [] });
    }
    if (name === "create_task") {
      const priority = (["low", "medium", "high", "urgent"] as const).includes(
        args.priority as never,
      )
        ? (args.priority as string)
        : "medium";
      const { data, error } = await ctx.orbit
        .from("tasks")
        .insert({
          workspace_id: ctx.workspaceId,
          title: String(args.title ?? "Untitled"),
          description: args.description ? String(args.description) : null,
          priority,
          status: "todo",
        })
        .select("id, title")
        .single();
      if (error) return JSON.stringify({ error: String(error) });
      return JSON.stringify({ task: data });
    }
    if (name === "web_search") {
      const query = String(args.query ?? "");
      const res = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&no_redirect=1`,
      );
      if (!res.ok) return JSON.stringify({ error: `search failed ${res.status}` });
      const json = (await res.json()) as {
        AbstractText?: string;
        AbstractURL?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      const related = (json.RelatedTopics ?? [])
        .slice(0, 5)
        .map((t) => ({ text: t.Text, url: t.FirstURL }))
        .filter((t) => t.text);
      return JSON.stringify({ summary: json.AbstractText, source: json.AbstractURL, related });
    }
    return JSON.stringify({ error: `unknown tool ${name}` });
  } catch (e) {
    return JSON.stringify({ error: e instanceof Error ? e.message : "tool failed" });
  }
}

export async function runAgentTurn(params: {
  model: string;
  temperature: number;
  systemPrompt: string;
  userText: string;
  /** Media on this turn. When present the caller has already switched `model`
   *  to one that can read it — see the vision handoff in meta-webhook.server. */
  attachments?: MediaAttachment[];
  /** False when this turn's model cannot see media; the attachments are then
   *  described rather than sent. */
  canReadMedia?: boolean;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  toolIds: string[];
  workspaceId: string;
  agentId: string;
  orbit: ExecuteCtx["orbit"];
  /** [ACCOUNTING · Ahasanul] Who the reply is billed to (its Page or channel). */
  usage?: AiUsageContext;
  /** [KNOWLEDGE-IMAGES · Ahasanul] True where the caller sends `photos` after
   *  the text, so the AI is told how to send knowledge base photos. */
  sendsPhotos?: boolean;
  /** When true, this turn is a public social comment where pricing and catalog specs must not be disclosed. */
  publicCommentHidePrice?: boolean;
  /** Explicit language detected from the customer's message (Bengali, Banglish, or English). */
  customerLanguage?: "bengali" | "banglish" | "english";
}): Promise<AgentRunResult> {
  // [COMMON-REPLIES · Ahasanul] A common question with a fixed answer goes out
  // at once, without the AI. Any problem here returns null and the AI answers.
  const { findCommonReply } = await import("@/features/common-replies/common-replies.server");
  const common = await findCommonReply({
    agentId: params.agentId,
    workspaceId: params.workspaceId,
    text: params.userText,
  });
  if (common)
    return { content: common, escalate: false, escalate_reason: null, toolsUsed: [], photos: [] };

  const resolvedModel = await resolveAiModel(params.model);
  const apiKey = resolvedModel.apiKey ?? "";

  const enabledTools: AgentToolDef[] = getToolDefs(params.toolIds);
  const toolsUsed: string[] = [];
  let escalate = false;
  let escalateReason: string | null = null;

  const ctx: ExecuteCtx = {
    workspaceId: params.workspaceId,
    agentId: params.agentId,
    orbit: params.orbit,
    onEscalate: (reason) => {
      escalate = true;
      escalateReason = reason;
    },
  };

  // With media the user turn becomes a content array (text plus the media
  // itself); without it, the plain string the rest of the code expects.
  const userContent =
    params.attachments && params.attachments.length > 0
      ? await buildMediaContent(params.userText, params.attachments, params.canReadMedia ?? true)
      : params.userText;

  const convo: Msg[] = [
    { role: "system", content: params.systemPrompt || "You are a helpful assistant." },
    ...(params.history ?? []).map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: userContent as unknown as string },
  ];

  // [KNOWLEDGE-IMAGES · Ahasanul] The customer's photo, as the model sees it.
  const photoParts = Array.isArray(userContent)
    ? userContent.filter((p) => p.type === "image_url")
    : [];
  const knowledgeImages = await import("@/features/knowledge-images/reply.server");
  if (photoParts.length > 0) {
    const { addAfterInstructions } = await import("@/features/knowledge-context/context.server");
    addAfterInstructions(convo, { role: "system", content: PHOTO_TURN_RULES });
  }

  // Implicit RAG when no search_knowledge tool is enabled
  let hasKnowledge = false; // [KNOWLEDGE-CONTEXT · Ahasanul]
  if (!params.toolIds.includes("search_knowledge")) {
    const knowledge = await retrieveKnowledge(
      params.orbit,
      params.agentId,
      params.userText,
      apiKey || "",
      // [KNOWLEDGE-CONTEXT · Ahasanul] the customer's earlier messages, for short follow-ups
      (params.history ?? []).filter((h) => h.role === "user").map((h) => h.content),
      // [KNOWLEDGE-IMAGES · Ahasanul] a large knowledge base is also searched for what the photo shows
      photoParts.length > 0
        ? () =>
            knowledgeImages.photoSearchWords({
              model: params.model,
              images: photoParts,
              usage: params.usage,
            })
        : undefined,
    );
    if (knowledge) {
      hasKnowledge = true;
      const { addAfterInstructions, knowledgeNote } = await import(
        "@/features/knowledge-context/context.server"
      );
      const note: Msg = {
        role: "system",
        content: knowledgeNote(knowledge.text, params.sendsPhotos), // [KNOWLEDGE-IMAGES · Ahasanul]
      };
      // [KNOWLEDGE-CONTEXT · Ahasanul] The whole knowledge base is the same every
      // reply, so it goes first and the AI provider caches it; search results
      // change with the question, so they go after the instructions.
      if (knowledge.whole) convo.unshift(note);
      else addAfterInstructions(convo, note);
    }
  }

  // Dynamic Inventory & Services Context Injection
  if (!params.publicCommentHidePrice) {
    try {
      const { getCatalogContextForAi } = await import("@/lib/inventory-ai.server");
      const catalogContext = await getCatalogContextForAi(params.workspaceId, params.userText, {
        hasAttachments: Boolean(params.attachments && params.attachments.length > 0),
        attachmentKinds: params.attachments?.map((a) => a.type),
        channelId: params.usage?.integrationId,
      });
      // [KNOWLEDGE-CONTEXT · Ahasanul]
      const { KNOWLEDGE_FIRST, addAfterInstructions } = await import(
        "@/features/knowledge-context/context.server"
      );
      if (catalogContext) {
        // [KNOWLEDGE-CONTEXT · Ahasanul] after the knowledge base and instructions,
        // which then stay the same every reply and are cached
        addAfterInstructions(convo, {
          role: "system",
          // [KNOWLEDGE-CONTEXT · Ahasanul] the knowledge base wins over the catalog's notices
          content: hasKnowledge
            ? `${catalogContext}\n\n${KNOWLEDGE_FIRST}`
            : catalogContext,
        });
      }
    } catch (err) {
      console.warn("[agent-runtime] catalog context injection skipped:", err);
    }

    // In private turns (Messenger, Instagram DM, Webchat):
    // Smart Marketing Protocol: Proactively redirect competitor or off-topic inquiries to our own catalog
    try {
      const { addAfterInstructions: addSmartMarketing } = await import(
        "@/features/knowledge-context/context.server"
      );
      addSmartMarketing(convo, {
        role: "system",
        content: [
          "[SMART MARKETING PROTOCOL - COMPETITOR & OFF-TOPIC REDIRECTION]:",
          "- If the customer asks about a competitor brand, competitor company, or an unlisted/unrelated product or service:",
          "  1. Politely and professionally clarify that this official page specializes in our verified products and services (do not guess, endorse, or criticize the competitor).",
          "  2. Proactively recommend the closest matching or best alternative product/service from our verified catalog with pricing and key benefits.",
          "  3. Warmly invite the customer to ask any questions about our offerings or place an order.",
        ].join("\n"),
      });
    } catch (err) {
      console.warn("[agent-runtime] competitor redirection note skipped:", err);
    }
  } else {
    // For public comment turn where pricing is hidden:
    // Append a strict un-overrideable system directive at the end of the system block.
    const { addAfterInstructions } = await import(
      "@/features/knowledge-context/context.server"
    );
    addAfterInstructions(convo, {
      role: "system",
      content: [
        "[STRICT PUBLIC COMMENT PRIVACY DIRECTIVE]:",
        "- This reply is a PUBLIC comment under a Facebook or Instagram post, visible to all users.",
        "- STRICT PRIVACY RULE: NEVER disclose, quote, or mention any product or service price, cost, rate, MRP, or detailed specifications in this public reply.",
        "- If the customer asked a question or inquiry (price, booking, availability, specs, order): output 1 short, polite sentence thanking them and telling them to check their inbox.",
        "- If the customer wrote a compliment, greeting, or casual remark without a question: warmly thank them and do NOT mention checking inbox.",
        "- If the customer's comment contains negative feedback, service/quality complaints, slurs, insults, or fraud accusations: output [no-reply] so the system auto-hides it under Meta policies.",
      ].join("\n"),
    });
  }

  let detectedLang = params.customerLanguage;
  if (!detectedLang && params.userText) {
    const { detectCustomerLanguage } = await import("@/features/human-touch/comment-reply.server");
    detectedLang = detectCustomerLanguage(params.userText);
  }

  if (detectedLang) {
    const { addAfterInstructions } = await import(
      "@/features/knowledge-context/context.server"
    );
    const langMandate =
      detectedLang === "english"
        ? [
            "[STRICT LANGUAGE MANDATE]:",
            "- The customer wrote their message in ENGLISH.",
            "- You MUST write your entire response STRICTLY IN ENGLISH.",
            "- ABSOLUTELY NEVER reply in Banglish (do NOT use words like 'apnar', 'jonno', 'dhonnobad', 'bistarito', 'taka', etc.) and NEVER use Bengali script.",
          ].join("\n")
        : [
            "[STRICT LANGUAGE MANDATE]:",
            `- The customer wrote their message in ${
              detectedLang === "bengali"
                ? "BENGALI SCRIPT (বাংলা বর্ণমালা)"
                : "BANGLISH / Romanized Bengali (রোমান হরফে বাংলা)"
            }.`,
            "- You MUST write your entire response STRICTLY IN PROPER BENGALI SCRIPT (বাংলা হরফে/বাংলা বর্ণমালায়).",
            "- ABSOLUTELY NEVER reply in Banglish using English letters (do NOT write 'apnar', 'dhonnobad', 'bistarito', etc.). Always use proper Bengali script (যেমন: 'ধন্যবাদ', 'আপনার', 'বিস্তারিত').",
            "- Do NOT reply in English.",
          ].join("\n");
    addAfterInstructions(convo, {
      role: "system",
      content: langMandate,
    });
  }

  for (let step = 0; step < 4; step++) {
    const body: Record<string, unknown> = {
      model: params.model,
      temperature: params.temperature,
      messages: convo,
    };
    if (enabledTools.length) {
      body.tools = enabledTools.map((t) => t.openai);
      body.tool_choice = "auto";
    }

    const res = await aiChat(body, params.usage); // [ACCOUNTING · Ahasanul]
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).trim();
      if (res.status === 503 && detail === MODEL_NOT_AVAILABLE_MESSAGE) {
        throw new AiModelUnavailableError();
      }
      console.error("[agent runtime] provider request failed", {
        model: params.model,
        status: res.status,
        detail: detail.slice(0, 500),
      });
      throw new Error(`AI provider request failed (${res.status})`);
    }

    const json = (await res.json()) as {
      choices?: Array<{
        message?: {
          content: string | null;
          tool_calls?: Array<{
            id: string;
            type: "function";
            function: { name: string; arguments: string };
          }>;
        };
      }>;
    };
    const msg = json.choices?.[0]?.message;
    if (!msg) break;

    if (msg.tool_calls && msg.tool_calls.length > 0) {
      convo.push({ role: "assistant", content: msg.content ?? "", tool_calls: msg.tool_calls });
      for (const call of msg.tool_calls) {
        const def = AGENT_TOOLS.find((t) => t.openai.function.name === call.function.name);
        if (def) toolsUsed.push(def.id);
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(call.function.arguments || "{}");
        } catch {
          /* ignore */
        }
        const result = await executeTool(call.function.name, parsed, ctx, apiKey ?? "");
        convo.push({
          role: "tool",
          tool_call_id: call.id,
          name: call.function.name,
          content: result,
        });
      }
      continue;
    }

    // [KNOWLEDGE-IMAGES · Ahasanul] Photo and handover tags come out of the text.
    // A photo the AI can't answer about (it asked for the team, or said
    // nothing) goes to the team instead of leaving the customer unanswered.
    const reply = await knowledgeImages.finishReply(msg.content ?? "", {
      agentId: params.agentId,
      sendsPhotos: Boolean(params.sendsPhotos),
    });
    if (!escalate && (reply.handover || (photoParts.length > 0 && !reply.text && !reply.photos.length))) {
      escalate = true;
      escalateReason = PHOTO_HANDOVER_REASON;
    }
    return {
      content: reply.text,
      escalate,
      escalate_reason: escalateReason,
      toolsUsed,
      photos: reply.photos,
    };
  }

  throw new Error("AI provider returned no reply");
}

export function isWithinBusinessHours(bh: unknown): boolean {
  if (!bh || typeof bh !== "object") return true;
  const b = bh as {
    always?: boolean;
    tz?: string;
    days?: Record<string, { start: string; end: string } | null>;
  };
  if (b.always) return true;
  if (!b.days) return true;
  const tz = b.tz || "UTC";
  const now = new Date();
  // Get parts in the given timezone
  let hour = 0;
  let minute = 0;
  let weekday = "mon";
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    for (const p of fmt.formatToParts(now)) {
      if (p.type === "weekday") weekday = p.value.toLowerCase().slice(0, 3);
      if (p.type === "hour") hour = Number(p.value);
      if (p.type === "minute") minute = Number(p.value);
    }
  } catch {
    /* fallback UTC */
  }
  const dayRule = b.days[weekday];
  if (!dayRule) return false;
  const [sH, sM] = dayRule.start.split(":").map(Number);
  const [eH, eM] = dayRule.end.split(":").map(Number);
  const curr = hour * 60 + minute;
  const start = sH * 60 + sM;
  const end = eH * 60 + eM;
  return curr >= start && curr < end;
}

export function matchHandoffKeyword(text: string, keywords: string[]): string | null {
  if (!keywords?.length) return null;
  const t = text.toLowerCase();
  for (const kw of keywords) {
    const k = kw.trim().toLowerCase();
    if (k && t.includes(k)) return kw;
  }
  return null;
}
