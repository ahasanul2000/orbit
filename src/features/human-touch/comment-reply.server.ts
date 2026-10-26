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
  const lines =
    input.kind === "public"
      ? [
          `THIS REPLY IS A PUBLIC COMMENT under the Page's post, answering ${who}'s comment. Everyone can see it.`,
          "- 1–2 short sentences. Write only the reply text.",
          "- Never ask for or mention phone numbers, addresses, or personal details in public.",
          "- Read the post first and acknowledge their comment in context.",
          '- Warmly thank the customer and politely request them to check their private message in their inbox (e.g., "ধন্যবাদ আপনার কমেন্টের জন্য! বিস্তারিত তথ্য আপনার ইনবক্সে পাঠানো হয়েছে, দয়া করে ইনবক্স চেক করুন 😊").',
          "- Reply in the same language as the customer (Bengali or English).",
        ]
      : [
          `THIS IS THE FIRST PRIVATE MESSENGER MESSAGE to ${who}, sent because they commented on the Page's post: "${quote(input.message)}".`,
          "- Greet them warmly and refer to their comment on the post naturally.",
          "- Answer their specific question (e.g., price, product specs, ordering info) accurately based on the post and available knowledge/catalog.",
          "- If you do not know the answer or the specific information is not in the knowledge base/catalog, act like a professional and courteous marketing officer: politely ask them to wait a moment while a representative checks and connects with them.",
          "- 1–3 clear, helpful sentences. Write only the message text.",
          "- Reply in the same language as the customer (Bengali or English).",
        ];
  lines.push(
    caption
      ? `- The post says: "${caption}"`
      : "- The post has no text (it may be only a photo or video).",
  );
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
  return (result.content ?? "").trim();
}
