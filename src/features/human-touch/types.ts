// [HUMAN-TOUCH · Ahasanul] Per-agent switches that make automatic replies feel
// like a person: Sir/Ma'am from the customer's name, "typing…" with a natural
// pause, and a long reply sent as a few short messages. Safe for the browser.

export type HumanTouch = {
  address_by_name: boolean;
  typing_delay: boolean;
  split_messages: boolean;
};

/** What an agent uses until someone changes a switch. */
export const DEFAULT_HUMAN_TOUCH: HumanTouch = {
  address_by_name: true,
  typing_delay: true,
  split_messages: true,
};

/** Replies shorter than this always go as one message. */
export const SPLIT_MIN_LENGTH = 160;
const MAX_PARTS = 3;
const TINY_PART = 30;
const LIST_LINE = /^\s*([-*•]|\d+[.)])\s+/;
const ABBREVIATION = /\b(tk|rs|mr|mrs|ms|dr|no|st|sl|vs)\.$/i;

const merge = (parts: string[], i: number, sep: string) =>
  parts.splice(i, 2, `${parts[i]}${sep}${parts[i + 1]}`);

/** Merges neighbours until there are at most `max` parts and none is tiny. */
function group(blocks: string[], sep: string, max: number): string[] {
  const parts = [...blocks];
  while (parts.length > max) {
    let best = 0;
    for (let i = 1; i < parts.length - 1; i++) {
      if (parts[i].length + parts[i + 1].length < parts[best].length + parts[best + 1].length) {
        best = i;
      }
    }
    merge(parts, best, sep);
  }
  for (let i = 0; i < parts.length && parts.length > 1;) {
    if (parts[i].length >= TINY_PART) {
      i++;
      continue;
    }
    // A tiny part joins the shorter neighbour.
    const withNext = i === 0 || (i < parts.length - 1 && parts[i + 1].length < parts[i - 1].length);
    merge(parts, withNext ? i : i - 1, sep);
    if (!withNext) i--;
  }
  return parts;
}

function sentences(text: string): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?।])\s+/)) {
    const prev = out[out.length - 1];
    if (prev && ABBREVIATION.test(prev)) out[out.length - 1] = `${prev} ${s}`;
    else out.push(s);
  }
  return out;
}

/** The reply without the markdown an AI likes to add (**bold**, __bold__,
 *  # headings, `code`): Messenger, Instagram, WhatsApp and comments show it as
 *  raw symbols. The words and numbers stay. */
export function plainText(text: string): string {
  return text
    .replace(/\*\*([^*]+?)\*\*/g, "$1")
    .replace(/__([^_]+?)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`\n]+)`/g, "$1");
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Phone numbers written in Bangla digits ("০১৭০০-৭৬৭৯২৭") in English digits, so
 *  Messenger and WhatsApp make them tappable to call. Only phone-like runs of
 *  10 or more digits change; a price like "১৩,৩০,০০০" stays as written. */
export function callableNumbers(text: string): string {
  return text.replace(/[০-৯][০-৯ -]{8,}[০-৯]/g, (run) =>
    run.replace(/[^০-৯]/g, "").length >= 10
      ? run.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
      : run,
  );
}

/** A reply as 1–3 messages, the way people text. Paragraphs split first; a
 *  list stays whole, together with the line that introduces it; one long
 *  paragraph splits between sentences. */
export function splitReply(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length < SPLIT_MIN_LENGTH) return [clean];

  const blocks: string[] = [];
  for (const block of clean
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)) {
    const prev = blocks[blocks.length - 1];
    if (prev && (LIST_LINE.test(block) || prev.endsWith(":"))) {
      blocks[blocks.length - 1] = `${prev}\n\n${block}`;
    } else {
      blocks.push(block);
    }
  }
  if (blocks.length > 1) return group(blocks, "\n\n", MAX_PARTS);
  if (clean.includes("\n")) return [clean]; // one block of lines, e.g. a list
  return group(sentences(clean), " ", clean.length > 400 ? 3 : 2);
}

/** How long a person would take to type this, in ms (1.2–4 s). */
export function typingPause(text: string): number {
  return Math.min(4000, Math.max(1200, 600 + text.length * 30));
}
