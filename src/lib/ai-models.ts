// What an agent can be set to, shared by the server function that filters the
// list and the dropdown that renders it. Safe to import from the browser — no
// keys or server code here.
//
// [MODEL-BRANDS · Ahasanul] Agents pick a brand, not a model. Which model a
// brand runs (its most capable first, stepping down when busy) is decided on
// the server in BRAND_CHAINS, ai-provider.server.ts, and can change without
// touching a single agent.

export const LOCAL_MODEL_OPTION = {
  value: "ollama/qwen2.5:3b",
  label: "Powerful Orbit AI (Free)",
};

export type ModelOption = { value: string; label: string };

/** In the order the dropdown shows them. Values match Brand in
 *  ai-provider.server.ts, prefixed "brand/". */
export const BRAND_OPTIONS: ModelOption[] = [
  { value: "brand/chatgpt", label: "ChatGPT" },
  { value: "brand/claude", label: "Claude" },
  { value: "brand/gemini", label: "Gemini" },
  { value: "brand/deepseek", label: "DeepSeek" },
  { value: "brand/qwen", label: "Qwen" },
  { value: "brand/openrouter", label: "OpenRouter" },
];

// Agents saved before brands held a specific model id; each belongs to the
// brand of its provider.
const PROVIDER_PREFIX_TO_BRAND: Record<string, string> = {
  "openai/": "brand/chatgpt",
  "anthropic/": "brand/claude",
  "google/": "brand/gemini",
  "deepseek/": "brand/deepseek",
  "qwen/": "brand/qwen",
};

/** The brand a saved model belongs to; the free model and brands as they are. */
export function toBrandValue(model: string): string {
  if (!model || model.startsWith("brand/") || !model.includes("/") || model.startsWith("ollama/")) {
    return model;
  }
  const prefix = Object.keys(PROVIDER_PREFIX_TO_BRAND).find((p) => model.startsWith(p));
  return prefix ? PROVIDER_PREFIX_TO_BRAND[prefix] : model;
}

/** The name to show for whatever an agent is set to. */
export function modelLabel(model: string): string {
  const value = toBrandValue(model);
  if (!value.includes("/") || value.startsWith("ollama/")) return LOCAL_MODEL_OPTION.label;
  return BRAND_OPTIONS.find((o) => o.value === value)?.label ?? model;
}

/** Shown while the real list is loading, and if that request fails, so the
 *  dropdown is never empty and an existing agent can always be edited. */
export const FALLBACK_MODEL_OPTIONS: ModelOption[] = [
  LOCAL_MODEL_OPTION,
  { value: "brand/gemini", label: "Gemini" },
];
