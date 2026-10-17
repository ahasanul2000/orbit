// [BYOK · Ahasanul] "Check models" for a workspace's key, like the platform's
// Model API keys page: a one-word reply on each model of the provider's brand
// (an OpenRouter key: every brand's models), so the page can tick the ones
// that answer. Never throws; each failure says why in words.

import {
  BRAND_CHAINS,
  REMOTE_MODELS,
  openRouterModelId,
  ownAttemptsFor,
} from "@/lib/ai-provider.server";

import type { OwnCredentials } from "./keys.server";
import type { ByokProvider } from "./types";

export type ModelCheck = { model: string; ok: boolean; error?: string };

function explain(status: number, body: string): string {
  if (status === 401 || status === 403) return "the provider rejected this key";
  if (status === 402) return "no credit on this account";
  if (status === 404) return "this model isn't available to this key";
  if (status === 429) return "over the provider's limit right now";
  const message = body.match(/"message"\s*:\s*"([^"]{1,160})/)?.[1];
  return message ?? `HTTP ${status}`;
}

/** The models a key of this provider is checked on, as our model ids. */
function modelsFor(provider: ByokProvider): string[] {
  if (provider === "openrouter") {
    return Object.values(BRAND_CHAINS).flatMap((c) => c.models);
  }
  return Object.entries(REMOTE_MODELS)
    .filter(([, m]) => m.provider === provider && !m.openrouterOnly)
    .map(([id]) => id)
    .filter((id) => Object.values(BRAND_CHAINS).some((c) => c.models.includes(id)));
}

async function checkOne(
  id: string,
  provider: ByokProvider,
  creds: OwnCredentials,
): Promise<ModelCheck> {
  const name = openRouterModelId(id) ?? id;
  const attempt = ownAttemptsFor([id], creds).find((a) =>
    provider === "openrouter" ? a.via === "openrouter" : !a.via,
  );
  if (!attempt) return { model: name, ok: false, error: "no endpoint for this model" };
  try {
    const res = await fetch(attempt.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${attempt.apiKey}` },
      body: JSON.stringify({
        model: attempt.model,
        messages: [{ role: "user", content: "Reply with the word OK." }],
        max_tokens: 5,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (res.ok) return { model: name, ok: true };
    return { model: name, ok: false, error: explain(res.status, await res.text().catch(() => "")) };
  } catch (error) {
    return {
      model: name,
      ok: false,
      error:
        (error as Error)?.name === "TimeoutError"
          ? "no answer in time"
          : "couldn't reach the provider",
    };
  }
}

export async function checkModels(
  provider: ByokProvider,
  cred: { apiKey: string; baseUrl: string | null },
): Promise<{ results: ModelCheck[]; working: string[] }> {
  const creds: OwnCredentials = { [provider]: cred };
  const results = await Promise.all(modelsFor(provider).map((id) => checkOne(id, provider, creds)));
  return { results, working: results.filter((r) => r.ok).map((r) => r.model) };
}
