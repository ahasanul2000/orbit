// [HUMAN-TOUCH · Ahasanul] Comment automation answers with the Page's own AI
// agent, the same one that replies in Messenger: its prompt, knowledge base,
// model and common replies, plus the Page's name and Sir/Ma'am. On top of that
// it gets a few rules for comments (public, short, no personal details).
//
// Returns null when the Page has no active agent; the caller then uses its
// own prompt, as before.

import { runAgentTurn } from "@/lib/agent-runtime.server";
import { sql } from "@/lib/db.server";
import { graphGet } from "@/lib/meta.server";

import { humanTouchPrompt, prepareHumanTouch } from "./human-touch.server";
import { callableNumbers, plainText } from "./types";

type Agent = { id: string; model: string; temperature: number | string; system_prompt: string };

export type CommentReplyInput = {
  kind: "public" | "dm";
  workspaceId: string;
  integrationId: string;
  platform: "facebook" | "instagram" | string;
  /** The agent chosen in the automation settings, if any. */
  settingsAgentId?: string | null;
  credentials: { access_token?: string; page_id?: string } | null;
  externalAccountId?: string | null;
  senderName?: string | null;
  message: string;
  postCaption?: string | null;
  /** The post's id on Facebook/Instagram, to read its text when we haven't saved it. */
  externalPostId?: string | null;
  /** Earlier comments in the thread (public replies only). */
  history?: { role: "user" | "assistant"; content: string }[];
  /** The automation's own instructions, kept as extra guidance. */
  extraInstructions?: string | null;
  /** Direct linked inventory product for this post, if matched. */
  linkedProduct?: {
    id: string;
    name: string;
    sku?: string | null;
    price: number | string;
    compare_at_price?: number | string | null;
    currency?: string | null;
    status: string;
    specification?: string | null;
    warranty?: string | null;
    attributes?: any;
    stock_quantity?: number | null;
    track_stock?: boolean | null;
    action_url?: string | null;
  } | null;
};

/** The agent for this Page: the one picked in the automation settings, else
 *  the one deployed on the Page. Only active agents. */
async function agentFor(
  integrationId: string,
  settingsAgentId?: string | null,
): Promise<Agent | null> {
  try {
    const { rows } = await sql<Agent>(
      `select a.id, a.model, a.temperature, a.system_prompt
         from public.ai_agents a
        where a.is_active
          and (a.id = $2 or a.id in (select d.agent_id from public.agent_deployments d
                                      where d.integration_id = $1 and d.is_enabled))
        order by (a.id = $2) desc
        limit 1`,
      [integrationId, settingsAgentId ?? null],
    );
    return rows[0] ?? null;
  } catch {
    return null; // can't tell: answer the old way
  }
}

const POST_TTL = 6 * 60 * 60_000;
const POST_CACHE_MAX = 2000;
const postCache = new Map<string, { text: string; at: number }>();

/** What the post says: the saved caption, else its text read from Facebook /
 *  Instagram (cached). Comments arrive with the post saved without its text,
 *  so without this the AI answers "Price?" with no idea what the post is. */
async function postText(input: CommentReplyInput): Promise<string> {
  const saved = (input.postCaption ?? "").trim();
  const id = input.externalPostId;
  const token = input.credentials?.access_token;
  if (saved || !id || !token) return saved;
  const hit = postCache.get(id);
  if (hit && Date.now() - hit.at < POST_TTL) return hit.text;
  let text = "";
  try {
    const fields = input.platform === "instagram" ? "caption" : "message,story";
    const r = await graphGet(`/${encodeURIComponent(id)}?fields=${fields}`, token);
    if (r.ok) text = String(r.body?.message ?? r.body?.caption ?? r.body?.story ?? "").trim();
  } catch {
    text = "";
  }
  if (postCache.size >= POST_CACHE_MAX) postCache.delete(postCache.keys().next().value as string);
  postCache.set(id, { text, at: Date.now() });
  return text;
}

const quote = (s: string | null | undefined) =>
  (s ?? "").replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, 500);

