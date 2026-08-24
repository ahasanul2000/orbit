// Routes a chat request to whichever engine an agent's model implies:
// local Ollama (free, self-hosted), Google Gemini, or OpenAI (cloud, billed
// per use if a key is configured). The exact requested model name is passed
// through as-is to cloud providers — some legacy/renamed model ids (e.g. the
// old "gemini-2.5-*" line) now 404 upstream; that's surfaced honestly rather
// than silently substituted, so an agent set to an unavailable model fails
// visibly instead of quietly answering with a different model.

import { ollamaChat, resolveOllamaModel } from "@/lib/ollama.server";

export type ResolvedModel = { provider: "local" | "gemini" | "openai"; model: string };

export function resolveModel(requested?: string | null): ResolvedModel {
  const m = (requested || "").trim();
  if (/gemini/i.test(m)) {
    return { provider: "gemini", model: m.replace(/^google\//, "") };
  }
  if (/^openai\//i.test(m) || /^gpt-/i.test(m)) {
    return { provider: "openai", model: m.replace(/^openai\//, "") };
  }
  return { provider: "local", model: resolveOllamaModel(m) };
}

function missingKeyResponse(envVar: string): Response {
  return new Response(JSON.stringify({ error: { message: `${envVar} is not configured` } }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });
}

async function geminiChat(body: Record<string, unknown>): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return missingKeyResponse("GEMINI_API_KEY");
  if (body.stream) body.stream_options = { include_usage: true };
  return fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
}

async function openaiChat(body: Record<string, unknown>): Promise<Response> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return missingKeyResponse("OPENAI_API_KEY");
  if (body.stream) body.stream_options = { include_usage: true };
  return fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
}

// Drop-in replacement for a direct ollamaChat() call: picks the right
// engine for body.model and normalizes the model field before sending.
export async function aiChat(body: Record<string, unknown>): Promise<Response> {
  const { provider, model } = resolveModel(body.model as string | undefined);
  const outBody = { ...body, model };
  if (provider === "gemini") return geminiChat(outBody);
  if (provider === "openai") return openaiChat(outBody);
  return ollamaChat(outBody);
}
