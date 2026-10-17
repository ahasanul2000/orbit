// [ACCOUNTING · Ahasanul] Files from the workspace Accounting page: Excel
// rows for a user's lines or the team, and the inputs for the invoice. Pure,
// so it can be tested without a page.

import type { UsageReport, UserUsage } from "./types";
import { FEATURE_LABELS } from "./types";
import { roundTaka, type MyUsage, type TeamUsage } from "./user-types";

type Row = Array<string | number>;

/** "12 Oct 2026, 2:15 PM" in Bangladesh time. */
export function lineTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Summary rows by feature and by Page, then a total. The detailed lines are
 *  paged on the server, so the file carries the full summaries instead. */
export function myExcelRows(m: MyUsage): Row[] {
  const rows: Row[] = [["From", "To", "User", "Email", "Group", "Item", "Replies", "Cost (BDT)"]];
  const who = [m.from, m.to, m.user.name ?? m.user.email ?? "", m.user.email ?? ""];
  for (const f of m.by_feature) {
    rows.push([...who, "Feature", FEATURE_LABELS[f.feature] ?? f.feature, f.calls, f.cost_bdt]);
  }
  for (const c of m.by_connection) {
    rows.push([
      ...who,
      "Page / channel",
      c.name ?? "Own use (AI Posts, playground)",
      c.calls,
      c.cost_bdt,
    ]);
  }
  for (const d of m.by_day) {
    rows.push([...who, "Day", d.day, d.calls, d.cost_bdt]);
  }
  rows.push(["Total", "", "", "", "", "", m.total.calls, m.total.cost_bdt]);
  return rows;
}

export function teamExcelRows(t: TeamUsage): Row[] {
  const rows: Row[] = [
    [
      "From",
      "To",
      "User",
      "Email",
      "Role",
      "Replies",
      "Input tokens",
      "Output tokens",
      "Cost (BDT)",
    ],
  ];
  for (const m of t.members) {
    rows.push([
      t.from,
      t.to,
      m.name ?? m.email ?? m.user_id,
      m.email ?? "",
      m.role ?? "left",
      m.calls,
      m.input_tokens,
      m.output_tokens,
      m.cost_bdt,
    ]);
  }
  rows.push([
    "Total",
    "",
    "",
    "",
    "",
    t.total.calls,
    t.members.reduce((n, m) => n + m.input_tokens, 0),
    t.members.reduce((n, m) => n + m.output_tokens, 0),
    roundTaka(t.total.cost_bdt),
  ]);
  return rows;
}

/** The invoice takes the platform report's shapes, which hold dollars and a
 *  rate. This page only has taka, so it passes taka as the amount and a rate
 *  of 1: the invoice multiplies by 1 and prints the same taka. */
export function invoiceInputs(m: MyUsage): { user: UserUsage; report: UsageReport } {
  const user: UserUsage = {
    user_id: m.user.id,
    name: m.user.name,
    email: m.user.email,
    calls: m.total.calls,
    input_tokens: m.total.input_tokens,
    output_tokens: m.total.output_tokens,
    cost_usd: m.total.cost_bdt,
    unpriced_calls: m.total.unpriced_calls,
    free_tokens: m.by_source.find((x) => x.source === "free")?.tokens ?? 0,
    own_key_tokens: m.by_source.find((x) => x.source === "own_key")?.tokens ?? 0,
    models: [],
    features: m.by_feature.map((f) => ({
      feature: f.feature,
      calls: f.calls,
      cost_usd: f.cost_bdt,
    })),
  };
  const report: UsageReport = {
    from: m.from,
    to: m.to,
    users: [user],
    unowned: [],
    usd_to_bdt: 1,
    enforce_token_limits: false,
    total: { calls: m.total.calls, cost_usd: m.total.cost_bdt },
  };
  return { user, report };
}