/** The rules that make a chat agent fit a comment. */
export function commentRules(input: CommentReplyInput): string {
  const who = quote(input.senderName) || "the customer";
  const caption = quote(input.postCaption);
  const p = input.linkedProduct;

  let productContextBlock = "";
  if (p) {
    const isOutOfStock = p.track_stock && Number(p.stock_quantity ?? 0) <= 0;
    const priceFormatted = `${Number(p.price).toLocaleString("en-US")} ${p.currency || "BDT"}`;
    const compareFormatted =
      p.compare_at_price && Number(p.compare_at_price) > Number(p.price)
        ? ` (Discounted from ${Number(p.compare_at_price).toLocaleString("en-US")} ${p.currency || "BDT"})`
        : "";

    productContextBlock = [
      "- THIS POST IS DIRECTLY ASSOCIATED WITH THE FOLLOWING PRODUCT FROM OUR VERIFIED INVENTORY:",
      `  * Product Name: ${p.name}`,
      `  * Product Code / SKU: ${p.sku || "N/A"}`,
      `  * Verified Price (MRP): ${priceFormatted}${compareFormatted}`,
      `  * Stock Status: ${isOutOfStock ? "Out of Stock (0 units currently in system)" : "In Stock"}`,
      p.warranty ? `  * Warranty: ${p.warranty}` : "",
      p.specification ? `  * Specification: ${p.specification}` : "",
      p.action_url ? `  * Direct Order / Booking Link: ${p.action_url}` : "",
      "- WHEN ANSWERING PRICE / SPECIFICATION INQUIRIES:",
      `  * If the customer asks "Price?", "দাম কত?", "cost?", quote the exact verified price (${priceFormatted}).`,
      `  * Highlight key specifications or warranty if asked.`,
      isOutOfStock
        ? `  * Inform them politely that this product is currently out of stock in system, and offer to take their contact phone number so our sales team can immediately notify them once stock is confirmed.`
        : (p.action_url ? `  * If appropriate, offer the direct order link (${p.action_url}) so they can place an order.` : ""),
    ].filter(Boolean).join("\n");
  }

  const itemReferencingRules = [
    "- PRODUCT & ITEM REFERENCING RULES (CRITICAL):",
    p
      ? `  * Verified Product for this post: "${p.name}". If the customer asks about the product, you may mention this verified product name.`
      : `  * No verified inventory product is matched with this post. Do NOT invent, assume, or name any specific product.`,
    `  * NEVER extract or assume words from the customer's comment as a product name (for example, if the customer writes "JAC Gari valo", "valo", "darun", etc., and "JAC" is not in our verified inventory or post, NEVER invent or say "JAC গাড়ি" or "JAC car").`,
    `  * ONLY reference a specific product if confirmed in our verified inventory or post caption.`,
    `  * If the product is NOT confirmed or the customer makes a general comment or compliment: keep the reply completely general without naming any specific product (e.g. simply thank them and politely ask them to check their inbox for details).`,
  ].join("\n");

  const languageRules = [
    "- EXACT SCRIPT & LANGUAGE MATCHING (CRITICAL):",
    `  * 1. Bengali Script (বাংলা বর্ণমালা): If the customer writes in Bengali script (e.g. "দাম কত?", "ভালো গাড়ি", "গাড়ির বিস্তারিত জানতে চাই"):`,
    `     -> Reply strictly in Bengali script (e.g. "ধন্যবাদ আপনার আগ্রহের জন্য! বিস্তারিত তথ্যের জন্য দয়া করে আপনার ইনবক্স চেক করুন 😊").`,
    `  * 2. Banglish / Romanized Bengali (রোমান বা ইংরেজি হরফে বাংলা): If the customer writes in Banglish / Romanized Bengali (Bengali words written with English letters, e.g. "dam koto", "JAC Gari valo", "kobe pabo", "vai gari ki ache?", "bistarito bolen"):`,
    `     -> You MUST reply in Banglish using English letters (e.g. "Sir, apnar comment er jonno dhonnobad! Bistarito jante dayakore apnar inbox check korun 😊"). NEVER reply in Bengali script if the user wrote in Banglish!`,
    `  * 3. English: If the customer writes in English (e.g. "Price please", "Is it available?"):`,
    `     -> Reply in English (e.g. "Thank you for your interest! Please check your inbox for details 😊").`,
    `  * When addressing the customer (e.g. Sir / Ma'am): match the script of your reply (use "স্যার" or "ম্যাম" in Bengali script; use "Sir" or "Ma'am" in Banglish or English).`,
  ].join("\n");

  const lines =
    input.kind === "public"
      ? [
          `THIS REPLY IS A PUBLIC COMMENT under the Page's post, answering ${who}'s comment. Everyone can see it.`,
          "- 1–2 short sentences. Write only the reply text.",
          "- Never ask for or mention phone numbers, addresses, or personal details in public.",
          "- Read the post first and acknowledge their comment in context.",
          '- Warmly thank the customer and politely request them to check their private message in their inbox (e.g. in Bengali script: "ধন্যবাদ আপনার কমেন্টের জন্য! বিস্তারিত তথ্যের জন্য দয়া করে আপনার ইনবক্স চেক করুন 😊" or in Banglish: "Dhonnobad apnar comment er jonno! Bistarito jante dayakore inbox check korun 😊").',
          itemReferencingRules,
          languageRules,
        ]
      : [
          `THIS IS THE FIRST PRIVATE MESSENGER MESSAGE to ${who}, sent because they commented on the Page's post: "${quote(input.message)}".`,
          "- Greet them warmly and refer to their comment on the post naturally.",
          "- Answer their specific question (e.g., price, product specs, ordering info) accurately based on the verified product details and post.",
          "- If you do not know the answer or the specific information is not in the knowledge base/catalog, act like a professional and courteous marketing officer: politely ask them to wait a moment while a representative checks and connects with them.",
          "- 1–3 clear, helpful sentences. Write only the message text.",
          itemReferencingRules,
          languageRules,
        ];

  if (input.kind === "public") {
    if (productContextBlock) {
      lines.push(productContextBlock);
    }
    if (caption) {
      lines.push(`- The post says: "${caption}"`);
    } else {
      lines.push("- The post has no text (it may be only a photo or video).");
    }
  } else {
    if (productContextBlock) {
      lines.push(productContextBlock);
    } else if (caption) {
      lines.push(`- The post says: "${caption}"`);
    } else {
      lines.push("- The post has no text (it may be only a photo or video).");
    }
  }

  const extra = quote(input.extraInstructions);
  if (extra) lines.push(`- Extra instructions for comments: ${extra}`);
  return lines.join("\n");
}

