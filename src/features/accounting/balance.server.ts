// [ACCOUNTING · Ahasanul] Reads the OpenRouter balance, at most once every 15
// minutes however many people have Accounting open.

import { openRouterGateway } from "@/lib/ai-provider.server";

import { balanceUsd } from "./balance";

const CHECK_EVERY_MS = 15 * 60 * 1000;

let cache: { at: number; usd: number } | null = null;

/** Dollars left, or null when OpenRouter is off or can't be reached and
 *  nothing has been read yet. A failed check keeps the last known balance. */
export async function openRouterBalance(): Promise<number | null> {
  if (cache && Date.now() - cache.at < CHECK_EVERY_MS) return cache.usd;
  const gateway = await openRouterGateway();
  if (!gateway) return null;
  try {
    const res = await fetch(`${gateway.baseUrl.replace(/\/+$/, "")}/credits`, {
      headers: { Authorization: `Bearer ${gateway.apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    const usd = res.ok ? balanceUsd(await res.json()) : null;
    if (usd === null) throw new Error(`OpenRouter credits: ${res.status}`);
    cache = { at: Date.now(), usd };
  } catch (error) {
    console.warn("[accounting] could not read the OpenRouter balance", error);
  }
  return cache?.usd ?? null;
}
