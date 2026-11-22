// [CHECKOUT · Ahasanul] Which Inventory product the chat was about, so the
// AI's Order Now link opens with it already picked. Pure: no database, no AI.
//
// The newest message is read first (the AI's own answer, then what came
// before). A message that names one product by its name ("ACI Smart
// Combination Wrench (19mm)") or its code ("J113") gives that product. A
// message that names several, or none, says nothing for sure: several stops
// the search (the customer picks), none moves on to the message before it.

export type PickableProduct = { id: string; name: string; sku: string | null };

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Lowercase words and numbers only, one space apart: "Wrench (19mm)" → "wrench 19mm". */
export function normalize(text: string): string {
  return (
    text
      .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
      .toLowerCase()
      // \p{M}: Bangla vowel signs and hasanta are part of the word.
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim()
  );
}

/** A code worth matching: at least 3 characters with a digit in it (J113, not "pc"). */
function usableSku(sku: string | null): string | null {
  const s = normalize(sku ?? "");
  return s.length >= 3 && !s.includes(" ") && /\d/.test(s) ? s : null;
}

/** The products this one message names: by name (the longest names only) or by code. */
function named(text: string, products: PickableProduct[]): Set<string> {
  const t = ` ${normalize(text)} `;
  const words = new Set(t.trim().split(" "));
  const byName = products
    .map((p) => ({ id: p.id, name: normalize(p.name) }))
    .filter((p) => p.name.length >= 4 && t.includes(` ${p.name} `));
  // "Wrench Set (19mm)" named means "Wrench" isn't meant on its own.
  const longest = byName.filter(
    (p) => !byName.some((q) => q.name.length > p.name.length && q.name.includes(p.name)),
  );
  const bySku = products.filter((p) => {
    const sku = usableSku(p.sku);
    return sku !== null && words.has(sku);
  });
  if (longest.length > 1 && bySku.length) {
    // Several names but one code among them: the code decides.
    const both = longest.filter((p) => bySku.some((s) => s.id === p.id));
    if (both.length === 1) return new Set([both[0].id]);
  }
  return new Set(longest.length ? longest.map((p) => p.id) : bySku.map((p) => p.id));
}

/**
 * The product the chat was about, or null when it isn't clear.
 * `messages`: newest first.
 */
export function pickProduct(messages: string[], products: PickableProduct[]): string | null {
  if (!products.length) return null;
  for (const text of messages) {
    const ids = named(text, products);
    if (ids.size === 1) return [...ids][0];
    if (ids.size > 1) return null;
  }
  return null;
}
