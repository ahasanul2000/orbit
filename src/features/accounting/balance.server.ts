// [ACCOUNTING · Ahasanul] Reads the OpenRouter balance, at most once every 15
// minutes however many people have Accounting open.

import { openRouterGateway } from "@/lib/ai-provider.server";

import { balanceUsd } from "./balance";

const CHECK_EVERY_MS = 15 * 60 * 1000;

let cache: { at: number; usd: number } | null = null;

/** Dollars left on an OpenRouter account; throws when it can't be read. */
async function readCredits(baseUrl: string, apiKey: string): Promise<number> {
  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/credits`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(10_000),
  });
  const usd = res.ok ? balanceUsd(await res.json()) : null;
  if (usd === null) throw new Error(`OpenRouter credits: ${res.status}`);
  return usd;
}

/** Dollars left, or null when OpenRouter is off or can't be reached and
 *  nothing has been read yet. A failed check keeps the last known balance. */
export async function openRouterBalance(): Promise<number | null> {
  if (cache && Date.now() - cache.at < CHECK_EVERY_MS) return cache.usd;
  const gateway = await openRouterGateway();
  if (!gateway) return null;
  try {
    cache = { at: Date.now(), usd: await readCredits(gateway.baseUrl, gateway.apiKey) };
  } catch (error) {
    console.warn("[accounting] could not read the OpenRouter balance", error);
  }
  return cache?.usd ?? null;
}

// [AI-BALANCE-ALERT · Ahasanul] A customer's own OpenRouter key, read the same
// way and as often: once every 15 minutes per workspace.
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const ownCache = new Map<string, { at: number; usd: number }>();

/** Dollars left on the workspace's own OpenRouter key, or null without one
 *  or when it can't be read yet. A failed check keeps the last known balance. */
export async function ownOpenRouterBalance(workspaceId: string): Promise<number | null> {
  const hit = ownCache.get(workspaceId);
  if (hit && Date.now() - hit.at < CHECK_EVERY_MS) return hit.usd;
  const { ownCredentials } = await import("@/features/byok/keys.server");
  const key = (await ownCredentials(workspaceId)).openrouter;
  if (!key) return null;
  try {
    const usd = await readCredits(key.baseUrl ?? OPENROUTER_BASE_URL, key.apiKey);
    ownCache.set(workspaceId, { at: Date.now(), usd });
  } catch (error) {
    console.warn(
      "[accounting] could not read a workspace's OpenRouter balance",
      workspaceId,
      error,
    );
  }
  return ownCache.get(workspaceId)?.usd ?? null;
}
