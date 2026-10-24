// [KNOWLEDGE-ORGANIZE · Ahasanul] Tidies an uploaded file's text before it goes
// into the knowledge base, so a file in any layout reads as plain facts.
//
// The AI rewrites the text a piece at a time: one fact per line, each line
// saying what it's about (area, product), merged lists spelt out per item.
// Code then checks every piece: each number in the file (phone, price, model
// code) must still be there, and no new number may appear. A piece that lost
// numbers gets the original lines holding them back; a piece with a number the
// file doesn't have is kept as the original. Nothing ever blocks the upload:
// if the AI is unavailable, the text is kept as it was.

import { aiChat } from "@/lib/ai-provider.server";

import { MAX_TEXT_CHARS } from "./extract.server";

/** Longer text is kept as it is: organizing it would take minutes. */
export const ORGANIZE_MAX_CHARS = 100_000;
/** Characters the AI rewrites at a time. */
const PIECE_CHARS = 4_000;
/** Pieces rewritten at once; more trips the AI providers' rate limits. */
const PARALLEL = 3;
/** A piece the AI turned down (busy, rate limit) is asked again once, after this. */
const RETRY_MS = 5_000;
const NOTES_MARK = "---NOTES---";

export type Organized = { text: string; organized: boolean; warnings: string[] };

const PROMPT = `You organize a company's file into knowledge for a customer-support assistant. The file may be any layout: spreadsheet rows, merged cells, long lists, mixed Bangla and English.

Rewrite the text so every fact can be read on its own:
- One fact per line. Each line names what it's about, e.g. "এলাকা: তেজগাঁও (Tejgaon), ঢাকা — প্রতিনিধির নম্বর: 01335-205804, 01713-053029".
- When one value covers several items (one number for many areas, one price for many models), write a separate line for each item.
- An item with several values (an area with two or three numbers) keeps all of them on its line.
- Group related lines under a short heading line, e.g. "## Mahindra Supro — দাম ও স্পেসিফিকেশন".
- Keep every name, number, price, phone, code, date and condition exactly as written. Never drop, round, convert or invent one.
- Keep the file's language. For a place or product name, add the other script's spelling in brackets once, if you know it.
- Leave out only empty cells, decoration and repeated headers.
- Plain text only: no tables, no bold, no commentary.

After the text, write a line "${NOTES_MARK}" and then, one per line, anything a person should check: the same item given different prices, a line that looks cut off, a number with the wrong length. Write nothing after the mark if all is fine. An item with more than one phone number is normal, not a problem. Don't mention formatting (hyphens, spacing) or which representative covers which area.`;

/* ------------------------------------------------------------------ */
/*  Checking                                                          */
/* ------------------------------------------------------------------ */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const asciiDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** Every number of three or more digits, separators removed ("11,70,000" →
 *  "1170000", "+880 1700-767927" → "01700767927"). */
export function numbersIn(text: string): Set<string> {
  const found = new Set<string>();
  const runs = asciiDigits(text).match(/\+?\d[\d ,.\-–]*\d/g) ?? [];
  for (const run of runs) {
    // A space or ", " may join two numbers ("01335-205804, 01713-053029"), so
    // each part counts too. A comma without a space is a digit group ("11,70,000").
    for (const part of [run, ...run.split(/\s+|,\s+/)]) {
      let n = part.replace(/\D/g, "");
      if (n.startsWith("880") && n.length === 13) n = n.slice(2);
      if (n.length >= 3) found.add(n);
    }
  }
  return found;
}

/** Numbers of `from` that `to` lacks. */
const missingIn = (from: Set<string>, to: Set<string>) => [...from].filter((n) => !to.has(n));

/** A short line without numbers, like "চট্টগ্রাম এরিয়া": the title of what follows. */
const isHeading = (para: string) => para.length <= 80 && !/[\d০-৯]/.test(para);

/** Splits text into pieces of about `size`, at blank lines where it can. A
 *  heading never ends a piece; it moves on with the lines it's about. */
export function pieces(text: string, size = PIECE_CHARS): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let len = 0;
  for (const para of text.split(/\n{2,}/)) {
    for (let i = 0; i < para.length; i += size) {
      const bit = para.slice(i, i + size);
      if (cur.length && len + bit.length + 2 > size) {
        const carry: string[] = [];
        while (cur.length > 1 && isHeading(cur[cur.length - 1])) carry.unshift(cur.pop()!);
        out.push(cur.join("\n\n"));
        cur = carry;
        len = carry.join("\n\n").length;
      }
      len += (cur.length ? 2 : 0) + bit.length;
      cur.push(bit);
    }
  }
  if (cur.length) out.push(cur.join("\n\n"));
  return out;
}

