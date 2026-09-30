import { ollamaChat, resolveOllamaModel } from "@/lib/ollama.server";

export const MODEL_NOT_AVAILABLE_MESSAGE = "This Model is not available";

export type RemoteProvider = "gemini" | "openai" | "anthropic" | "deepseek" | "qwen";

// [AI-POSTS · Ahasanul] OpenRouter is a gateway, not a model owner: with its
// key saved and switched on, every remote model above is reached through it
// on the one key, and the owners' own keys become optional.
export type Gateway = "openrouter";
/** Anything with a key and a card in Settings. */
export type KeyedProvider = RemoteProvider | Gateway;

/** Where a provider's credentials come from, and where its requests go.
 *
 *  Keys live in platform_settings so a super admin can add a provider from
 *  Settings without a deploy; the environment stays as a fallback so an
 *  existing server keeps working untouched.
 *
 *  baseUrl is configurable for the same reason, and because it is the whole
 *  cost of moving a provider behind a gateway such as OpenRouter later —
 *  change the URL, keep everything else.
 */
type ProviderDef = {
  /** platform_settings keys: `${settingPrefix}_api_key`, `${settingPrefix}_base_url` */
  settingPrefix: string;
  envKeyNames: string[];
  envBaseUrlName: string;
  defaultBaseUrl: string | null;
};

export const PROVIDER_DEFS: Record<KeyedProvider, ProviderDef> = {
  gemini: {
    settingPrefix: "ai_google",
    envKeyNames: ["GEMINI_API_KEY"],
    envBaseUrlName: "GEMINI_BASE_URL",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  },
  openai: {
    settingPrefix: "ai_openai",
    envKeyNames: ["OPENAI_API_KEY", "OPEN_API_KEY"],
    envBaseUrlName: "OPENAI_BASE_URL",
    defaultBaseUrl: "https://api.openai.com/v1",
  },
  anthropic: {
    settingPrefix: "ai_anthropic",
    envKeyNames: ["ANTHROPIC_API_KEY"],
    envBaseUrlName: "ANTHROPIC_BASE_URL",
    defaultBaseUrl: "https://api.anthropic.com/v1",
  },
  deepseek: {
    settingPrefix: "ai_deepseek",
    envKeyNames: ["DEEPSEEK_API_KEY"],
    envBaseUrlName: "DEEPSEEK_BASE_URL",
    defaultBaseUrl: "https://api.deepseek.com/v1",
  },
  qwen: {
    settingPrefix: "ai_qwen",
    envKeyNames: ["QWEN_API_KEY"],
    envBaseUrlName: "QWEN_BASE_URL",
    // Alibaba's endpoint is region-specific, so there is no sensible default.
    defaultBaseUrl: null,
  },
  // [AI-POSTS · Ahasanul] See Gateway above.
  openrouter: {
    settingPrefix: "ai_openrouter",
    envKeyNames: ["OPENROUTER_API_KEY"],
    envBaseUrlName: "OPENROUTER_BASE_URL",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
  },
};

// [AI-POSTS · Ahasanul] OpenRouter names models "<vendor>/<model>".
const OPENROUTER_VENDOR: Record<RemoteProvider, string> = {
  gemini: "google",
  openai: "openai",
  anthropic: "anthropic",
  deepseek: "deepseek",
  qwen: "qwen",
};

type RemoteModelConfig = {
  provider: RemoteProvider;
  upstreamModel: string;
  /** [AI-POSTS · Ahasanul] OpenRouter's id, when it isn't "<vendor>/<upstreamModel>". */
  openrouterModel?: string;
};

