// [KNOWLEDGE-CONTEXT · Ahasanul] What the AI reads from the knowledge base for
// one reply.
//
// A small or medium knowledge base is given whole, in order, source by source,
// so however messy the file (merged cells, ten upazilas in one line, English
// facts asked about in Bangla) the AI reads all of it, the way a person would.
// Only a large one is searched, two ways at once:
//  - by words: a chunk naming the question's rarer words ("শ্রীবরদী", a
//    product code) comes first; words most chunks have ("number") don't count,
//    and a word with a different ending ("সদরের") still finds its stem;
//    a word in English letters finds it in Bangla and back by how it sounds
//    ("parshuram feni" finds "পরশুরাম (ফেনী)"), see sound.ts;
//  - by meaning (embeddings), for questions put in other words or languages.
// The two rankings are merged, and the best chunks are given up to a size
// limit, at least one from every source. The search also reads the customer's
// last few messages, so a short follow-up ("credit price?") knows its product.

import { PHOTO_RULES } from "@/features/knowledge-images/types"; // [KNOWLEDGE-IMAGES · Ahasanul]
import { searchChunks } from "@/lib/embedding.server";

import { soundKeys } from "./sound";

/** Up to this many characters of knowledge are given whole. A list like a
 *  contacts file has many look-alike chunks that search can miss, so the
 *  limit stays generous: a right answer is worth the cost, and the prompt
 *  cache makes repeating it cheaper. Larger knowledge bases are searched. */
export const FULL_CONTEXT_CHARS = 60_000;
/** Characters of search results given for one reply. */
const SEARCH_CHARS = 16_000;
/** Meaning matches weaker than this are left out. */
const MIN_SCORE = 0.12;
/** A word found in more than this share of chunks doesn't pick any. */
const COMMON_SHARE = 0.3;
/** How much a ranking's lower places count when two rankings are merged. */
const FUSION_K = 10;
/** The knowledge base starts each chunk with the end of the one before. */
const CHUNK_OVERLAP = 120;

