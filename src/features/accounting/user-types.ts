// [ACCOUNTING · Ahasanul] Shapes for the workspace Accounting page, where each
// user sees their own AI cost (and owners and admins see their team's).
// Amounts are in taka: the server converts, so dollars never reach the page.
// Safe for the browser.

import type { UsageFeature } from "./types";

export type UsageTotals = {
  calls: number;
  input_tokens: number;
  output_tokens: number;
  cost_bdt: number;
  /** Replies whose price couldn't be worked out, counted at ৳0. */
  unpriced_calls: number;
};

/** [BYOK · Ahasanul] Where a reply's AI came from. */
export type UsageSource = "orbit" | "free" | "own_key";
export const SOURCE_LABELS: Record<UsageSource, string> = {
  orbit: "Orbit AI",
  free: "Free model",
  own_key: "Own API key",
};

export type UsageLine = {
  id: string;
  created_at: string;
  feature: UsageFeature;
  source: UsageSource;
  /** The Page or channel it answered on; null for the person's own use. */
  connection: string | null;
  provider: string | null;
  input_tokens: number;
  output_tokens: number;
  cost_bdt: number | null;
};

export type MyUsage = {
  from: string;
  to: string;
  user: { id: string; name: string | null; email: string | null };
  /** Owners and admins of the workspace also get the Team tab. */
  can_see_team: boolean;
  total: UsageTotals;
  by_feature: Array<{ feature: UsageFeature; calls: number; cost_bdt: number }>;
  /** [BYOK · Ahasanul] Orbit AI, free model and own key, apart. Own-key cost
   *  is ৳0 to us; `provider_estimate_bdt` is what their provider may charge. */
  by_source: Array<{
    source: UsageSource;
    calls: number;
    tokens: number;
    cost_bdt: number;
    provider_estimate_bdt: number;
  }>;
  /** This month's plan tokens (Orbit AI + free model) for the workspace; null
   *  when looking at another member. -1 limit means no limit. */
  plan_tokens: { used: number; limit: number; enforced: boolean } | null;
  by_connection: Array<{
    integration_id: string | null;
    name: string | null;
    provider: string | null;
    calls: number;
    cost_bdt: number;
  }>;
  /** One entry per day with usage, oldest first ("2026-10-12", Bangladesh time). */
  by_day: Array<{ day: string; calls: number; cost_bdt: number }>;
  /** One page of replies, after the filters. */
  lines: UsageLine[];
  /** How many replies match the filters, across all pages. */
  lines_total: number;
  /** Totals of every reply that matches the filters, across all pages. */
  lines_sum: { calls: number; input_tokens: number; output_tokens: number; cost_bdt: number };
  page: number;
  page_size: number;
};

export type TeamMember = {
  user_id: string;
  name: string | null;
  email: string | null;
  /** Null for someone billed here who has since left the workspace. */
  role: string | null;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  cost_bdt: number;
};

export type TeamUsage = {
  from: string;
  to: string;
  members: TeamMember[];
  total: { calls: number; cost_bdt: number };
};

/** 0 stands for "All". */
export const LINE_PAGE_SIZES = [10, 25, 50, 100, 0] as const;
/** "All" still stops here, so one request can't pull a whole year at once. */
export const MAX_ALL_LINES = 5000;
export const LINE_PAGE_SIZE = 10;

/** Taka, two decimals, the way the page and the files show it. */
export function roundTaka(n: number): number {
  return Math.round(n * 100) / 100;
}