export const REMOTE_MODELS: Record<string, RemoteModelConfig> = {
  // ---- Google ----
  "google/gemini-3.6-flash": { provider: "gemini", upstreamModel: "gemini-3.6-flash" },
  "google/gemini-3.5-flash": { provider: "gemini", upstreamModel: "gemini-3.5-flash" },
  "google/gemini-3.5-flash-lite": { provider: "gemini", upstreamModel: "gemini-3.5-flash-lite" },
  "google/gemini-3.1-flash-lite": { provider: "gemini", upstreamModel: "gemini-3.1-flash-lite" },

  // Compatibility for agents saved before the Gemini 2.5 line was retired.
  // Google now returns 404 for every 2.5 id, so point them at the closest
  // model that still resolves rather than letting those agents break.
  "google/gemini-2.5-flash-lite": { provider: "gemini", upstreamModel: "gemini-3.5-flash-lite" },
  "google/gemini-2.5-flash": { provider: "gemini", upstreamModel: "gemini-3.5-flash" },
  "google/gemini-2.5-pro": { provider: "gemini", upstreamModel: "gemini-3.6-flash" },
  // Offered briefly before it turned out Google does not serve a 3.1 Pro on
  // this account; agents saved with it answer on the newest Flash instead.
  "google/gemini-3.1-pro": { provider: "gemini", upstreamModel: "gemini-3.6-flash" },

  // ---- OpenAI ----
  "openai/gpt-5.6-sol": { provider: "openai", upstreamModel: "gpt-5.6-sol" },
  "openai/gpt-5.6-terra": { provider: "openai", upstreamModel: "gpt-5.6-terra" },
  "openai/gpt-5.6-luna": { provider: "openai", upstreamModel: "gpt-5.6-luna" },

  // Agents saved while the GPT-5 line was current. Those ids no longer
  // resolve, so send them to the nearest GPT-5.6 tier.
  "openai/gpt-5": { provider: "openai", upstreamModel: "gpt-5.6-sol" },
  "openai/gpt-5-mini": { provider: "openai", upstreamModel: "gpt-5.6-terra" },
  "openai/gpt-5-nano": { provider: "openai", upstreamModel: "gpt-5.6-luna" },

  // ---- Anthropic ----
  "anthropic/claude-sonnet-5": { provider: "anthropic", upstreamModel: "claude-sonnet-5" },
  "anthropic/claude-haiku-4.5": {
    provider: "anthropic",
    upstreamModel: "claude-haiku-4-5-20251001",
    openrouterModel: "anthropic/claude-haiku-4.5",
  },

  // ---- DeepSeek ----
  "deepseek/deepseek-chat": { provider: "deepseek", upstreamModel: "deepseek-chat" },

  // ---- Qwen ----
  "qwen/qwen-plus": { provider: "qwen", upstreamModel: "qwen-plus" },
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

/* ------------------------------------------------------------------ */
/*  Credentials: platform_settings first, environment as fallback      */
/* ------------------------------------------------------------------ */

type StoredCredentials = Map<string, string>;

let credentialCache: { at: number; values: StoredCredentials } | null = null;
const CREDENTIAL_TTL_MS = 30_000;

/** Values saved by a super admin are wrapped as { value: "..." }, matching
 *  how the rest of platform_settings is stored. */
function extractSettingValue(raw: unknown): string | null {
  if (typeof raw === "string") return raw.trim() || null;
  if (raw && typeof raw === "object" && "value" in raw) {
    const inner = (raw as { value?: unknown }).value;
    if (typeof inner === "string") return inner.trim() || null;
  }
  return null;
}

/** Reads every AI credential in one query, cached briefly so a busy inbox does
 *  not hit the database once per reply. A saved key takes effect within the
 *  TTL without a restart. */
async function loadStoredCredentials(): Promise<StoredCredentials> {
  const now = Date.now();
  if (credentialCache && now - credentialCache.at < CREDENTIAL_TTL_MS) {
    return credentialCache.values;
  }

  const values: StoredCredentials = new Map();
  try {
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    const keys = Object.values(PROVIDER_DEFS).flatMap((def) => [
      `${def.settingPrefix}_api_key`,
      `${def.settingPrefix}_base_url`,
      `${def.settingPrefix}_enabled`,
      `${def.settingPrefix}_models`,
    ]);
    const { data } = await orbitAdmin
      .from("platform_settings")
      .select("key, value")
      .in("key", keys);
    for (const row of (data ?? []) as Array<{ key: string; value: unknown }>) {
      const value = extractSettingValue(row.value);
      if (value) values.set(row.key, value);
    }
  } catch (error) {
    // A database hiccup must not take the AI down when the environment can
    // still answer, so fall through to the env fallback with an empty map.
    console.error("[ai provider] could not read stored credentials", error);
  }

  credentialCache = { at: now, values };
  return values;
}

/** Drops the cache so a key saved in Settings applies immediately. */
export function invalidateAiCredentialCache() {
  credentialCache = null;
}

function envValue(names: string[]): string | null {
  ensureRuntimeEnvLoaded();
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return null;
}

export type ProviderCredentials = {
  apiKey: string | null;
  baseUrl: string | null;
  /** Where the key came from, so Settings can say so rather than claiming a
   *  provider is unconfigured while it is quietly answering from the env. */
  keySource: "settings" | "env" | null;
  /** A provider can be switched off without discarding its key. Absent means
   *  on, so a server configured only through .env keeps working. */
  enabled: boolean;
};

async function credentialsFor(provider: KeyedProvider): Promise<ProviderCredentials> {
  const def = PROVIDER_DEFS[provider];
  const stored = await loadStoredCredentials();

  const storedKey = stored.get(`${def.settingPrefix}_api_key`);
  const envKey = envValue(def.envKeyNames);
  const apiKey = storedKey ?? envKey;

  return {
    apiKey,
    baseUrl:
      stored.get(`${def.settingPrefix}_base_url`) ??
      envValue([def.envBaseUrlName]) ??
      def.defaultBaseUrl,
    keySource: storedKey ? "settings" : envKey ? "env" : null,
    enabled: stored.get(`${def.settingPrefix}_enabled`) !== "false",
  };
}

/** What Settings shows for each provider: whether a key exists, where it came
 *  from, and whether it is switched on. Never returns the key itself. */
export async function aiProviderStatus(): Promise<
  Record<
    KeyedProvider,
    {
      hasKey: boolean;
      keySource: "settings" | "env" | null;
      enabled: boolean;
      baseUrl: string | null;
    }
  >
> {
  const entries = await Promise.all(
    (Object.keys(PROVIDER_DEFS) as KeyedProvider[]).map(async (provider) => {
      const { apiKey, baseUrl, keySource, enabled } = await credentialsFor(provider);
      return [provider, { hasKey: Boolean(apiKey), keySource, enabled, baseUrl }] as const;
    }),
  );
  return Object.fromEntries(entries) as Awaited<ReturnType<typeof aiProviderStatus>>;
}

/** [AI-POSTS · Ahasanul] OpenRouter's key and URL when it is saved and
 *  switched on; null otherwise. Its switch means "route through OpenRouter",
 *  so turning it off falls back to each provider's own key at once. */
export async function openRouterGateway(): Promise<{ apiKey: string; baseUrl: string } | null> {
  const { apiKey, baseUrl, enabled } = await credentialsFor("openrouter");
  return apiKey && baseUrl && enabled ? { apiKey, baseUrl } : null;
}

const REMOTE_PROVIDERS = Object.keys(OPENROUTER_VENDOR) as RemoteProvider[];

/** Which model owners can currently answer, so the model list shows only what
 *  will work. With OpenRouter on, every owner can, key or not; each owner's
 *  own switch still decides whether customers are offered its models. */
export async function configuredProviders(): Promise<RemoteProvider[]> {
  const gateway = await openRouterGateway();
  const entries = await Promise.all(
    REMOTE_PROVIDERS.map(async (provider) => {
      const { apiKey, baseUrl, enabled } = await credentialsFor(provider);
      return [provider, Boolean(enabled && ((apiKey && baseUrl) || gateway))] as const;
    }),
  );
  return entries.filter(([, ok]) => ok).map(([provider]) => provider);
}

/** [AI-POSTS · Ahasanul] The id OpenRouter knows a model by. */
export function openRouterModelId(modelId: string): string | null {
  const config = REMOTE_MODELS[modelId];
  if (!config) return null;
  return config.openrouterModel ?? `${OPENROUTER_VENDOR[config.provider]}/${config.upstreamModel}`;
}

/* ------------------------------------------------------------------ */
/*  Model resolution                                                   */
/* ------------------------------------------------------------------ */

export type ResolvedAiModel =
  | { provider: "local"; model: string; apiKey: null }
  | {
      provider: RemoteProvider;
      model: string;
      apiKey: string;
      endpoint: string;
      /** [AI-POSTS · Ahasanul] Set when the request goes through OpenRouter. */
      via?: Gateway;
    };

function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/$/, "");
  return trimmed.endsWith("/chat/completions") ? trimmed : `${trimmed}/chat/completions`;
}

