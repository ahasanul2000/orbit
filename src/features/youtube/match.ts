import type { YouTubeCommonReply } from "./types";

export const SHORT_EXTRA_WORDS = 5;
export const SHORT_MIN_WORDS = 8;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalizes text for matching:
 * Lowercases, normalizes Unicode (NFC), replaces Bengali and English punctuation with spaces,
 * and collapses multiple spaces into one.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[।॥?!,.:;()'"[\]{}<>/\\@#$%^&*~`+=_-]/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function wordCount(text: string): number {
  const n = normalize(text);
  return n ? n.split(" ").length : 0;
}

/**
 * Checks whether `keyword` appears in `message`.
 * - For Latin/English keywords: matches whole word or English word followed by Bengali suffix (e.g. "showroomটা").
 * - For Bengali keywords: matches word prefix to allow agglutinative suffixes (e.g. "ঠিকানাটা", "শোরুমে").
 */
export function containsKeyword(message: string, keyword: string): boolean {
  const normMsg = normalize(message);
  const normKw = normalize(keyword);
  if (!normKw || !normMsg) return false;

  const isAscii = /^[a-z0-9\s]+$/i.test(normKw);
  if (isAscii) {
    // English word must end at word boundary or transition into Bengali suffix
    const regex = new RegExp(`(?:^|\\s)${escapeRegex(normKw)}(?=[\\s\\p{Script=Bengali}]|$)`, "u");
    return regex.test(normMsg);
  }

  // Bengali keyword: word starts with the keyword and may run on with Bengali suffix
  const regex = new RegExp(`(?:^|\\s)${escapeRegex(normKw)}`, "u");
  return regex.test(normMsg);
}

export type MatchResult = {
  reply: YouTubeCommonReply;
  matchedKeyword: string;
};

/**
 * Finds the best matching YouTube common reply for a comment.
 * Returns null if no rule matches, signaling that AI or manual reply should handle it.
 *
 * Precedence:
 * 1. Channel-specific replies match ahead of global (workspace-wide) replies.
 * 2. Longer keywords match ahead of shorter keywords (more specific).
 * 3. Short message length restriction if match_mode === 'short_message'.
 */
export function findMatchingYouTubeCommonReply(
  message: string,
  replies: YouTubeCommonReply[]
): MatchResult | null {
  const normMsg = normalize(message);
  if (!normMsg) return null;

  const msgWords = wordCount(message);
  let bestMatch: MatchResult | null = null;
  let bestKeywordLength = 0;
  let bestIsChannelSpecific = false;

  for (const reply of replies) {
    if (!reply.is_enabled) continue;

    const isChannelSpecific = Boolean(reply.channel_id);

    for (const kw of reply.keywords) {
      if (!containsKeyword(message, kw)) continue;

      if (reply.match_mode === "short_message") {
        const kwWords = wordCount(kw);
        const maxWords = Math.max(SHORT_MIN_WORDS, kwWords + SHORT_EXTRA_WORDS);
        if (msgWords > maxWords) {
          // Message is too long/complex; leave it for the AI model to answer in detail
          continue;
        }
      }

      const kwLen = kw.trim().length;

      // Check if this match is higher precedence:
      // Priority 1: channel-specific over global
      // Priority 2: longer keyword length
      const isBetter =
        (!bestIsChannelSpecific && isChannelSpecific) ||
        (bestIsChannelSpecific === isChannelSpecific && kwLen > bestKeywordLength);

      if (isBetter) {
        bestMatch = { reply, matchedKeyword: kw };
        bestKeywordLength = kwLen;
        bestIsChannelSpecific = isChannelSpecific;
      }
    }
  }

  return bestMatch;
}