/** The AI's rewrite of one piece, checked against the original. */
export function checkPiece(
  original: string,
  reply: string,
): { text: string; notes: string[]; lost: number; invented: boolean } {
  const at = reply.indexOf(NOTES_MARK);
  const body = (at < 0 ? reply : reply.slice(0, at)).trim();
  const notes = (at < 0 ? "" : reply.slice(at + NOTES_MARK.length))
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
  if (!body) return { text: original, notes, lost: 0, invented: false };

  const had = numbersIn(original);
  const has = numbersIn(body);
  // A "new" number made only of digits the original had in one run (e.g. a
  // phone split differently) isn't invented; anything else is.
  const originalDigits = asciiDigits(original).replace(/\D/g, "");
  if (missingIn(has, had).some((n) => !originalDigits.includes(n))) {
    return { text: original, notes, lost: 0, invented: true };
  }
  const lost = missingIn(had, has);
  if (lost.length === 0) return { text: body, notes, lost: 0, invented: false };
  const keep = original
    .split("\n")
    .filter((line) => lost.some((n) => numbersIn(line).has(n)))
    .join("\n");
  return { text: `${body}\n\n${keep}`, notes, lost: lost.length, invented: false };
}

/* ------------------------------------------------------------------ */
/*  Asking the AI                                                     */
/* ------------------------------------------------------------------ */

/** The reply's text, streamed so a long rewrite isn't cut off. */
async function rewrite(
  piece: string,
  part: string,
  fileName: string,
  workspaceId: string,
  userId: string,
) {
  const res = await aiChat(
    {
      model: "brand/gemini",
      stream: true,
      temperature: 0,
      messages: [
        { role: "system", content: PROMPT },
        // A piece may start or end mid-list; that's the cut, not a fault in the file.
        {
          role: "user",
          content: `File: ${fileName} (${part}; it may start or end mid-section, which is fine)\n\n${piece}`,
        },
      ],
    },
    { workspaceId, userId, feature: "knowledge_import" },
  );
  if (!res.ok || !res.body) throw new Error(`AI ${res.status}`);
  let text = "";
  for (const line of (await res.text()).split("\n")) {
    const data = line.startsWith("data:") ? line.slice(5).trim() : "";
    if (!data || data === "[DONE]") continue;
    try {
      const json = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
      text += json.choices?.[0]?.delta?.content ?? "";
    } catch {
      // A keep-alive or partial line.
    }
  }
  return text;
}

export async function organizeText(params: {
  text: string;
  fileName: string;
  workspaceId: string;
  userId: string;
}): Promise<Organized> {
  const { text } = params;
  if (text.length > ORGANIZE_MAX_CHARS) {
    return {
      text,
      organized: false,
      warnings: ["This file is large, so it was saved as it is, without organizing."],
    };
  }

  const parts = pieces(text);
  const results: (ReturnType<typeof checkPiece> | null)[] = new Array(parts.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < parts.length) {
      const i = next++;
      try {
        const part = `part ${i + 1} of ${parts.length}`;
        const ask = () =>
          rewrite(parts[i], part, params.fileName, params.workspaceId, params.userId);
        const reply = await ask().catch(async () => {
          await new Promise((r) => setTimeout(r, RETRY_MS));
          return ask();
        });
        results[i] = checkPiece(parts[i], reply);
      } catch (e) {
        console.warn("[knowledge-organize] piece kept as is", String(e).slice(0, 120));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, parts.length) }, worker));

  const failed = results.filter((r) => !r).length;
  if (failed === parts.length) {
    return {
      text,
      organized: false,
      warnings: ["The AI couldn't organize this file right now, so it was saved as it is."],
    };
  }

  const warnings: string[] = [];
  const lost = results.reduce((n, r) => n + (r?.lost ?? 0), 0);
  const invented = results.filter((r) => r?.invented).length;
  if (failed) warnings.push(`${failed} part(s) of the file were saved as they are.`);
  if (invented)
    warnings.push(`${invented} part(s) were kept as written, because organizing changed a number.`);
  if (lost) warnings.push(`${lost} number(s) were kept from the original lines.`);
  warnings.push(...results.flatMap((r) => r?.notes ?? []));

  const organized = results.map((r, i) => r?.text ?? parts[i]).join("\n\n");
  // Spelt out per item, the text grows; it must still fit in one source.
  if (organized.length > MAX_TEXT_CHARS) {
    return {
      text,
      organized: false,
      warnings: ["Organized, this file was too long for one source, so it was saved as it is."],
    };
  }
  return { text: organized, organized: true, warnings };
}
