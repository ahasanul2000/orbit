// [COMMON-REPLIES · Ahasanul] Which common reply, if any, answers a message.
// Shared by the server (before the AI is asked) and the page's "Try it" box,
// so both always agree. Pure and safe for the browser.

export const MATCH_MODES = ["short", "anywhere"] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

export type CommonReply = {
  id: string;
  workspace_id: string;
  keywords: string[];
  reply: string;
  /** Empty means every agent. */
  agent_ids: string[];
  match_mode: MatchMode;
  is_enabled: boolean;
  use_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
};

/** In short mode a message may be this many words longer than the keyword
 *  and still count as "just asking that". Longer questions go to the AI. */
export const SHORT_EXTRA_WORDS = 4;
/** …but a short message may always have at least this many words. */
export const SHORT_MIN_WORDS = 6;

/** Lower case, punctuation (English and Bangla) turned into spaces, spaces
 *  collapsed. Bangla letters, vowel signs and digits are kept. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[।॥]/g, " ") // । ॥
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function wordCount(text: string): number {
  const n = normalize(text);
  return n ? n.split(" ").length : 0;
}

/** Whether `keyword` appears in `message` starting at a word. A word may run
 *  on after it, so "ঠিকানা" matches "ঠিকানাটা" and "showroom" matches
 *  "showroomটা"; "loc" would match "location", so keywords should be whole
 *  words. */
export function containsKeyword(message: string, keyword: string): boolean {
  const k = normalize(keyword);
  if (!k) return false;
  return ` ${normalize(message)}`.includes(` ${k}`);
}

export type Match = { reply: CommonReply; keyword: string };

/** The reply for this message and agent, or null to let the AI answer.
 *  Among several matches the longest keyword wins (it is the more specific),
 *  then the most recently edited reply. */
export function findMatch(
  replies: CommonReply[],
  message: string,
  agentId: string | null,
): Match | null {
  const words = wordCount(message);
  if (words === 0) return null;

  let best: Match | null = null;
  for (const reply of replies) {
    if (!reply.is_enabled || !reply.reply.trim()) continue;
    if (reply.agent_ids.length > 0 && (!agentId || !reply.agent_ids.includes(agentId))) continue;
    for (const keyword of reply.keywords) {
      if (!containsKeyword(message, keyword)) continue;
      if (reply.match_mode === "short") {
        const limit = Math.max(SHORT_MIN_WORDS, wordCount(keyword) + SHORT_EXTRA_WORDS);
        if (words > limit) continue;
      }
      const longer = !best || normalize(keyword).length > normalize(best.keyword).length;
      const sameButNewer =
        best &&
        normalize(keyword).length === normalize(best.keyword).length &&
        reply.updated_at > best.reply.updated_at;
      if (longer || sameButNewer) best = { reply, keyword };
    }
  }
  return best;
}

/** Keywords typed as "a, b; c" or one per line, trimmed and de-duplicated. */
export function parseKeywords(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(/[,;\n،]+/)) {
    const k = raw.trim();
    if (!k || seen.has(normalize(k))) continue;
    seen.add(normalize(k));
    out.push(k);
  }
  return out;
}

/** Room for the Bangla, English, Banglish and misspelt forms of one question. */
export const MAX_KEYWORDS = 100;
export const MAX_KEYWORD_LENGTH = 80;
export const MAX_REPLY_LENGTH = 2000;
