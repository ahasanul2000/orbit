// [ACCOUNTING · Ahasanul] What a model costs per token, from OpenRouter's public
// model list. Used for calls that went straight to a provider on our own key,
// which report tokens but not money. OpenRouter lists the providers' own
// prices, so tokens × these prices is what the provider bills.
//
// The list is public (no key needed), fetched at most every few hours, and a
// failure only means those calls are recorded without a price.

const MODELS_URL = "https://openrouter.ai/api/v1/models";
const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;

export type TokenPrice = { input: number; output: number };

let cache: { at: number; prices: Map<string, TokenPrice> } | null = null;
let loading: Promise<void> | null = null;

type ModelList = {
  data?: Array<{ id?: string; pricing?: { prompt?: string; completion?: string } }>;
};

async function refresh(): Promise<void> {
  try {
    const res = await fetch(MODELS_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as ModelList;
    const prices = new Map<string, TokenPrice>();
    for (const m of json.data ?? []) {
      const input = Number(m.pricing?.prompt);
      const output = Number(m.pricing?.completion);
      if (m.id && Number.isFinite(input) && Number.isFinite(output)) {
        prices.set(m.id, { input, output });
      }
    }
    cache = { at: Date.now(), prices };
  } catch (error) {
    console.error("[accounting] couldn't load model prices", String(error).slice(0, 120));
    // Keep what we had; ask again sooner than a full refresh.
    cache = { at: Date.now() - REFRESH_MS + RETRY_MS, prices: cache?.prices ?? new Map() };
  }
}

/** Dollars per token for a model named the OpenRouter way (vendor/model). */
export async function priceOf(model: string): Promise<TokenPrice | null> {
  if (!cache || Date.now() - cache.at > REFRESH_MS) {
    loading ??= refresh().finally(() => {
      loading = null;
    });
    await loading;
  }
  return cache?.prices.get(model) ?? null;
}

/** For tests. */
export function setPricesForTest(prices: Record<string, TokenPrice> | null): void {
  cache = prices ? { at: Date.now(), prices: new Map(Object.entries(prices)) } : null;
}
