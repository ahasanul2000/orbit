// [ACCOUNTING · Ahasanul] What is left on the OpenRouter account that pays for
// Orbit's AI. Below LOW_BALANCE_USD the Accounting pages turn red, so it is
// topped up before it runs out and replies stop.

/** Boss's rule: warn under $2. */
export const LOW_BALANCE_USD = 2;

/** Where a platform admin adds credit. */
export const ADD_CREDIT_URL = "https://openrouter.ai/settings/credits";

export type AiBalance = {
  usd: number;
  bdt: number;
  low: boolean;
  /** Platform admins get the Add credit button; everyone else is told to ask one. */
  canAddCredit: boolean;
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
