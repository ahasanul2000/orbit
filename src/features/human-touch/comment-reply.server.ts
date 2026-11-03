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

/** [COMMENT-RULES · Ahasanul] The agent's answer when this comment should get no reply. */
export const NO_REPLY = "[no-reply]";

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
  /** [COMMENT-RULES · Ahasanul] Whether a private message really went out (public replies only). */
  dmSent?: boolean;
  /** [COMMENT-RULES · Ahasanul] The agent's prompt answers Banglish in Bangla, so our rule stays out. */
  pageSetsLanguage?: boolean;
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

/** [COMMENT-RULES · Ahasanul] Whether a prompt overrides "Banglish gets Banglish". A prompt
 *  that merely mentions Banglish, or asks for the same thing, doesn't. */
export function answersBanglishInBangla(prompt: string): boolean {
  return /never\s+(send|reply|use|write)[^.\n]*banglish|banglish[^\n]*(→|->)\s*bangla/i.test(prompt);
}

/** Whether Comment AI Instructions explicitly state to include price or service information in public comments. */
export function allowsPublicPriceOrServiceInfo(extraInstructions?: string | null): boolean {
  if (!extraInstructions) return false;
  const lower = extraInstructions.toLowerCase();
  const bengaliExplicit =
    /(কমেন্টে(ই)?.*(দাম|মূল্য|প্রাইস|রেট|সার্ভিস|তথ্য|বিস্তারিত).*(বলবে|জানাবে|দিবে|উল্লেখ|দাও|বলো|করবে|দিও|বলুন|দিন|জানান|দেও|বল))|((দাম|মূল্য|প্রাইস|রেট|সার্ভিস|তথ্য|বিস্তারিত).*কমেন্টে(ই)?.*(বলবে|জানাবে|দিবে|উল্লেখ|দাও|বলো|করবে|দিও|বলুন|দিন|জানান|দেও|বল))/i.test(lower);
  const englishExplicit =
    /(state|give|mention|include|share|quote|provide).*(price|cost|rate|pricing|service.*detail).*(in|on|under).*(public|comment)/i.test(lower);
  return bengaliExplicit || englishExplicit;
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

  const allowPublicPrice = allowsPublicPriceOrServiceInfo(input.extraInstructions);

  let productContextBlock = "";
  if (p) {
    const isOutOfStock = p.track_stock && Number(p.stock_quantity ?? 0) <= 0;
    const priceFormatted = `${Number(p.price).toLocaleString("en-US")} ${p.currency || "BDT"}`;
    const compareFormatted =
      p.compare_at_price && Number(p.compare_at_price) > Number(p.price)
        ? ` (Discounted from ${Number(p.compare_at_price).toLocaleString("en-US")} ${p.currency || "BDT"})`
        : "";

    if (input.kind === "dm" || allowPublicPrice) {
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
    } else {
      // In public comments without explicit instruction: NEVER reveal price or specs!
      productContextBlock = [
        "- THIS POST IS ASSOCIATED WITH THE FOLLOWING PRODUCT FROM OUR VERIFIED INVENTORY:",
        `  * Product Name: ${p.name}`,
        "- STRICT PRIVACY RULE FOR THIS PUBLIC COMMENT:",
        `  * DO NOT state the price (${priceFormatted}) or technical specifications in this public comment!`,
        `  * Public comments must remain very brief: warmly thank them and ask them to check their inbox message for the price and full details.`,
      ].join("\n");
    }
  }

  const itemReferencingRules = [
    "- PRODUCT & ITEM REFERENCING RULES (CRITICAL):",
    p
      ? `  * Verified Product for this post: "${p.name}". If the customer asks about the product, you may mention this verified product name.`
      : `  * No verified inventory product is matched with this post. Do NOT invent, assume, or name any specific product.`,
    `  * NEVER extract or assume words from the customer's comment as a product name (for example, if the customer writes "JAC Gari valo", "valo", "darun", etc., and "JAC" is not in our verified inventory or post, NEVER invent or say "JAC গাড়ি" or "JAC car").`,
    `  * ONLY reference a specific product if confirmed in our verified inventory or post caption.`,
    `  * If the product is NOT confirmed or the customer makes a general comment or compliment: keep the reply completely general without naming any specific product.`,
  ].join("\n");

  // [COMMENT-RULES · Ahasanul] Told from the comment, so the post's language can't sway it.
  const script = /[\u0980-\u09FF]/.test(input.message)
    ? "- The customer's comment is in Bengali script."
    : "- The customer's comment is in English letters: Banglish if the words are Bangla (dam, koto, valo), English if they are English (price, how much, good).";
  const oneScript =
    "- Judge the language from the customer's comment alone, never from the post. Write the whole reply in one script, including Sir/Ma'am (স্যার/ম্যাম in Bengali script).";
  const languageRules = input.pageSetsLanguage
    ? "- LANGUAGE: use the language the agent's instructions above set for this comment."
    : [
      "- EXACT SCRIPT & LANGUAGE MATCHING (CRITICAL):",
      "  * Use one language in a reply. Never mix English and Bengali script in the same reply.",
      `  * 1. Bengali Script (বাংলা বর্ণমালা): If the customer writes in Bengali script (e.g. "দাম কত?", "ভালো গাড়ি", "গাড়ির বিস্তারিত জানতে চাই"):`,
      `     -> Reply strictly in Bengali script (e.g. "ধন্যবাদ আপনার আগ্রহের জন্য! 😊").`,
      `  * 2. Banglish / Romanized Bengali (রোমান বা ইংরেজি হরফে বাংলা): If the customer writes in Banglish / Romanized Bengali (Bengali words written with English letters, e.g. "dam koto", "JAC Gari valo", "kobe pabo", "vai gari ki ache?", "bistarito bolen"):`,
      `     -> You MUST reply in Banglish using English letters (e.g. "Sir, apnar comment er jonno dhonnobad! 😊"). NEVER reply in Bengali script if the user wrote in Banglish!`,
      `  * 3. English: If the customer writes in English (e.g. "Price please", "Is it available?"):`,
      `     -> Reply in English (e.g. "Thank you for your interest! 😊").`,
      `  * When addressing the customer (e.g. Sir / Ma'am): match the script of your reply (use "স্যার" or "ম্যাম" in Bengali script; use "Sir" or "Ma'am" in Banglish or English).`,
    ].join("\n");

  // [COMMENT-RULES · Ahasanul]
  const noInventing =
    "- Never say what this Page, its company or its services are or do unless the agent's instructions or knowledge base state it outright and the customer asked. Never work it out from the Page's name or the post.";
  const pageFirst =
    "- THE AGENT'S INSTRUCTIONS ABOVE COME FIRST: where they say how to answer this kind of comment (wording, language, when to stay silent), follow them. The rules below only fill what they leave open.";

  const lines =
    input.kind === "public"
      ? [
          `THIS REPLY IS A PUBLIC COMMENT under the Page's post, answering ${who}'s comment. Everyone can see it.`,
          "- 1–2 short sentences. Write only the reply text.",
          "- STRICT RULE ON PRICE & SPECS: NEVER quote product price, cost, or detailed technical specifications in this public comment unless Comment AI Instructions explicitly state to do so. All pricing, specs, and detailed answers must be sent in the private message (DM), not in public.",
          "- Never ask for or mention phone numbers, addresses, or personal details in public.",
          "- Read the post first and acknowledge their comment in context.",
          pageFirst,
          `- Only if the agent's instructions above say not to reply to this kind of comment, write exactly ${NO_REPLY} and nothing else. Otherwise always reply.`,
          input.dmSent
            ? '- A private message was just sent to their inbox. Default public reply: ONLY warmly thank the customer and politely ask them to check their inbox message for details (e.g. in Bengali script: "ধন্যবাদ আপনার কমেন্টের জন্য! বিস্তারিত তথ্যের জন্য দয়া করে আপনার ইনবক্স চেক করুন 😊" or in Banglish: "Sir, apnar comment er jonno dhonnobad! Bistarito jante dayakore inbox check korun 😊" or in English: "Thank you for your comment! Please check your inbox for details 😊").'
            : "- No private message was sent. Do not mention the inbox (ইনবক্স), messages, or details being sent, whatever other instructions say. Write only a short warm thank-you.",
          "- Do not describe the Page or what it does. Keep the public reply short, polite, and focused on thanking them and checking their inbox.",
          "- If the comment is about a brand or product this Page doesn't offer: don't repeat that brand's name, give its details or price, compare or criticise it. If it is only a remark, just thank them. If it asks something, say politely that you have no information on that.",
          noInventing,
          "- Write it fresh for this comment and this Page. Don't copy an example word for word; replies on one post shouldn't all read the same.",
          itemReferencingRules,
          script,
          oneScript,
          languageRules,
        ]
      : [
          `THIS IS THE FIRST PRIVATE MESSENGER MESSAGE to ${who}, sent because they commented on the Page's post: "${quote(input.message)}".`,
          // [COMMENT-RULES · Ahasanul]
          pageFirst,
          `- Only if the agent's instructions above explicitly say not to reply or not to message for this kind of comment, write exactly ${NO_REPLY} and nothing else. Otherwise, always send a helpful private message with accurate information.`,
          "- Greet them warmly and refer to their comment on the post naturally.",
          "- ACCURATE INFORMATION PROTOCOL: Answer their question or respond to their comment with accurate information based on the verified product details, post caption, and knowledge base.",
          "- If the comment asks about price, specs, stock or ordering: provide the exact verified details.",
          "- If the comment is a general remark or compliment (e.g. 'valo', 'nice', 'gari valo'): warmly thank them for their appreciation of our product/post, share the key verified details of this product, and offer assistance.",
          "- If you do not know the answer or the specific information is not in the knowledge base/catalog, act like a professional and courteous marketing officer: politely ask them to wait a moment while a representative checks and connects with them.",
          "- This message IS the inbox: never tell them to check their inbox or messages, whatever other instructions say.",
          noInventing,
          "- Never confirm anything the agent's instructions, knowledge base or post don't state, such as dates, prices or availability.", // [COMMENT-RULES · Ahasanul]
          "- 1–3 clear, helpful sentences. Write only the message text.",
          itemReferencingRules,
          script,
          oneScript,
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

  // [COMMENT-RULES · Ahasanul] When a DM went, keep the full instructions; when no DM went, drop any standing inbox line.
  const extra = quote(
    (input.extraInstructions ?? "")
      .split("\n")
      .filter((line) => (input.dmSent !== false ? true : !/ইনবক্স|inbox/i.test(line)))
      .join(" "),
  );
  if (extra) {
    lines.push(`- Extra instructions for comments, where they don't conflict with the above: ${extra}`); // [COMMENT-RULES · Ahasanul]
  }
  return lines.join("\n");
}

export async function agentCommentReply(input: CommentReplyInput): Promise<string | null> {
  const agent = await agentFor(input.integrationId, input.settingsAgentId);
  if (!agent) return null;
  input = {
    ...input,
    postCaption: await postText(input),
    pageSetsLanguage: answersBanglishInBangla(agent.system_prompt), // [COMMENT-RULES · Ahasanul]
  };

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
  if (/\[no-?reply\]/i.test(result.content ?? "")) return NO_REPLY; // [COMMENT-RULES · Ahasanul]
  return callableNumbers(plainText(result.content ?? "")).trim();
}