// Agents created before the "ollama/" prefix was introduced still store bare
// tags like "qwen2.5:3b". Those are local models too — without this they fall
// through to the remote lookup and fail with "This Model is not available".
export function isLocalModelId(modelId: string): boolean {
  if (modelId.startsWith("ollama/")) return true;
  if (!modelId || modelId.includes("/")) return false;
  return true;
}

export async function resolveAiModel(requested?: string | null): Promise<ResolvedAiModel> {
  const modelId = (requested ?? "").trim();
  if (isLocalModelId(modelId)) {
    return { provider: "local", model: resolveOllamaModel(modelId), apiKey: null };
  }

  const config = REMOTE_MODELS[modelId];
  if (!config) throw new AiModelUnavailableError();

  // [AI-POSTS · Ahasanul] OpenRouter, when on, carries every remote model.
  const gateway = await openRouterGateway();
  if (gateway) {
    return {
      provider: config.provider,
      model: openRouterModelId(modelId)!,
      apiKey: gateway.apiKey,
      endpoint: chatCompletionsUrl(gateway.baseUrl),
      via: "openrouter",
    };
  }

  // The switch decides what a customer may pick, not whether the key works.
  // Vision handover uses Gemini even when Gemini is withdrawn from the list,
  // and an agent already set to a withdrawn model keeps answering.
  const { apiKey, baseUrl } = await credentialsFor(config.provider);
  if (!apiKey || !baseUrl) throw new AiModelUnavailableError();

  return {
    provider: config.provider,
    model: config.upstreamModel,
    apiKey,
    endpoint: chatCompletionsUrl(baseUrl),
  };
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
    resolved = await resolveAiModel(body.model as string | undefined);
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
      // [AI-POSTS · Ahasanul] Names the app on OpenRouter's usage page.
      ...(resolved.via === "openrouter" ? { "X-Title": "Orbit Chatbot" } : {}),
    },
    body: JSON.stringify({ ...body, model: resolved.model }),
  });
}

