// [ACCOUNTING · Ahasanul] Shapes shared by the code that records AI usage and
// the admin report. Safe for the browser.

export const USAGE_FEATURES = [
  "agent_reply",
  "comment_reply",
  "agent_test",
  "ai_post_text",
  "ai_post_image",
  "other",
] as const;
export type UsageFeature = (typeof USAGE_FEATURES)[number];

export const FEATURE_LABELS: Record<UsageFeature, string> = {
  agent_reply: "Inbox auto-reply",
  comment_reply: "Comment auto-reply",
  agent_test: "Agent playground",
  ai_post_text: "AI Posts · text",
  ai_post_image: "AI Posts · image",
  other: "Other",
};

/** Who an AI call is for. Passed by whoever asks for a reply; every field is
 *  optional so a caller that knows nothing still gets recorded. */
export type AiUsageContext = {
  workspaceId?: string | null;
  /** The person who ran it, when one did. */
  userId?: string | null;
  /** The Page or channel an automatic reply went out on. */
  integrationId?: string | null;
  feature?: UsageFeature;
};

/** One user's usage over the chosen dates, broken down by model. */
export type UserUsage = {
  /** Null for usage nobody can be billed for yet. */
  user_id: string | null;
  name: string | null;
  email: string | null;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  /** Calls whose price couldn't be worked out, so the total is a floor. */
  unpriced_calls: number;
  models: Array<{
    model: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
  }>;
  features: Array<{ feature: UsageFeature; calls: number; cost_usd: number }>;
};

/** A connection whose automatic replies have no one to bill yet. */
export type UnownedConnection = {
  integration_id: string;
  workspace_id: string | null;
  workspace_name: string | null;
  provider: string;
  name: string | null;
  calls: number;
  cost_usd: number;
  /** Members of the connection's workspace, to pick the owner from. */
  members: Array<{ user_id: string; name: string | null; email: string | null }>;
};

export type UsageReport = {
  /** First and last day included, "2026-10-01" (Bangladesh time). */
  from: string;
  to: string;
  users: UserUsage[];
  unowned: UnownedConnection[];
  /** Taka per US dollar, set by a platform admin. */
  usd_to_bdt: number;
  total: { calls: number; cost_usd: number };
};

/** Days are counted in Bangladesh time (UTC+6, no daylight saving), so a
 *  reply at 2 a.m. on the 1st belongs to the 1st. */
export const REPORT_UTC_OFFSET = "+06:00";
const OFFSET_MS = 6 * 60 * 60 * 1000;

/** "2026-10-12" for a moment, in Bangladesh time. */
export function dayOf(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

function shiftDay(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const RANGE_PRESETS = ["this_month", "last_month", "last_7", "last_30"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];
export const PRESET_LABELS: Record<RangePreset, string> = {
  this_month: "This month",
  last_month: "Last month",
  last_7: "Last 7 days",
  last_30: "Last 30 days",
};

/** The dates a preset covers, as of `now`. Both ends included. */
export function presetRange(preset: RangePreset, now: Date): { from: string; to: string } {
  const today = dayOf(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case "last_month": {
      const lastEnd = shiftDay(monthStart, -1);
      return { from: `${lastEnd.slice(0, 7)}-01`, to: lastEnd };
    }
    case "last_7":
      return { from: shiftDay(today, -6), to: today };
    case "last_30":
      return { from: shiftDay(today, -29), to: today };
    case "this_month":
    default:
      return { from: monthStart, to: today };
  }
}

/** "1 Oct 2026 – 12 Oct 2026", or one date when both ends match. */
export function periodLabel(from: string, to: string): string {
  const fmt = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
}

export function toTaka(usd: number, rate: number): number {
  return usd * rate;
}

/** Rows for the CSV download: one per user and model. */
export function csvRows(report: UsageReport): string[][] {
  const rows: string[][] = [
    [
      "From",
      "To",
      "User",
      "Email",
      "Model",
      "Calls",
      "Input tokens",
      "Output tokens",
      "Cost (USD)",
      "Cost (BDT)",
    ],
  ];
  for (const u of report.users) {
    for (const m of u.models) {
      rows.push([
        report.from,
        report.to,
        u.name ?? (u.user_id ? "" : "Not assigned"),
        u.email ?? "",
        m.model,
        String(m.calls),
        String(m.input_tokens),
        String(m.output_tokens),
        m.cost_usd.toFixed(6),
        toTaka(m.cost_usd, report.usd_to_bdt).toFixed(2),
      ]);
    }
  }
  return rows;
}

export function toCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(",")).join("\n");
}