type Chunk = { source_id: string; ord: number; content: string };
type Source = { id: string; title: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Orbit = any;

async function linkedKnowledge(
  orbit: Orbit,
  agentId: string,
): Promise<{ sources: Source[]; chunks: Chunk[] }> {
  const { data: links } = await orbit
    .from("agent_knowledge_sources")
    .select("source_id")
    .eq("agent_id", agentId);
  const ids = ((links ?? []) as { source_id: string }[]).map((l) => l.source_id);
  if (ids.length === 0) return { sources: [], chunks: [] };
  const [{ data: sources }, { data: chunks }] = await Promise.all([
    orbit.from("knowledge_sources").select("id, title").in("id", ids),
    orbit
      .from("knowledge_chunks")
      .select("source_id, ord, content")
      .in("source_id", ids)
      .limit(1000),
  ]);
  return { sources: (sources ?? []) as Source[], chunks: (chunks ?? []) as Chunk[] };
}

/** A source's chunks joined back into its text, without the repeated overlaps. */
export function joinChunks(chunks: Chunk[]): string {
  const sorted = [...chunks].sort((a, b) => a.ord - b.ord);
  let text = "";
  for (const c of sorted) {
    const tail = text.slice(-CHUNK_OVERLAP);
    const body = tail && c.content.startsWith(tail) ? c.content.slice(tail.length) : c.content;
    text = text ? `${text}\n\n${body.trim()}` : body.trim();
  }
  return text;
}

/** The whole knowledge base, source by source. */
export function wholeKnowledge(sources: Source[], chunks: Chunk[]): string {
  const title = new Map(sources.map((s) => [s.id, s.title]));
  const bySource = new Map<string, Chunk[]>();
  for (const c of chunks) bySource.set(c.source_id, [...(bySource.get(c.source_id) ?? []), c]);
  return [...bySource.entries()]
    .map(([id, list]) => `### ${title.get(id) ?? "Knowledge"}\n${joinChunks(list)}`)
    .join("\n\n");
}

const WORD_SPLIT = /[\s,.;:!?()[\]{}"'“”‘’/\\|_\-–—।]+/;
export const words = (text: string) =>
  text
    .toLowerCase()
    .split(WORD_SPLIT)
    .filter((w) => w.length > 1);

/** A word, then the word without its last letter or two (kept 3 long), so a
 *  different ending still matches: "সদরের" finds "সদর", "mymensingg" "mymensingh". */
const forms = (w: string) => [w, w.slice(0, -1), w.slice(0, -2)].filter((f) => f.length >= 3);

/** Each chunk's words by how they sound, for words written in the other script. */
const chunkSounds = (text: string) => new Set(words(text).flatMap(soundKeys));

/** Chunks that have the question's rarer words, best first. Each word counts
 *  by how few chunks have it; one in most chunks ("প্রতিনিধির") counts for
 *  nothing. Words of the earlier messages count half. A word also finds the
 *  chunks that have it by sound in Bangla or English letters ("feni", "ফেনী");
 *  a two-letter sound like that counts half, as it can be another word. */
export function wordRanking<C extends { content: string }>(
  chunks: C[],
  query: string,
  recent: string[] = [],
): C[] {
  const text = chunks.map((c) => c.content.toLowerCase());
  const weight = new Map<string, number>();
  for (const w of words(recent.join(" "))) weight.set(w, 0.5);
  for (const w of words(query)) weight.set(w, 1);
  let sounds: Set<string>[] | null = null;
  const score = new Array<number>(chunks.length).fill(0);
  for (const [word, w] of weight) {
    // The word as written if any chunk has it, else its shortened forms.
    let asWritten = new Array<boolean>(chunks.length).fill(false);
    for (const form of forms(word)) {
      const found = text.map((t) => t.includes(form));
      if (found.some(Boolean)) {
        asWritten = found;
        break;
      }
    }
    // And the chunks that have it by sound, in either script.
    const keys = soundKeys(word);
    const bySound = keys.length
      ? (sounds ??= text.map(chunkSounds)).map((set) => keys.some((k) => set.has(k)))
      : asWritten.map(() => false);
    const soundWeight = keys.every((k) => k.length < 3) ? w / 2 : w;

    const found = asWritten.filter((hit, i) => hit || bySound[i]).length;
    if (found === 0 || found > chunks.length * COMMON_SHARE) continue;
    const rarity = Math.log(chunks.length / found);
    asWritten.forEach((hit, i) => {
      if (hit) score[i] += w * rarity;
      else if (bySound[i]) score[i] += soundWeight * rarity;
    });
  }
  return chunks
    .map((c, i) => ({ c, s: score[i] }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);
}

type Ranked = { source_id: string; content: string };
const keyOf = (r: Ranked) => `${r.source_id}\n${r.content}`;

/** Rankings merged into one: a chunk high in either comes high. */
export function fuse<T extends Ranked>(rankings: T[][]): T[] {
  const merged = new Map<string, { item: T; score: number }>();
  for (const ranking of rankings) {
    ranking.forEach((item, place) => {
      const entry = merged.get(keyOf(item)) ?? { item, score: 0 };
      entry.score += 1 / (FUSION_K + place);
      merged.set(keyOf(item), entry);
    });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).map((e) => e.item);
}

/** The best chunks up to `budget` characters, with every source's best one
 *  among them, so one big file can't push the others out. */
export function withinBudget<T extends Ranked>(ranked: T[], budget = SEARCH_CHARS): T[] {
  const picked: T[] = [];
  let used = 0;
  const take = (r: T) => {
    picked.push(r);
    used += r.content.length;
  };
  const rest = [...ranked];
  // Most of the room goes to the best chunks, then each missing source's best,
  // then the rest of the room to the next best.
  while (rest.length && used + rest[0].content.length <= budget * 0.75) take(rest.shift()!);
  const covered = new Set(picked.map((r) => r.source_id));
  for (const r of [...rest]) {
    if (covered.has(r.source_id)) continue;
    covered.add(r.source_id);
    take(r);
    rest.splice(rest.indexOf(r), 1);
  }
  while (rest.length && used + rest[0].content.length <= budget) take(rest.shift()!);
  return picked;
}

/** The chunks for this question from a large knowledge base: the word and
 *  meaning rankings merged, up to the size limit. */
export function pickForQuestion<T extends Ranked>(params: {
  chunks: T[];
  meaning: (T & { similarity: number })[];
  query: string;
  recent: string[];
}): T[] {
  const byWords = wordRanking(params.chunks, params.query, params.recent);
  const byMeaning = params.meaning
    .filter((r) => r.similarity > MIN_SCORE)
    .sort((a, b) => b.similarity - a.similarity);
  return withinBudget(fuse<T>([byWords, byMeaning]));
}

/** Added after the inventory catalog's notes when the AI also has knowledge, so a
 *  workspace with an empty catalog still answers prices from its knowledge base. */
export const KNOWLEDGE_FIRST =
  "KNOWLEDGE BASE FIRST: If the knowledge base passages contain the product, price, offer or contact the customer asks about, answer from them exactly. The catalog notices above (catalog being updated, product not listed) apply only to what the knowledge base doesn't cover.";

/** The system note that gives the AI the knowledge, the same in live replies
 *  and the playground. [KNOWLEDGE-IMAGES · Ahasanul] With `photos`, where the
 *  reply can carry photos, the knowledge's photos come with how to send them. */
export const knowledgeNote = (text: string, photos = false) =>
  `Relevant knowledge base passages:\n\n${text}\n\nAnswer from these passages in your own words. Never show the customer file names, headings or reference numbers like [1].${
    photos && text.includes("[photo:") ? `\n\n${PHOTO_RULES}` : ""
  }`;

/** Puts a system note after the instructions (the leading system messages),
 *  just before the conversation. Notes that change from message to message,
 *  like the catalog's, go here, so the knowledge base and instructions before
 *  them stay the same from reply to reply and the AI provider's prompt cache
 *  charges less for them. */
export function addAfterInstructions<M extends { role: string }>(messages: M[], note: M): void {
  const at = messages.findIndex((m) => m.role !== "system");
  messages.splice(at < 0 ? messages.length : at, 0, note);
}

/** The knowledge text for this reply, or null when the agent has none.
 *  `recent` is the customer's earlier messages, newest last. `whole` says it's
 *  the whole knowledge base, the same every reply, rather than search results. */
export async function knowledgeContext(params: {
  orbit: Orbit;
  agentId: string;
  query: string;
  recent?: string[];
  apiKey?: string;
  /** [KNOWLEDGE-IMAGES · Ahasanul] Words naming what the customer's photo shows,
   *  asked for only when the knowledge base is searched. */
  photoWords?: () => Promise<string>;
}): Promise<{ text: string; whole: boolean } | null> {
  const { sources, chunks } = await linkedKnowledge(params.orbit, params.agentId);
  if (chunks.length === 0) return null;

  const total = chunks.reduce((n, c) => n + c.content.length, 0);
  if (total <= FULL_CONTEXT_CHARS) return { text: wholeKnowledge(sources, chunks), whole: true };

  const recent = (params.recent ?? []).slice(-2);
  // [KNOWLEDGE-IMAGES · Ahasanul] "Price?" under a photo is searched with what the photo shows.
  const photo = params.photoWords ? await params.photoWords() : "";
  const query = [params.query, photo].filter(Boolean).join("\n");
  const meaning = await searchChunks({
    orbit: params.orbit,
    agentId: params.agentId,
    query: [...recent, query].filter(Boolean).join("\n"),
    limit: 1000,
    apiKey: params.apiKey,
  });
  const title = new Map(sources.map((s) => [s.id, s.title]));
  const picked = pickForQuestion<Ranked>({ chunks, meaning, query, recent });
  if (picked.length === 0) return null;
  // Headed like the whole knowledge base, not numbered: a number invites the
  // AI to cite it ("[1]") in the reply.
  const text = picked
    .map((r) => `### ${title.get(r.source_id) ?? "Knowledge"}\n${r.content}`)
    .join("\n\n");
  return { text, whole: false };
}