export async function agentCommentReply(input: CommentReplyInput): Promise<string | null> {
  const agent = await agentFor(input.integrationId, input.settingsAgentId);
  if (!agent) return null;
  input = { ...input, postCaption: await postText(input) };

  const provider = input.platform === "instagram" ? "instagram" : "messenger";
  const pageId =
    input.credentials?.page_id ??
    (provider === "messenger" ? (input.externalAccountId ?? undefined) : undefined);
  const turn = await prepareHumanTouch(
    agent.id,
    {
      provider,
      creds: { access_token: input.credentials?.access_token, page_id: pageId },
      knownName: input.senderName,
    },
    { typing: false },
  );
  // A comment is one message: no splitting rule.
  const prompt = humanTouchPrompt(agent.system_prompt, {
    ...turn,
    settings: { ...turn.settings, split_messages: false },
  });

  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const result = await runAgentTurn({
    model: agent.model,
    temperature: Number(agent.temperature) || 0.5,
    systemPrompt: `${prompt}\n\n${commentRules(input)}`,
    userText: input.message,
    history: input.history ?? [],
    toolIds: [],
    workspaceId: input.workspaceId,
    agentId: agent.id,
    usage: {
      workspaceId: input.workspaceId,
      integrationId: input.integrationId,
      feature: "comment_reply",
    },
    orbit: orbitAdmin as unknown as Parameters<typeof runAgentTurn>[0]["orbit"],
  });
  return callableNumbers(plainText(result.content ?? "")).trim();
}
