import { ollamaChat, resolveOllamaModel } from "@/lib/ollama.server";

export const MODEL_NOT_AVAILABLE_MESSAGE = "This Model is not available";

type RemoteProvider = "gemini" | "openai" | "qwen";
type RemoteModelConfig = {
  provider: RemoteProvider;
  upstreamModel: string;
  keyEnvNames: string[];
};

const REMOTE_MODELS: Record<string, RemoteModelConfig> = {
  "google/gemini-3.6-flash": {
    provider: "gemini",
    upstreamModel: "gemini-3.6-flash",
    keyEnvNames: ["GEMINI_API_KEY"],
  },
  "google/gemini-3.5-flash": {
    provider: "gemini",
    upstreamModel: "gemini-3.5-flash",
    keyEnvNames: ["GEMINI_API_KEY"],
  },
  "google/gemini-3.5-flash-lite": {
    provider: "gemini",
    upstreamModel: "gemini-3.5-flash-lite",
    keyEnvNames: ["GEMINI_API_KEY"],
  },
  // Compatibility for agents saved before the Gemini 2.5 line was retired.
  // Google now returns 404 for every 2.5 id, so point them at the closest
  // model that still resolves rather than letting those agents break.
  "google/gemini-2.5-flash-lite": {
    provider: "gemini",
    upstreamModel: "gemini-3.5-flash-lite",
    keyEnvNames: ["GEMINI_API_KEY"],
  },
  "google/gemini-2.5-flash": {
    provider: "gemini",
    upstreamModel: "gemini-3.5-flash",
    keyEnvNames: ["GEMINI_API_KEY"],
  },
  "google/gemini-2.5-pro": {
    provider: "gemini",
    upstreamModel: "gemini-3.6-flash",
    keyEnvNames: ["GEMINI_API_KEY"],
  },
  "openai/gpt-5": {
    provider: "openai",
    upstreamModel: "gpt-5",
    keyEnvNames: ["OPENAI_API_KEY", "OPEN_API_KEY"],
  },
  "openai/gpt-5-mini": {
    provider: "openai",
    upstreamModel: "gpt-5-mini",
    keyEnvNames: ["OPENAI_API_KEY", "OPEN_API_KEY"],
  },
  "openai/gpt-5-nano": {
    provider: "openai",
    upstreamModel: "gpt-5-nano",
    keyEnvNames: ["OPENAI_API_KEY", "OPEN_API_KEY"],
  },
  "qwen/qwen-plus": {
    provider: "qwen",
    upstreamModel: "qwen-plus",
    keyEnvNames: ["QWEN_API_KEY"],
  },
};

let runtimeEnvLoaded = false;

function ensureRuntimeEnvLoaded() {
  if (runtimeEnvLoaded) return;
  runtimeEnvLoaded = true;
  try {
    process.loadEnvFile?.();
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code !== "ENOENT") console.error("[ai provider] could not load runtime .env", error);
  }
}

export class AiModelUnavailableError extends Error {
  constructor() {
    super(MODEL_NOT_AVAILABLE_MESSAGE);
    this.name = "AiModelUnavailableError";
  }
}

function readFirstConfiguredKey(names: string[]): string | null {
  ensureRuntimeEnvLoaded();
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return null;
}

export type ResolvedAiModel =
  | { provider: "local"; model: string; apiKey: null }
  | { provider: RemoteProvider; model: string; apiKey: string; endpoint: string };

function resolveRemoteEndpoint(provider: RemoteProvider): string {
  if (provider === "gemini") {
    return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
  }
  if (provider === "openai") return "https://api.openai.com/v1/chat/completions";

  ensureRuntimeEnvLoaded();
  const configuredBaseUrl = process.env.QWEN_BASE_URL?.trim().replace(/\/$/, "");
  if (!configuredBaseUrl) throw new AiModelUnavailableError();
  return configuredBaseUrl.endsWith("/chat/completions")
    ? configuredBaseUrl
    : `${configuredBaseUrl}/chat/completions`;
}

// Agents created before the "ollama/" prefix was introduced still store bare
// tags like "qwen2.5:3b". Those are local models too — without this they fall
// through to the remote lookup and fail with "This Model is not available".
export function isLocalModelId(modelId: string): boolean {
  if (modelId.startsWith("ollama/")) return true;
  if (!modelId || modelId.includes("/")) return false;
  return true;
}

export function resolveAiModel(requested?: string | null): ResolvedAiModel {
  const modelId = (requested ?? "").trim();
  if (isLocalModelId(modelId)) {
    return { provider: "local", model: resolveOllamaModel(modelId), apiKey: null };
  }

  const config = REMOTE_MODELS[modelId];
  if (!config) throw new AiModelUnavailableError();
  const apiKey = readFirstConfiguredKey(config.keyEnvNames);
  if (!apiKey) throw new AiModelUnavailableError();
  const endpoint = resolveRemoteEndpoint(config.provider);
  return { provider: config.provider, model: config.upstreamModel, apiKey, endpoint };
}

function unavailableResponse() {
  return new Response(MODEL_NOT_AVAILABLE_MESSAGE, {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export async function aiChat(body: Record<string, unknown>): Promise<Response> {
  let resolved: ResolvedAiModel;
  try {
    resolved = resolveAiModel(body.model as string | undefined);
  } catch (error) {
    if (error instanceof AiModelUnavailableError) return unavailableResponse();
    throw error;
  }

  if (resolved.provider === "local") {
    return ollamaChat({ ...body, model: resolved.model });
  }

  return fetch(resolved.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${resolved.apiKey}`,
    },
    body: JSON.stringify({ ...body, model: resolved.model }),
  });
}
