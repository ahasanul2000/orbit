import { ollamaChat, resolveOllamaModel } from "@/lib/ollama.server";
// [ACCOUNTING · Ahasanul] Every reply is recorded for per-user billing.
import { observeUsage } from "@/features/accounting/record.server";
import type { AiUsageContext } from "@/features/accounting/types";
// [BYOK · Ahasanul] A workspace on the Subscription mode may answer with its own keys.
import { getAiAccess } from "@/features/byok/access.server";
import { ownCredentials, type OwnCredentials } from "@/features/byok/keys.server";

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
  /** [MODEL-BRANDS · Ahasanul] Reachable only through OpenRouter: the
   *  provider's own API id isn't known for certain, so its key isn't tried. */
  openrouterOnly?: boolean;
};

export const REMOTE_MODELS: Record<string, RemoteModelConfig> = {
  // ---- Google ----
  // [MODEL-BRANDS · Ahasanul] The newest Flash models, top of the Gemini brand.
  "google/gemini-3.8-flash": { provider: "gemini", upstreamModel: "gemini-3.8-flash" },
  "google/gemini-3.7-flash": { provider: "gemini", upstreamModel: "gemini-3.7-flash" },
  "google/gemini-3.6-flash": { provider: "gemini", upstreamModel: "gemini-3.6-flash" },
  "google/gemini-3.5-flash": { provider: "gemini", upstreamModel: "gemini-3.5-flash" },
  "google/gemini-3.5-flash-lite": { provider: "gemini", upstreamModel: "gemini-3.5-flash-lite" },
  "google/gemini-3.1-flash-lite": { provider: "gemini", upstreamModel: "gemini-3.1-flash-lite" },
  // [VOICE · Ahasanul] Gemini's own endpoint refuses WhatsApp's ogg audio; OpenRouter takes it.
  "google/gemini-3.5-flash-lite-voice": {
    provider: "gemini",
    upstreamModel: "gemini-3.5-flash-lite",
    openrouterOnly: true,
  },
  "google/gemini-3.1-flash-lite-voice": {
    provider: "gemini",
    upstreamModel: "gemini-3.1-flash-lite",
    openrouterOnly: true,
  },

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
  // [MODEL-BRANDS · Ahasanul] Newest Claude models, through OpenRouter only.
  "anthropic/claude-opus-5.5": {
    provider: "anthropic",
    upstreamModel: "claude-opus-5.5",
    openrouterOnly: true,
  },
  "anthropic/claude-sonnet-5.5": {
    provider: "anthropic",
    upstreamModel: "claude-sonnet-5.5",
    openrouterOnly: true,
  },
  "anthropic/claude-sonnet-5": { provider: "anthropic", upstreamModel: "claude-sonnet-5" },
  "anthropic/claude-haiku-4.5": {
    provider: "anthropic",
    upstreamModel: "claude-haiku-4-5-20251001",
    openrouterModel: "anthropic/claude-haiku-4.5",
  },

  // ---- DeepSeek ----
  // [MODEL-BRANDS · Ahasanul] V4 models through OpenRouter only.
  "deepseek/deepseek-v4-pro": {
    provider: "deepseek",
    upstreamModel: "deepseek-v4-pro",
    openrouterOnly: true,
  },
  "deepseek/deepseek-v4.1-flash": {
    provider: "deepseek",
    upstreamModel: "deepseek-v4.1-flash",
    openrouterOnly: true,
  },
  "deepseek/deepseek-chat": { provider: "deepseek", upstreamModel: "deepseek-chat" },

  // ---- Qwen ----
  // [MODEL-BRANDS · Ahasanul] Qwen3 Max through OpenRouter only.
  "qwen/qwen3-max": { provider: "qwen", upstreamModel: "qwen3-max", openrouterOnly: true },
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
      // [MODEL-BRANDS · Ahasanul] What failed the last "Check models".
      `${def.settingPrefix}_failed_models`,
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

/* ------------------------------------------------------------------ */
/*  [MODEL-BRANDS · Ahasanul] Brands                                   */
/* ------------------------------------------------------------------ */

// Agents pick a brand ("brand/gemini"), not a model. Each brand runs its most
// capable model first and steps down when that one is busy or down. Every
// model is tried on the provider's own key first, then through OpenRouter as
// a backup. Changing what a brand runs is a change to this list only.
export const BRAND_PREFIX = "brand/";
export type Brand = "chatgpt" | "claude" | "gemini" | "deepseek" | "qwen" | "openrouter";

export const BRAND_CHAINS: Record<
  Exclude<Brand, "openrouter">,
  { provider: RemoteProvider; models: string[] }
> = {
  // [MODEL-BRANDS · Ahasanul] ChatGPT's small model first: on ACI's agent it gave
  // the same prices and numbers as sol at about a thirtieth of the cost. The
  // larger ones answer only when it can't.
  chatgpt: {
    provider: "openai",
    models: ["openai/gpt-5.6-luna", "openai/gpt-5.6-terra", "openai/gpt-5.6-sol"],
  },
  claude: {
    provider: "anthropic",
    models: [
      "anthropic/claude-opus-5.5",
      "anthropic/claude-sonnet-5.5",
      "anthropic/claude-sonnet-5",
      "anthropic/claude-haiku-4.5",
    ],
  },
  gemini: {
    provider: "gemini",
    models: [
      "google/gemini-3.8-flash",
      "google/gemini-3.7-flash",
      "google/gemini-3.6-flash",
      "google/gemini-3.5-flash",
    ],
  },
  deepseek: {
    provider: "deepseek",
    models: ["deepseek/deepseek-v4-pro", "deepseek/deepseek-v4.1-flash", "deepseek/deepseek-chat"],
  },
  qwen: { provider: "qwen", models: ["qwen/qwen3-max", "qwen/qwen-plus"] },
};

/** OpenRouter picks the best model for each message itself. */
const OPENROUTER_AUTO = "openrouter/auto";

export function brandOf(modelId: string): Brand | null {
  if (modelId.startsWith(BRAND_PREFIX)) {
    const brand = modelId.slice(BRAND_PREFIX.length) as Brand;
    return brand === "openrouter" || brand in BRAND_CHAINS ? brand : null;
  }
  const provider = REMOTE_MODELS[modelId]?.provider;
  if (!provider) return null;
  return (
    (Object.keys(BRAND_CHAINS) as Array<keyof typeof BRAND_CHAINS>).find(
      (b) => BRAND_CHAINS[b].provider === provider,
    ) ?? null
  );
}

type Attempt = Extract<ResolvedAiModel, { endpoint: string }>;

/** Models that failed the last "Check models" on this route. Only failures are
 *  skipped: a model added since the check is tried, not hidden. */
function failedOn(stored: StoredCredentials, provider: KeyedProvider): Set<string> {
  const raw = stored.get(`${PROVIDER_DEFS[provider].settingPrefix}_failed_models`) ?? "";
  return new Set(
    raw
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
}

/** Every way to reach these models, best first: for each model, its own
 *  provider's key, then OpenRouter. A model that failed an admin's "Check
 *  models" on a route is left off that route. */
async function attemptsFor(modelIds: string[]): Promise<Attempt[]> {
  const stored = await loadStoredCredentials();
  const gateway = await openRouterGateway();
  const orFailed = failedOn(stored, "openrouter");
  const attempts: Attempt[] = [];
  for (const id of [...new Set(modelIds)]) {
    const config = REMOTE_MODELS[id];
    if (!config) continue;
    if (!config.openrouterOnly) {
      const { apiKey, baseUrl } = await credentialsFor(config.provider);
      if (apiKey && baseUrl && !failedOn(stored, config.provider).has(id)) {
        attempts.push({
          provider: config.provider,
          model: config.upstreamModel,
          apiKey,
          endpoint: chatCompletionsUrl(baseUrl),
        });
      }
    }
    if (gateway && !orFailed.has(id)) {
      attempts.push({
        provider: config.provider,
        model: openRouterModelId(id)!,
        apiKey: gateway.apiKey,
        endpoint: chatCompletionsUrl(gateway.baseUrl),
        via: "openrouter",
      });
    }
  }
  return attempts;
}

async function brandAttempts(brand: Brand): Promise<Attempt[]> {
  if (brand !== "openrouter") return attemptsFor(BRAND_CHAINS[brand].models);
  const gateway = await openRouterGateway();
  if (!gateway) return [];
  const auto: Attempt = {
    provider: "gemini",
    model: OPENROUTER_AUTO,
    apiKey: gateway.apiKey,
    endpoint: chatCompletionsUrl(gateway.baseUrl),
    via: "openrouter",
  };
  const backup = (await attemptsFor(BRAND_CHAINS.gemini.models)).filter(
    (x) => x.via === "openrouter",
  );
  return [auto, ...backup];
}

/** How a request for this model is answered. A brand that can't be reached
 *  (its key removed, OpenRouter switched off) falls back to Gemini, then to
 *  the free self-hosted model, so a customer always gets a reply. A specific
 *  model id runs that model first, then the rest of its brand. */
async function routeFor(
  modelId: string,
  opts: { brandFirst?: boolean; exact?: boolean } = {}, // [VOICE · Ahasanul] exact
): Promise<{ local: string } | { attempts: Attempt[] }> {
  if (isLocalModelId(modelId)) return { local: resolveOllamaModel(modelId) };
  const brand = brandOf(modelId);
  if (modelId.startsWith(BRAND_PREFIX)) {
    if (!brand) throw new AiModelUnavailableError();
    let attempts = await brandAttempts(brand);
    if (attempts.length === 0 && brand !== "gemini") attempts = await brandAttempts("gemini");
    return attempts.length ? { attempts } : { local: resolveOllamaModel("") };
  }
  if (!REMOTE_MODELS[modelId]) throw new AiModelUnavailableError();
  // [VOICE · Ahasanul] exact: only this model, never a larger one of its brand.
  const chain = !opts.exact && brand && brand !== "openrouter" ? BRAND_CHAINS[brand].models : [];
  // Replies treat a saved model id as its brand (most capable first), so an
  // agent set up before brands answers like one set to the brand.
  const order = opts.brandFirst ? [...chain, modelId] : [modelId, ...chain];
  const attempts = await attemptsFor(order);
  if (attempts.length === 0) throw new AiModelUnavailableError();
  return { attempts };
}

/* ------------------------------------------------------------------ */
/*  [BYOK · Ahasanul] Answering with a workspace's own keys            */
/* ------------------------------------------------------------------ */

/** The same attempts as attemptsFor(), on the workspace's keys instead of
 *  Orbit's: the provider's own key first, then the workspace's OpenRouter key.
 *  Platform settings ("Check models" failures) don't apply to their keys. */
export function ownAttemptsFor(modelIds: string[], creds: OwnCredentials): Attempt[] {
  const attempts: Attempt[] = [];
  for (const id of [...new Set(modelIds)]) {
    const config = REMOTE_MODELS[id];
    if (!config) continue;
    const native = creds[config.provider];
    const nativeBase = native?.baseUrl ?? PROVIDER_DEFS[config.provider].defaultBaseUrl;
    if (native && nativeBase && !config.openrouterOnly) {
      attempts.push({
        provider: config.provider,
        model: config.upstreamModel,
        apiKey: native.apiKey,
        endpoint: chatCompletionsUrl(nativeBase),
      });
    }
    if (creds.openrouter) {
      attempts.push({
        provider: config.provider,
        model: openRouterModelId(id)!,
        apiKey: creds.openrouter.apiKey,
        endpoint: chatCompletionsUrl(creds.openrouter.baseUrl ?? PROVIDER_DEFS.openrouter.defaultBaseUrl!),
        via: "openrouter",
      });
    }
  }
  return attempts;
}

function ownBrandAttempts(brand: Brand, creds: OwnCredentials): Attempt[] {
  if (brand === "openrouter") {
    if (!creds.openrouter) return [];
    return [
      {
        provider: "gemini",
        model: OPENROUTER_AUTO,
        apiKey: creds.openrouter.apiKey,
        endpoint: chatCompletionsUrl(creds.openrouter.baseUrl ?? PROVIDER_DEFS.openrouter.defaultBaseUrl!),
        via: "openrouter",
      },
    ];
  }
  return ownAttemptsFor(BRAND_CHAINS[brand].models, creds);
}

const OWN_FALLBACK_BRANDS: Brand[] = ["chatgpt", "claude", "gemini", "deepseek", "qwen", "openrouter"];

/** How a request is answered on the workspace's own keys. A brand their keys
 *  don't cover falls back to the first brand they do. Null when no key can
 *  answer at all. */
export function ownRouteFor(
  modelId: string,
  creds: OwnCredentials,
): { local: string } | { attempts: Attempt[] } | null {
  if (isLocalModelId(modelId)) return { local: resolveOllamaModel(modelId) };
  const brand = brandOf(modelId);
  let attempts: Attempt[] = [];
  if (modelId.startsWith(BRAND_PREFIX)) {
    if (brand) attempts = ownBrandAttempts(brand, creds);
  } else if (REMOTE_MODELS[modelId]) {
    const chain = brand && brand !== "openrouter" ? BRAND_CHAINS[brand].models : [];
    attempts = ownAttemptsFor([...chain, modelId], creds);
  }
  for (const fallback of OWN_FALLBACK_BRANDS) {
    if (attempts.length > 0) break;
    attempts = ownBrandAttempts(fallback, creds);
  }
  return attempts.length ? { attempts } : null;
}

/** The brands a workspace's own keys can answer, for the agent model list. */
export function ownBrands(creds: OwnCredentials): Brand[] {
  return OWN_FALLBACK_BRANDS.filter((b) => ownBrandAttempts(b, creds).length > 0);
}

/** Replies are off for this workspace (plan ended or tokens used up). */
function aiOffResponse(reason: string | null) {
  return new Response(reason ?? "AI replies are off for this workspace.", {
    status: 402,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

/** Which brands can answer right now, for the agent model list. A provider's
 *  own switch still hides its brand from customers. */
export async function availableBrands(): Promise<Brand[]> {
  const status = await aiProviderStatus();
  const out: Brand[] = [];
  for (const brand of Object.keys(BRAND_CHAINS) as Array<keyof typeof BRAND_CHAINS>) {
    if (!status[BRAND_CHAINS[brand].provider]?.enabled) continue;
    if ((await brandAttempts(brand)).length) out.push(brand);
  }
  if (await openRouterGateway()) out.push("openrouter");
  return out;
}

export async function resolveAiModel(requested?: string | null): Promise<ResolvedAiModel> {
  const modelId = (requested ?? "").trim();
  const route = await routeFor(modelId);
  if ("local" in route) return { provider: "local", model: route.local, apiKey: null };
  return route.attempts[0];
}

function unavailableResponse() {
  return new Response(MODEL_NOT_AVAILABLE_MESSAGE, {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

// [MODEL-BRANDS · Ahasanul] How long a model may take before the next one is
// tried. Streaming replies show their first words within seconds, so their
// limit is short; a full reply needs longer.
const STREAM_START_LIMIT_MS = 12_000;
const FULL_REPLY_LIMIT_MS = 25_000;

/** [ACCOUNTING · Ahasanul] The model an attempt runs, named the OpenRouter way
 *  (vendor/model) whichever route it takes, so usage and prices line up. */
function usageModelName(attempt: Attempt): string {
  if (attempt.via === "openrouter") return attempt.model;
  const id = Object.keys(REMOTE_MODELS).find(
    (key) =>
      REMOTE_MODELS[key].provider === attempt.provider &&
      REMOTE_MODELS[key].upstreamModel === attempt.model,
  );
  return (
    (id && openRouterModelId(id)) ||
    `${OPENROUTER_VENDOR[attempt.provider as RemoteProvider] ?? attempt.provider}/${attempt.model}`
  );
}

/** [ACCOUNTING · Ahasanul] `usage` says who the reply is for (workspace, user,
 *  Page, feature), so its tokens and cost are billed to the right person. */
export async function aiChat(
  body: Record<string, unknown>,
  usage: AiUsageContext = {},
): Promise<Response> {
  let route: Awaited<ReturnType<typeof routeFor>> | null = null;
  // [BYOK · Ahasanul] Own keys, Orbit AI or nothing, per the workspace's
  // billing. Without a workspace, or on any error here, Orbit AI as before.
  let ownKey = false;
  if (usage.workspaceId) {
    const access = await getAiAccess(usage.workspaceId);
    if (access.effective === "own") {
      const creds = await ownCredentials(usage.workspaceId).catch(() => ({}));
      // [VOICE · Ahasanul] exact: their key for this model, or not at all.
      const exactAttempts = usage.exactModel ? ownAttemptsFor([String(body.model ?? "").trim()], creds) : [];
      const own = usage.exactModel
        ? exactAttempts.length > 0
          ? { attempts: exactAttempts }
          : null
        : ownRouteFor(String(body.model ?? "").trim(), creds);
      if (own) {
        route = own;
        ownKey = !("local" in own);
      } else if (!access.orbit_available) {
        return aiOffResponse("None of your API keys could answer. Check them under My API keys.");
      }
    } else if (access.effective === "off") {
      return aiOffResponse(access.off_reason);
    }
  }
  if (!route) {
    try {
      route = await routeFor(String(body.model ?? "").trim(), {
        brandFirst: true,
        exact: usage.exactModel, // [VOICE · Ahasanul]
      });
    } catch (error) {
      if (error instanceof AiModelUnavailableError) return unavailableResponse();
      throw error;
    }
  }

  if ("local" in route) {
    const res = await ollamaChat({ ...body, model: route.local });
    return observeUsage(res, { ...usage, model: `ollama/${route.local}`, route: "local" });
  }

  // [MODEL-BRANDS · Ahasanul] Down the list until one answers in time.
  const limit = body.stream ? STREAM_START_LIMIT_MS : FULL_REPLY_LIMIT_MS;
  let last: Response | null = null;
  for (const attempt of route.attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limit);
    try {
      const res = await fetch(attempt.endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${attempt.apiKey}`,
          // [AI-POSTS · Ahasanul] Names the app on OpenRouter's usage page.
          ...(attempt.via === "openrouter" ? { "X-Title": "Orbit Chatbot" } : {}),
        },
        body: JSON.stringify({
          ...body,
          model: attempt.model,
          // [ACCOUNTING · Ahasanul] Asks OpenRouter to say what the reply cost.
          ...(attempt.via === "openrouter" ? { usage: { include: true } } : {}),
        }),
      });
      // Headers are in: from here a streamed body must not be cut off.
      clearTimeout(timer);
      if (res.ok) {
        return observeUsage(res, {
          ...usage,
          model: usageModelName(attempt),
          route: attempt.via === "openrouter" ? "openrouter" : "direct",
          ownKey, // [BYOK · Ahasanul] billed by the provider to the workspace, not by us
        });
      }
      console.error(
        "[ai] model failed, trying the next",
        attempt.model,
        attempt.via ?? "direct",
        res.status,
      );
      last = res;
    } catch (error) {
      clearTimeout(timer);
      console.error(
        "[ai] model timed out or unreachable, trying the next",
        attempt.model,
        attempt.via ?? "direct",
        String(error).slice(0, 120),
      );
    }
  }
  return last ?? unavailableResponse();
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
          // [MODEL-BRANDS · Ahasanul] OpenRouter-only models aren't asked of the provider.
          .filter(([, config]) => config.provider === provider && !config.openrouterOnly)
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
  await rememberFailures(provider, results);
  return results;
}

/** [MODEL-BRANDS · Ahasanul] Records what failed this check, which is what
 *  routing skips, so a model added after the check is still tried rather than
 *  hidden. Kept here so the admin screen needs no change. */
async function rememberFailures(provider: KeyedProvider, results: ModelProbe[]): Promise<void> {
  const failed = results.filter((r) => !r.ok).map((r) => r.model);
  try {
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    await orbitAdmin.from("platform_settings").upsert(
      {
        key: `${PROVIDER_DEFS[provider].settingPrefix}_failed_models`,
        value: { value: failed.join(",") },
        is_secret: false,
      },
      { onConflict: "key" },
    );
    invalidateAiCredentialCache();
  } catch (error) {
    console.error("[ai provider] could not record failed models", error);
  }
}

/** Model ids a super admin has verified for this provider, or null when the
 *  check has never been run — in which case every id is offered, which is how
 *  a server upgraded from an older build keeps behaving. */
export async function verifiedModelsFor(provider: RemoteProvider): Promise<string[] | null> {
  const stored = await loadStoredCredentials();
  const raw = stored.get(`${PROVIDER_DEFS[provider].settingPrefix}_models`);
  if (!raw) return null;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : [];
}
