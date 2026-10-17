// [BYOK · Ahasanul] What a workspace may answer with: its own keys, Orbit AI,
// or nothing. Asked by aiChat() before every reply, so it is cached briefly.
//
// The rules (from the product owner):
//   * Own keys: only in Subscription mode, paid up, with at least one enabled
//     key. Their tokens never count against a plan.
//   * Orbit AI: with a plan. Orbit AI and free-model tokens count against the
//     plan's monthly "AI tokens" (-1 = no limit). Running out turns replies
//     off — but only once a platform admin turns enforcement on; until then
//     Orbit AI answers as it always has.
//   * When both are open, the workspace's switch decides.
//
// Anything unexpected (tables not migrated, a column missing, the database
// busy) means "Orbit AI", exactly the behaviour before this feature.

import { sql } from "@/lib/db.server";

import type { AiAccess, AiSource, ByokProvider } from "./types";

export const ENFORCE_SETTING_KEY = "ai_enforce_token_limits";
const TTL_MS = 30_000;

const cache = new Map<string, { at: number; access: AiAccess }>();

/** Forget a workspace's cached access, after its keys or switch change. */
export function forgetAccess(workspaceId: string): void {
  cache.delete(workspaceId);
}

/** The behaviour before this feature: Orbit AI, no limits. */
export function defaultAccess(): AiAccess {
  return {
    effective: "orbit",
    chosen: "orbit",
    billing_mode: "plan",
    subscription_valid: false,
    subscription_valid_until: null,
    plan_valid: true,
    own_available: false,
    orbit_available: true,
    can_switch: false,
    tokens_used: 0,
    tokens_limit: -1,
    enforced: false,
    own_providers: [],
    off_reason: null,
  };
}

async function optional<T>(query: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await query();
  } catch {
    return fallback;
  }
}

/** The first moment of this calendar month, UTC — the period Billing counts. */
export function monthStart(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** Pure decision from the facts, so it can be tested on its own. */
export function decideAccess(facts: {
  billingMode: "plan" | "subscription";
  subscriptionValid: boolean;
  subscriptionValidUntil: string | null;
  planActive: boolean;
  tokensUsed: number;
  tokensLimit: number;
  enforced: boolean;
  chosen: AiSource;
  ownProviders: ByokProvider[];
}): AiAccess {
  const tokensLeft = facts.tokensLimit === -1 || facts.tokensUsed < facts.tokensLimit;
  const planValid = facts.planActive && tokensLeft;
  const ownAvailable =
    facts.billingMode === "subscription" &&
    facts.subscriptionValid &&
    facts.ownProviders.length > 0;
  const orbitAvailable = !facts.enforced || planValid;

  let effective: AiAccess["effective"];
  if (ownAvailable && (facts.chosen === "own" || !orbitAvailable)) effective = "own";
  else if (orbitAvailable) effective = "orbit";
  else effective = "off";

  let offReason: string | null = null;
  if (effective === "off") {
    offReason = !facts.planActive
      ? "Your plan has ended. Renew it in Billing, or add your own API keys on the Subscription mode."
      : "Your plan's AI tokens for this month are used up. Upgrade in Billing, or add your own API keys on the Subscription mode.";
  }

  return {
    effective,
    chosen: facts.chosen,
    billing_mode: facts.billingMode,
    subscription_valid: facts.subscriptionValid,
    subscription_valid_until: facts.subscriptionValidUntil,
    plan_valid: planValid,
    own_available: ownAvailable,
    orbit_available: orbitAvailable,
    can_switch: ownAvailable && orbitAvailable,
    tokens_used: facts.tokensUsed,
    tokens_limit: facts.tokensLimit,
    enforced: facts.enforced,
    own_providers: facts.ownProviders,
    off_reason: offReason,
  };
}

async function loadAccess(workspaceId: string): Promise<AiAccess> {
  const now = new Date();
  const [ws, plan, used, enforce, setting, keys] = await Promise.all([
    // Faruk's Subscription-mode columns; missing columns mean plan mode.
    optional(
      () =>
        sql<{
          has_purchased_sub_system: boolean | null;
          active_billing_mode: string | null;
          sub_system_valid_until: Date | null;
        }>(
          `select has_purchased_sub_system, active_billing_mode, sub_system_valid_until
           from public.workspaces where id = $1`,
          [workspaceId],
        ).then((r) => r.rows[0] ?? null),
      null,
    ),
    optional(
      () =>
        sql<{
          status: string | null;
          current_period_end: Date | null;
          limit_ai_tokens: number | null;
        }>(
          `select s.status::text as status, s.current_period_end, p.limit_ai_tokens
           from public.subscriptions s left join public.plans p on p.id = s.plan_id
           where s.workspace_id = $1 limit 1`,
          [workspaceId],
        ).then((r) => r.rows[0] ?? null),
      null,
    ),
    optional(
      () =>
        sql<{ tokens: string }>(
          `select coalesce(sum(input_tokens + output_tokens), 0) as tokens
           from public.ai_usage
           where workspace_id = $1 and created_at >= $2 and cost_source <> 'own_key'`,
          [workspaceId, monthStart(now)],
        ).then((r) => Number(r.rows[0]?.tokens ?? 0)),
      0,
    ),
    optional(
      () =>
        sql<{ value: { value?: unknown } | null }>(
          `select value from public.platform_settings where key = $1 limit 1`,
          [ENFORCE_SETTING_KEY],
        ).then((r) => String(r.rows[0]?.value?.value ?? "false") === "true"),
      false,
    ),
    optional(
      () =>
        sql<{ ai_source: AiSource }>(
          `select ai_source from public.workspace_ai_settings where workspace_id = $1`,
          [workspaceId],
        ).then((r) => r.rows[0]?.ai_source ?? "orbit"),
      "orbit" as AiSource,
    ),
    optional(
      () =>
        sql<{ provider: ByokProvider }>(
          `select provider from public.workspace_ai_keys
           where workspace_id = $1 and is_enabled order by provider`,
          [workspaceId],
        ).then((r) => r.rows.map((k) => k.provider)),
      [] as ByokProvider[],
    ),
  ]);

  const validUntil = ws?.sub_system_valid_until ? new Date(ws.sub_system_valid_until) : null;
  const planActive =
    !!plan &&
    ["active", "trialing"].includes(String(plan.status)) &&
    (!plan.current_period_end || new Date(plan.current_period_end) > now);

  return decideAccess({
    billingMode: ws?.active_billing_mode === "subscription" ? "subscription" : "plan",
    subscriptionValid: Boolean(ws?.has_purchased_sub_system) && !!validUntil && validUntil >= now,
    subscriptionValidUntil: validUntil?.toISOString() ?? null,
    planActive,
    tokensUsed: used,
    tokensLimit: plan?.limit_ai_tokens ?? -1,
    enforced: enforce,
    chosen: setting,
    ownProviders: keys,
  });
}

/** Never throws; falls back to Orbit AI. */
export async function getAiAccess(
  workspaceId: string,
  opts: { fresh?: boolean } = {},
): Promise<AiAccess> {
  const hit = cache.get(workspaceId);
  if (!opts.fresh && hit && Date.now() - hit.at < TTL_MS) return hit.access;
  try {
    const access = await loadAccess(workspaceId);
    cache.set(workspaceId, { at: Date.now(), access });
    return access;
  } catch (error) {
    console.error("[byok] access check failed, using Orbit AI", String(error).slice(0, 120));
    return defaultAccess();
  }
}
