// Server-only client for a local, self-hosted Ollama instance (OpenAI-compatible API).
// Replaces the previous Lovable AI Gateway / OpenAI / Gemini calls — no API key needed.

const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
export const OLLAMA_CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL || "qwen2.5:3b";
export const OLLAMA_EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";

// Old agent rows (created before this migration) still hold cloud model
// names like "google/gemini-2.5-flash" or "openai/gpt-5-mini" in ai_agents.model.
// Those aren't valid Ollama tags, so route anything recognizable as a
// leftover cloud name (or anything not shaped like a local tag) to the
// default local chat model instead of letting it 404 against Ollama.
const CLOUD_MODEL_MARKERS = /gemini|gpt-|gpt5|claude|text-embedding/i;

export function resolveOllamaModel(requested?: string | null): string {
  if (!requested) return OLLAMA_CHAT_MODEL;
  const stripped = requested.replace(/^(openai|google|anthropic)\//, "");
  if (CLOUD_MODEL_MARKERS.test(stripped)) return OLLAMA_CHAT_MODEL;
  const looksLikeOllamaTag = /^[a-z0-9._-]+(:[a-z0-9._-]+)?$/i.test(stripped);
  return looksLikeOllamaTag ? stripped : OLLAMA_CHAT_MODEL;
}

export async function ollamaChat(body: Record<string, unknown>): Promise<Response> {
  return fetch(`${OLLAMA_BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, model: resolveOllamaModel(body.model as string | undefined) }),
  });
}

export async function ollamaEmbed(input: string | string[]): Promise<number[][]> {
  const inputs = Array.isArray(input) ? input : [input];
  const res = await fetch(`${OLLAMA_BASE_URL}/v1/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: OLLAMA_EMBED_MODEL, input: inputs }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Ollama embedding failed [${res.status}]: ${t}`);
  }
  const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
  const out: number[][] = new Array(inputs.length);
  for (const d of json.data) out[d.index] = d.embedding;
  return out;
}
