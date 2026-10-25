// [KNOWLEDGE-ORGANIZE · Ahasanul] Putting an organized file back together from
// its checked pieces. Safe for the browser: the upload box asks for the pieces
// one by one, to show how far along it is, then joins them here.

import { MAX_TEXT_CHARS } from "./limits";

/** One piece, rewritten by the AI and checked against the original. */
export type PieceResult = { text: string; notes: string[]; lost: number; invented: boolean };

export type Organized = { text: string; organized: boolean; warnings: string[] };

/** The whole file from its pieces; a piece with no result (null) stays as it was. */
export function combine(text: string, parts: string[], results: (PieceResult | null)[]): Organized {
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

  // One fact per paragraph: the knowledge base splits chunks at blank lines, so
  // a chunk then never cuts a line between an area and its number.
  const organized = results
    .map((r, i) => (r ? r.text.replace(/\n+/g, "\n\n") : parts[i]))
    .join("\n\n");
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
