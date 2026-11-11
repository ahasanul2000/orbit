// [ACCOUNTING · Ahasanul] What is left on the OpenRouter account that pays for
// Orbit's AI. Below LOW_BALANCE_USD the admin Accounting page turns red, so it
// is topped up before it runs out and replies stop.

/** Boss's rule: warn under $2. */
export const LOW_BALANCE_USD = 2;

/** Where a platform admin adds credit. */
export const ADD_CREDIT_URL = "https://openrouter.ai/settings/credits";

/** For platform admins only, in dollars (boss: no taka). */
export type AiBalance = {
  usd: number;
  low: boolean;
};

/** The balance from OpenRouter's /credits answer: bought minus used. Null when
 *  the answer doesn't have both numbers. */
export function balanceUsd(body: unknown): number | null {
  const data = (body as { data?: { total_credits?: unknown; total_usage?: unknown } } | null)?.data;
  const credits = Number(data?.total_credits);
  const usage = Number(data?.total_usage);
  if (!Number.isFinite(credits) || !Number.isFinite(usage)) return null;
  return Math.max(0, credits - usage);
}

// [AI-BALANCE-ALERT · Ahasanul] The alert icon in the top bar on every page,
// red when money is running out: the platform's (Super Admin, and
// customers answering with Orbit AI) or a customer's own OpenRouter key.

/** Who the alert is for, which decides its words and button. */
export type BalanceAlertKind = "admin" | "orbit" | "own";

export type BalanceAlert = {
  kind: BalanceAlertKind;
  /** Shown to the Super Admin only, in dollars; customers see just the message. */
  usd: number;
  /** Under $2: the icon turns red and shows the message. Otherwise it is a plain icon. */
  low: boolean;
};

/** The boss's words for each. */
export const BALANCE_ALERT_MESSAGE: Record<BalanceAlertKind, string> = {
  admin: "API key balance is low — please recharge it",
  orbit: "AI balance low — please add personal API Key or contact admin!",
  own: "Your API key balance is low — please recharge it or contact admin",
};
