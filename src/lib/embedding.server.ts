import { orbitAdmin } from "@/integrations/orbit/client.server";

const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";

let cachedOpenRouterKey: { key: string; at: number } | null = null;

async function getOpenRouterKey(): Promise<string | null> {
  const now = Date.now();
  if (cachedOpenRouterKey && now - cachedOpenRouterKey.at < 60_000) {
    return cachedOpenRouterKey.key || null;
  }
  if (process.env.OPENROUTER_API_KEY) {
    cachedOpenRouterKey = { key: process.env.OPENROUTER_API_KEY.trim(), at: now };
    return cachedOpenRouterKey.key;
  }
  try {
    const { data } = await orbitAdmin
      .from("platform_settings")
      .select("value")
      .eq("key", "ai_openrouter_api_key")
      .maybeSingle();

    let val = data?.value;
    if (val && typeof val === "object" && "value" in val) {
      val = (val as { value?: unknown }).value;
    }
    const key = typeof val === "string" ? val.trim() : "";
    cachedOpenRouterKey = { key, at: now };
    return key || null;
  } catch (err) {
    console.warn("[embedding] could not load OpenRouter key from platform_settings", err);
    return null;
  }
}

/** Computes cosine similarity between two float vectors. */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length === 0 || b.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Fallback deterministic hash vector when no embedding provider is available. */
function pseudoVector(text: string, dim = 1536): number[] {
  const vec = new Array(dim).fill(0);
  const words = text.toLowerCase().replace(/[^\w\s]/g, " ").split(/\s+/).filter(Boolean);
  for (const w of words) {
    let h = 0;
    for (let i = 0; i < w.length; i++) {
      h = (Math.imul(31, h) + w.charCodeAt(i)) | 0;
    }
    const idx = Math.abs(h) % dim;
    vec[idx] += 1;
  }
  let sumSq = 0;
  for (let i = 0; i < dim; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq) || 1;
  for (let i = 0; i < dim; i++) vec[i] /= norm;
  return vec;
}

/** Generates embeddings for an array of text chunks using OpenRouter / OpenAI / Ollama / fallback. */
export async function generateEmbeddings(
  inputs: string | string[],
  overrideKey?: string | null,
): Promise<number[][]> {
  const items = (Array.isArray(inputs) ? inputs : [inputs]).map((s) => s.slice(0, 8000));
  if (items.length === 0) return [];

  // 1. Try OpenAI if key explicitly provided or in environment
  const openaiKey = overrideKey || process.env.OPENAI_API_KEY;
  if (openaiKey && !openaiKey.startsWith("sk-or-")) {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({ model: "text-embedding-3-small", input: items }),
      });
      if (res.ok) {
        const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
        const out: number[][] = new Array(items.length);
        for (const d of json.data) out[d.index] = d.embedding;
        return out;
      }
    } catch (err) {
      console.warn("[embedding] OpenAI embedding failed, trying next provider", err);
    }
  }

  // 2. Try OpenRouter (configured in platform_settings)
  const openRouterKey = await getOpenRouterKey();
  if (openRouterKey) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/text-embedding-3-small",
          input: items,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
        const out: number[][] = new Array(items.length);
        for (const d of json.data) out[d.index] = d.embedding;
        return out;
      }
    } catch (err) {
      console.warn("[embedding] OpenRouter embedding failed, trying next provider", err);
    }
  }

  // 3. Try Local Ollama if available
  try {
    const res = await fetch(`${OLLAMA_BASE_URL}/v1/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: OLLAMA_EMBED_MODEL, input: items }),
    });
    if (res.ok) {
      const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
      const out: number[][] = new Array(items.length);
      for (const d of json.data) out[d.index] = d.embedding;
      return out;
    }
  } catch {
    // Local Ollama offline or unreachable
  }

  // 4. Deterministic lexical fallback
  return items.map((txt) => pseudoVector(txt));
}

/** Searches knowledge chunks for a workspace or agent using semantic similarity + lexical rank. */
export async function searchChunks(params: {
  orbit: any;
  workspaceId?: string;
  agentId?: string;
  query: string;
  limit?: number;
  apiKey?: string;
}): Promise<Array<{ id: string; source_id: string; content: string; similarity: number }>> {
  const { orbit, workspaceId, agentId, query, limit = 5, apiKey } = params;
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) return [];

  let chunkRows: Array<{ id: string; source_id: string; content: string; embedding: string | null }> = [];

  try {
    if (agentId) {
      // Find sources linked to this agent
      const { data: agentSources } = await orbit
        .from("agent_knowledge_sources")
        .select("source_id")
        .eq("agent_id", agentId);

      const sourceIds = (agentSources ?? []).map((r: { source_id: string }) => r.source_id);
      if (sourceIds.length === 0) return [];

      const { data, error } = await orbit
        .from("knowledge_chunks")
        .select("id, source_id, content, embedding")
        .in("source_id", sourceIds)
        .limit(200);

      if (!error && data) chunkRows = data;
    } else if (workspaceId) {
      const { data, error } = await orbit
        .from("knowledge_chunks")
        .select("id, source_id, content, embedding")
        .eq("workspace_id", workspaceId)
        .limit(200);

      if (!error && data) chunkRows = data;
    }
  } catch (err) {
    console.error("[searchChunks] query failed", err);
    return [];
  }

  if (chunkRows.length === 0) return [];

  // Generate embedding for query
  let queryVec: number[] | null = null;
  try {
    const [v] = await generateEmbeddings(cleanQuery, apiKey);
    queryVec = v ?? null;
  } catch (e) {
    console.warn("[searchChunks] query embedding failed", e);
  }

  const queryTerms = cleanQuery.toLowerCase().split(/\s+/).filter((t) => t.length > 1);

  const scored = chunkRows.map((chunk) => {
    let semSim = 0;
    if (queryVec && chunk.embedding) {
      try {
        const chunkVec = JSON.parse(chunk.embedding);
        if (Array.isArray(chunkVec)) {
          semSim = cosineSimilarity(queryVec, chunkVec);
        }
      } catch {
        // embedding json parse error
      }
    }

    // Keyword match boost
    let termMatches = 0;
    const lowerContent = chunk.content.toLowerCase();
    for (const t of queryTerms) {
      if (lowerContent.includes(t)) termMatches++;
    }
    const keywordScore = queryTerms.length > 0 ? (termMatches / queryTerms.length) * 0.35 : 0;
    const totalScore = semSim * 0.7 + keywordScore;

    return {
      id: chunk.id,
      source_id: chunk.source_id,
      content: chunk.content,
      similarity: Number(totalScore.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, limit);
}
