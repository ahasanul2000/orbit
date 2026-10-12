// [ACCOUNTING · Ahasanul] One user's AI invoice for the chosen dates, as a
// printable page. The browser's print dialog saves it as a PDF, so no PDF
// library is needed and the taka sign prints correctly. Pure, so it can be
// tested without a page.

import { FEATURE_LABELS, periodLabel, toTaka, type UsageReport, type UserUsage } from "./types";

const escape = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

const int = (n: number) => new Intl.NumberFormat("en").format(n);
const usd = (n: number) => `$${n.toFixed(4)}`;
const bdt = (n: number) =>
  `৳${new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

/** "AI-20261001-20261012-A4CE5105": the dates and the user, so the same
 *  invoice always gets the same number. */
export function invoiceNumber(user: UserUsage, from: string, to: string): string {
  const who = (user.user_id ?? "unassigned").replace(/-/g, "").slice(0, 8).toUpperCase();
  return `AI-${from.replace(/-/g, "")}-${to.replace(/-/g, "")}-${who}`;
}

export function invoiceFileName(user: UserUsage, from: string, to: string): string {
  return `orbit-invoice-${invoiceNumber(user, from, to)}`;
}

export function invoiceHtml(user: UserUsage, report: UsageReport, issuedAt: Date): string {
  const rate = report.usd_to_bdt;
  const number = invoiceNumber(user, report.from, report.to);
  const name = user.name ?? user.email ?? (user.user_id ? user.user_id : "Not assigned");
  const issued = issuedAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const modelRows = user.models
    .map(
      (m) => `<tr>
        <td class="mono">${escape(m.model)}</td>
        <td class="num">${int(m.calls)}</td>
        <td class="num">${int(m.input_tokens)}</td>
        <td class="num">${int(m.output_tokens)}</td>
        <td class="num">${usd(m.cost_usd)}</td>
        <td class="num">${bdt(toTaka(m.cost_usd, rate))}</td>
      </tr>`,
    )
    .join("");

  const featureRows = user.features
    .map(
      (f) => `<tr>
        <td>${escape(FEATURE_LABELS[f.feature] ?? f.feature)}</td>
        <td class="num">${int(f.calls)}</td>
        <td class="num">${bdt(toTaka(f.cost_usd, rate))}</td>
      </tr>`,
    )
    .join("");

  const unpriced =
    user.unpriced_calls > 0
      ? `<p class="note">${int(user.unpriced_calls)} replies had no known price and are counted at ৳0.</p>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escape(invoiceFileName(user, report.from, report.to))}</title>
<style>
  * { box-sizing: border-box; }
  body { font: 13px/1.5 -apple-system, "Segoe UI", Roboto, "Noto Sans Bengali", sans-serif; color: #111; margin: 0; padding: 40px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 16px; }
  h1 { font-size: 26px; margin: 0; letter-spacing: 0.5px; }
  .brand { font-size: 16px; font-weight: 700; }
  .muted { color: #555; }
  .meta { margin: 24px 0; display: flex; gap: 48px; }
  .meta h3 { font-size: 11px; text-transform: uppercase; color: #555; margin: 0 0 4px; letter-spacing: 0.6px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; color: #555; border-bottom: 1px solid #ccc; padding: 8px 6px; }
  td { border-bottom: 1px solid #eee; padding: 8px 6px; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th.num { text-align: right; }
  .mono { font-family: ui-monospace, Menlo, monospace; font-size: 12px; }
  h2 { font-size: 14px; margin: 28px 0 0; }
  .total { margin-top: 20px; margin-left: auto; width: 320px; }
  .total td { border: none; padding: 4px 6px; }
  .total .grand td { border-top: 2px solid #111; font-size: 16px; font-weight: 700; padding-top: 8px; }
  .note { color: #555; font-size: 12px; margin-top: 24px; }
  @media print { body { padding: 0; } @page { margin: 18mm; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">Orbit Chatbot</div>
      <div class="muted">AI usage invoice</div>
    </div>
    <div style="text-align:right">
      <h1>INVOICE</h1>
      <div class="muted">${escape(number)}</div>
    </div>
  </div>

  <div class="meta">
    <div>
      <h3>Bill to</h3>
      <div><strong>${escape(name)}</strong></div>
      ${user.email && user.name ? `<div class="muted">${escape(user.email)}</div>` : ""}
    </div>
    <div>
      <h3>Period</h3>
      <div>${escape(periodLabel(report.from, report.to))}</div>
    </div>
    <div>
      <h3>Issued</h3>
      <div>${escape(issued)}</div>
    </div>
  </div>

  <h2>By model</h2>
  <table>
    <thead><tr>
      <th>Model</th><th class="num">Replies</th><th class="num">Input tokens</th>
      <th class="num">Output tokens</th><th class="num">Cost (USD)</th><th class="num">Cost (BDT)</th>
    </tr></thead>
    <tbody>${modelRows}</tbody>
  </table>

  <h2>By feature</h2>
  <table>
    <thead><tr><th>Feature</th><th class="num">Replies</th><th class="num">Cost (BDT)</th></tr></thead>
    <tbody>${featureRows}</tbody>
  </table>

  <table class="total">
    <tr><td>Replies</td><td class="num">${int(user.calls)}</td></tr>
    <tr><td>Tokens (input / output)</td><td class="num">${int(user.input_tokens)} / ${int(user.output_tokens)}</td></tr>
    <tr><td>Total (USD)</td><td class="num">${usd(user.cost_usd)}</td></tr>
    <tr class="grand"><td>Total (BDT)</td><td class="num">${bdt(toTaka(user.cost_usd, rate))}</td></tr>
  </table>

  <p class="note">Charged at actual AI cost. Converted at ৳${escape(String(rate))} per US dollar.
  Days are counted in Bangladesh time.</p>
  ${unpriced}
</body>
</html>`;
}
