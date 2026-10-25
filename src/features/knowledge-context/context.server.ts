// [KNOWLEDGE-CONTEXT · Ahasanul] What the AI reads from the knowledge base for
// one reply.
//
// A small or medium knowledge base is given whole, in order, source by source,
// so however messy the file (merged cells, ten upazilas in one line, English
// facts asked about in Bangla) the AI reads all of it, the way a person would.
// Only a large one is searched, and then:
//  - the search uses the customer's last few messages, so a short follow-up
//    ("credit price?") still knows which product it's about;
//  - the best match from every source is kept, so one big file can't push the
//    others out.

import { searchChunks } from "@/lib/embedding.server";

/** Up to this many characters of knowledge are given whole. A list like a
 *  contacts file has many look-alike chunks that search can miss, so the
 *  limit stays generous: a right answer is worth the cost, and the prompt
 *  cache makes repeating it cheaper. Larger knowledge bases are searched. */
export const FULL_CONTEXT_CHARS = 60_000;
/** Chunks given when searching a large knowledge base. */
const TOP_MATCHES = 6;
const MAX_SEARCH_CHUNKS = 12;
const MIN_SCORE = 0.12;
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

/** The best chunks for the question, keeping the top match of every source. */
export function pickMatches<T extends { source_id: string; similarity: number }>(scored: T[]): T[] {
  const good = [...scored]
    .sort((a, b) => b.similarity - a.similarity)
    .filter((r) => r.similarity > MIN_SCORE);
  const picked = good.slice(0, TOP_MATCHES);
  const covered = new Set(picked.map((r) => r.source_id));
  for (const r of good) {
    if (picked.length >= MAX_SEARCH_CHUNKS) break;
    if (!covered.has(r.source_id)) {
      picked.push(r);
      covered.add(r.source_id);
    }
  }
  return picked;
}

/** Added after the inventory catalog's notes when the AI also has knowledge, so a
 *  workspace with an empty catalog still answers prices from its knowledge base. */
export const KNOWLEDGE_FIRST =
  "KNOWLEDGE BASE FIRST: If the knowledge base passages contain the product, price, offer or contact the customer asks about, answer from them exactly. The catalog notices above (catalog being updated, product not listed) apply only to what the knowledge base doesn't cover.";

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
}): Promise<{ text: string; whole: boolean } | null> {
  const { sources, chunks } = await linkedKnowledge(params.orbit, params.agentId);
  if (chunks.length === 0) return null;

  const total = chunks.reduce((n, c) => n + c.content.length, 0);
  if (total <= FULL_CONTEXT_CHARS) return { text: wholeKnowledge(sources, chunks), whole: true };

  const query = [...(params.recent ?? []).slice(-2), params.query].filter(Boolean).join("\n");
  const scored = await searchChunks({
    orbit: params.orbit,
    agentId: params.agentId,
    query,
    limit: 1000,
    apiKey: params.apiKey,
  });
  const title = new Map(sources.map((s) => [s.id, s.title]));
  const picked = pickMatches(scored);
  if (picked.length === 0) return null;
  const text = picked
    .map((r, i) => `[${i + 1}] (${title.get(r.source_id) ?? "Knowledge"}) ${r.content}`)
    .join("\n\n");
  return { text, whole: false };
}