/* ------------------------------------------------------------------ */
/*  Verifying a provider's models                                      */
/* ------------------------------------------------------------------ */

export type ModelProbe = { model: string; ok: boolean; error?: string };

/** Asks a provider to answer on each of its models, so the agent list can be
 *  built from what actually responds.
 *
 *  A published price list is not the same thing as what an account may call:
 *  Gemini 3.1 Pro was priced, documented and listed, and still returned "not
 *  found" for this key. The only reliable answer is to ask.
 */
export async function probeProviderModels(provider: KeyedProvider): Promise<ModelProbe[]> {
  const { apiKey, baseUrl } = await credentialsFor(provider);
  if (!apiKey || !baseUrl) return [];

  const endpoint = chatCompletionsUrl(baseUrl);
  // [AI-POSTS · Ahasanul] OpenRouter is checked on every model, by its own ids.
  const ids =
    provider === "openrouter"
      ? Object.keys(REMOTE_MODELS).map((value) => ({ value, upstream: openRouterModelId(value)! }))
      : Object.entries(REMOTE_MODELS)
          .filter(([, config]) => config.provider === provider)
          .map(([value, config]) => ({ value, upstream: config.upstreamModel }));

  // One id can be reached under several of our names (retired aliases point at
  // a current model); probe each upstream model once.
  const seen = new Map<string, Promise<ModelProbe>>();
  const probe = (upstream: string) => {
    const existing = seen.get(upstream);
    if (existing) return existing;
    const run = (async (): Promise<ModelProbe> => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          // Some models spend their whole budget on reasoning and return an
          // empty message, so a reply is not required — only that the call
          // was accepted.
          body: JSON.stringify({
            model: upstream,
            max_tokens: 400,
            messages: [{ role: "user", content: "ok" }],
          }),
        });
        if (res.ok) return { model: upstream, ok: true };
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        return {
          model: upstream,
          ok: false,
          error: body?.error?.message?.slice(0, 200) ?? `HTTP ${res.status}`,
        };
      } catch (error) {
        return { model: upstream, ok: false, error: String(error).slice(0, 200) };
      }
    })();
    seen.set(upstream, run);
    return run;
  };

  const results = await Promise.all(
    ids.map(async ({ value, upstream }) => {
      const r = await probe(upstream);
      return { ...r, model: value };
    }),
  );
  return results;
}

/** Model ids a super admin has verified for this provider, or null when the
 *  check has never been run — in which case every id is offered, which is how
 *  a server upgraded from an older build keeps behaving. */
export async function verifiedModelsFor(provider: RemoteProvider): Promise<string[] | null> {
  const stored = await loadStoredCredentials();
  // [AI-POSTS · Ahasanul] Through OpenRouter, what answers is what OpenRouter's
  // own check found, whichever owner the model belongs to.
  const source = (await openRouterGateway()) ? "openrouter" : provider;
  const raw = stored.get(`${PROVIDER_DEFS[source].settingPrefix}_models`);
  if (!raw) return null;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : [];
}
