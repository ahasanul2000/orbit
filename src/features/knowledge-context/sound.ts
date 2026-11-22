// [KNOWLEDGE-CONTEXT · Ahasanul] How a word sounds, the same in Bangla and in
// English letters, so "parshuram", "porshuram" and "পরশুরাম" are one word to
// the knowledge base search. Only the consonants count, the way people spell
// a place in English letters differently but keep its consonants:
//   পরশুরাম → prsrm, parshuram → prsrm, ফেনী → fn, feni → fn.
// No network and no AI: a few letter rules.

/** Bangla consonants to the English letter people write for them. */
const BANGLA: Record<string, string> = Object.fromEntries([
  ["ক", "k"],
  ["খ", "k"],
  ["গ", "g"],
  ["ঘ", "g"],
  ["ঙ", "ng"],
  ["চ", "c"],
  ["ছ", "c"],
  ["জ", "j"],
  ["ঝ", "j"],
  ["ঞ", "n"],
  ["ট", "t"],
  ["ঠ", "t"],
  ["ড", "d"],
  ["ঢ", "d"],
  ["ণ", "n"],
  ["ত", "t"],
  ["থ", "t"],
  ["দ", "d"],
  ["ধ", "d"],
  ["ন", "n"],
  ["প", "p"],
  ["ফ", "f"],
  ["ব", "b"],
  ["ভ", "b"],
  ["ম", "m"],
  ["য", "j"],
  ["র", "r"],
  ["ল", "l"],
  ["শ", "s"],
  ["ষ", "s"],
  ["স", "s"],
  ["হ", ""],
  ["\u09DC", "r"],
  ["\u09DD", "r"],
  ["\u09DF", ""],
  ["ৎ", "t"],
  ["ং", "ng"],
  ["ঁ", "n"],
]); // \u09DC ড়, \u09DD ঢ়, \u09DF য়; ং sounds ng; ঁ is written n (গাঁও, gaon)
const HASANTA = "্";
/** After a hasanta, ব and য are mostly silent (ঈশ্বরদী, ব্যাংক). */
const SILENT_JOINED = new Set(["ব", "য"]);

/** English letters, two-letter sounds first. "c" alone sounds k (Comilla). */
const LATIN: [RegExp, string][] = [
  [/ch/g, "C"],
  [/sh/g, "s"],
  [/kh/g, "k"],
  [/gh/g, "g"],
  [/th/g, "t"],
  [/dh/g, "d"],
  [/ph/g, "f"],
  [/bh/g, "b"],
  [/rh/g, "r"],
  [/c/g, "k"],
  [/C/g, "c"],
  [/q/g, "k"],
  [/x/g, "ks"],
  [/z/g, "j"],
  [/v/g, "b"],
  [/[aeiouyhw]/g, ""],
];

/** Common endings: "ফেনীর", "সদরের", "feni te", "parshuram er". */
const BANGLA_ENDING = /(গুলো|ের|তে|কে|টি|টা|র|\u09DF|\u09AF\u09BC|ে)$/;
const LATIN_ENDING = /(er|te|ke|r|e)$/;

const BANGLA_LETTER = /[\u0980-\u09FF]/;

function banglaKey(word: string): string {
  // ড় ঢ় য় come as one letter or as a letter and a dot (nukta): one letter.
  const w = word
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");
  let out = "";
  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    if (w[i - 1] === HASANTA && SILENT_JOINED.has(ch)) continue;
    out += BANGLA[ch] ?? (/[a-z0-9]/.test(ch) ? ch : "");
  }
  return out;
}

function latinKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [from, to] of LATIN) w = w.replace(from, to);
  return w;
}

/** The consonant sound of one word, repeated letters once ("tt" → "t"). */
export function soundKey(word: string): string {
  const key = BANGLA_LETTER.test(word) ? banglaKey(word) : latinKey(word);
  return key.replace(/(.)\1+/g, "$1");
}

/** The word's sound, and its sound without a common ending, so "ফেনীর" and
 *  "feni" still meet. A key shorter than 2 letters says too little to count. */
export function soundKeys(word: string): string[] {
  const keys = new Set([soundKey(word)]);
  const ending = BANGLA_LETTER.test(word) ? BANGLA_ENDING : LATIN_ENDING;
  const stem = word.replace(ending, "");
  if (stem !== word && stem.length >= 3) keys.add(soundKey(stem));
  return [...keys].filter((k) => k.length >= 2 && !/^\d+$/.test(k));
}
