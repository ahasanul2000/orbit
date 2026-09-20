// Display names for the models an agent can be set to, shared by the server
// function that filters them and the dropdown that renders them. Safe to
// import from the browser — no keys or server code here.
//
// Order matters: the list is shown in this order, cheapest first within each
// provider, so the first thing a customer sees is the one that costs least.

export const LOCAL_MODEL_OPTION = {
  value: "ollama/qwen2.5:3b",
  label: "Powerful Orbit AI — free",
};

/** Keys match REMOTE_MODELS in ai-provider.server.ts. A model missing here is
 *  reachable but deliberately not offered (retired ids kept for saved agents). */
export const REMOTE_MODEL_LABELS: Record<string, string> = {
  // DeepSeek
  "deepseek/deepseek-chat": "DeepSeek Chat — cheapest",

  // OpenAI
  "openai/gpt-5.6-luna": "GPT-5.6 Luna — light",
  "openai/gpt-5.6-terra": "GPT-5.6 Terra — balanced",
  "openai/gpt-5.6-sol": "GPT-5.6 Sol — flagship",

  // Google
  "google/gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite — fastest",
  "google/gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite",
  "google/gemini-3.5-flash": "Gemini 3.5 Flash — balanced",
  "google/gemini-3.6-flash": "Gemini 3.6 Flash — latest",
  "google/gemini-3.1-pro": "Gemini 3.1 Pro — strongest",

  // Anthropic
  "anthropic/claude-haiku-4.5": "Claude Haiku 4.5 — quick",
  "anthropic/claude-sonnet-5": "Claude Sonnet 5 — strongest",
};

export type ModelOption = { value: string; label: string };

/** Shown while the real list is loading, and if that request fails. Holds the
 *  models this deployment has been serving all along, so the dropdown is never
 *  empty and an existing agent can always be edited. */
export const FALLBACK_MODEL_OPTIONS: ModelOption[] = [
  LOCAL_MODEL_OPTION,
  { value: "google/gemini-3.6-flash", label: REMOTE_MODEL_LABELS["google/gemini-3.6-flash"] },
  { value: "google/gemini-3.5-flash", label: REMOTE_MODEL_LABELS["google/gemini-3.5-flash"] },
  {
    value: "google/gemini-3.5-flash-lite",
    label: REMOTE_MODEL_LABELS["google/gemini-3.5-flash-lite"],
  },
];
