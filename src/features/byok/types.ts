// [BYOK · Ahasanul] Shapes for "bring your own AI key". Safe for the browser:
// no keys here, only their last four characters.

export const BYOK_PROVIDERS = [
  "openai",
  "anthropic",
  "gemini",
  "deepseek",
  "qwen",
  "openrouter",
] as const;
export type ByokProvider = (typeof BYOK_PROVIDERS)[number];

// [AI-BALANCE-ALERT · Ahasanul] Customers add only an OpenRouter key for now,
// whose balance can be read for the low-balance alert. A key of another
// provider saved before stays shown and keeps working. Add a provider back
// here to offer it again.
export const ADDABLE_PROVIDERS: readonly ByokProvider[] = ["openrouter"];

export const PROVIDER_INFO: Record<
  ByokProvider,
  {
    label: string;
    brand: string;
    keyHint: string;
    site: string;
    needsBaseUrl?: boolean;
    /** What the key gives, for the page; the order follows the brand's chain. */
    description: string;
    models: string[];
  }
> = {
  openai: {
    label: "OpenAI",
    brand: "ChatGPT",
    keyHint: "sk-…",
    site: "platform.openai.com/api-keys",
    description: "ChatGPT models, the most capable first.",
    models: ["GPT-5.6 Sol", "GPT-5.6 Terra", "GPT-5.6 Luna"],
  },
  anthropic: {
    label: "Anthropic",
    brand: "Claude",
    keyHint: "sk-ant-…",
    site: "console.anthropic.com/settings/keys",
    description: "Claude models. Careful, well-written answers.",
    models: ["Claude Opus 5.5", "Claude Sonnet 5.5", "Claude Sonnet 5", "Claude Haiku 4.5"],
  },
  gemini: {
    label: "Google",
    brand: "Gemini",
    keyHint: "AIza…",
    site: "aistudio.google.com/apikey",
    description: "Gemini Flash. Fast, reads images too, and draws AI Post images.",
    models: ["Gemini 3.8 Flash", "Gemini 3.7 Flash", "Gemini 3.6 Flash", "Gemini 3.5 Flash"],
  },
  deepseek: {
    label: "DeepSeek",
    brand: "DeepSeek",
    keyHint: "sk-…",
    site: "platform.deepseek.com/api_keys",
    description: "DeepSeek models. Low cost, strong reasoning.",
    models: ["DeepSeek V4 Pro", "DeepSeek V4.1 Flash", "DeepSeek Chat"],
  },
  qwen: {
    label: "Alibaba Cloud",
    brand: "Qwen",
    keyHint: "sk-…",
    site: "dashscope.console.aliyun.com",
    needsBaseUrl: true,
    description: "Qwen models from Alibaba Cloud (DashScope).",
    models: ["Qwen3 Max", "Qwen Plus"],
  },
  openrouter: {
    label: "OpenRouter",
    brand: "All brands (one key)",
    keyHint: "sk-or-…",
    site: "openrouter.ai/keys",
    description: "One key for every brand above, plus OpenRouter Auto. Also draws AI Post images.",
    models: ["ChatGPT", "Claude", "Gemini", "DeepSeek", "Qwen", "Auto"],
  },
};

/** One saved key as the page sees it. */
export type SavedKey = {
  provider: ByokProvider;
  last4: string;
  base_url: string | null;
  is_enabled: boolean;
  status: "ok" | "rejected" | "unknown";
  last_error: string | null;
  last_checked_at: string | null;
  updated_at: string;
};

export type AiSource = "own" | "orbit";

/** What a workspace may answer with right now, and why. */
export type AiAccess = {
  /** What replies use: its own keys, Orbit AI, or nothing (limits reached). */
  effective: "own" | "orbit" | "off";
  /** The workspace's choice when both are open to it. */
  chosen: AiSource;
  billing_mode: "plan" | "subscription";
  /** Subscription mode bought and paid up: own keys are allowed. */
  subscription_valid: boolean;
  subscription_valid_until: string | null;
  /** A plan with time and tokens left: Orbit AI is allowed. */
  plan_valid: boolean;
  own_available: boolean;
  orbit_available: boolean;
  /** Both open, so the switch shows. */
  can_switch: boolean;
  /** Orbit AI and free-model tokens this month against the plan's limit;
   *  -1 means no limit. Own-key tokens never count. */
  tokens_used: number;
  tokens_limit: number;
  /** Whether running out of tokens actually turns replies off (admin switch). */
  enforced: boolean;
  /** Providers with an enabled key. */
  own_providers: ByokProvider[];
  /** Why replies are off, in words for the owner. */
  off_reason: string | null;
};

export function maskKey(key: string): string {
  return key.trim().slice(-4);
}
