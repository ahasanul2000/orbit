// [SALES · Ahasanul] The Sales page's Overview: the sales numbers for the
// filter (days, one Page, where the orders came from), a chart by day, the
// Pages (click one to see only it), the best selling products and who made
// the orders, and an Excel download with every sold product.
import { useMemo, type ReactNode } from "react";
import { Download, Loader2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buildXlsx } from "@/features/accounting/xlsx";
import { downloadXlsx } from "@/features/accounting/browser-files";
import { formatMoney } from "@/features/orders/types";

import { useSalesReport, useSoldProducts } from "../hooks";
import {
  averageOrder,
  cancelRate,
  fillDays,
  reportRows,
  returnRate,
  type SalesGroup,
} from "../types";
import { ALL_PAGES, useFilterLabel, type SalesFilterState } from "../filter-state";

const money = (n: number) => `৳${formatMoney(n)}`;
const percent = (n: number) => `${n.toFixed(n > 0 && n < 10 ? 1 : 0)}%`;

export function OverviewPanel({
  state,
  onAllProducts,
}: {
  state: SalesFilterState;
  /** Opens the Products tab. */
  onAllProducts: () => void;
}) {
  const { filter } = state;
  const report = useSalesReport(filter);
  // Every sold product, for the Excel file (the same list as the Products tab).
  const products = useSoldProducts(filter, { sort: "sales" });
  const label = useFilterLabel(state);
  const days = useMemo(
    () => (report.data ? fillDays(filter.from, filter.to, report.data.days) : []),
    [report.data, filter.from, filter.to],
  );

  const download = () => {
    if (!report.data) return;
    const { rows, bold } = reportRows({ ...report.data, days }, filter, products.data, label);
    try {
      downloadXlsx(
        buildXlsx(rows, { sheetName: "Sales", widths: [40, 14, 14, 12, 14], boldRows: bold }),
        `sales-${filter.from}-to-${filter.to}.xlsx`,
      );
    } catch {
      toast.error("Couldn't make the Excel file.");
    }
  };

  const t = report.data?.totals;
  const badRange = filter.from > filter.to;

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-muted-foreground">{label}</p>
        <Button
          variant="outline"
          className="shrink-0 gap-1.5"
          disabled={!t || products.isPending}
          onClick={download}
        >
          <Download className="h-4 w-4" /> Excel
        </Button>
      </div>
      {badRange ? (
        <p className="text-sm text-destructive">The start date is after the end date.</p>
      ) : report.isPending ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : report.isError ? (
        <p className="text-sm text-destructive">
          {report.error instanceof Error ? report.error.message : "Couldn't load the numbers."}
        </p>
      ) : t ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <Stat label="Sales" value={money(t.sales)} hint={`${t.sold} sold orders`} />
            <Stat
              label="Orders"
              value={String(t.orders)}
              hint={t.pending ? `${t.pending} pending` : "All statuses"}
            />
            <Stat label="Average order" value={money(averageOrder(t))} hint="Of sold orders" />
            <Stat
              label="Delivered"
              value={money(t.deliveredAmount)}
              hint={`${t.delivered} orders`}
            />
            <Stat
              label="Cancelled"
              value={percent(cancelRate(t))}
              hint={`${t.cancelled} of ${t.orders} orders`}
            />
            <Stat
              label="Returned"
              value={percent(returnRate(t))}
              hint={`${t.returned} came back, ${t.delivered} delivered`}
            />
          </div>

          <Card className="p-4">
            <p className="mb-3 text-sm font-semibold">Sales by day</p>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={days}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                  <XAxis
                    dataKey="day"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(d: string) => d.slice(8, 10) + "/" + d.slice(5, 7)}
                    minTickGap={12}
                  />
                  <YAxis
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={70}
                    tickFormatter={(v: number) => money(v)}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                    formatter={(v: number, _n, item) => [
                      `${money(v)} · ${item.payload.orders} orders`,
                      "Sales",
                    ]}
                    labelFormatter={(d: string) =>
                      new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })
                    }
                    contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="sales" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-3">
            <GroupList
              title="By page"
              rows={report.data.pages}
              // Click a Page to see only its shop's numbers.
              onPick={
                state.page === ALL_PAGES
                  ? (id) => {
                      if (id) state.setPage(id);
                    }
                  : undefined
              }
            />
            <GroupList
              title="Best-selling products"
              rows={report.data.products.map((p) => ({
                id: p.name,
                name: p.name,
                orders: p.qty,
                sales: p.sales,
              }))}
              unit={["pc", "pcs"]}
              footer={
                report.data.products.length > 0 && (
                  <Button
                    variant="link"
                    className="h-auto justify-start p-0"
                    onClick={onAllProducts}
                  >
                    See every product →
                  </Button>
                )
              }
            />
            <GroupList title="Orders made by" rows={report.data.people} />
          </div>
          <p className="text-xs text-muted-foreground">
            Sales count Confirmed, Paid, Shipped and Delivered orders, delivery charge included.
            Pending, Cancelled and Returned orders aren't counted.
          </p>
        </>
      ) : null}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card className="grid gap-0.5 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
}

function GroupList({
  title,
  rows,
  unit = ["order", "orders"],
  onPick,
  footer,
}: {
  title: string;
  rows: SalesGroup[];
  /** What `orders` counts: one, many. */
  unit?: [string, string];
  /** Makes each row a button. */
  onPick?: (id: string | null) => void;
  footer?: ReactNode;
}) {
  const top = rows[0]?.sales || 0;
  return (
    <Card className="grid content-start gap-3 p-4">
      <p className="text-sm font-semibold">{title}</p>
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">No sales in these days.</p>
      ) : (
        <ul className="grid gap-2.5 text-sm">
          {rows.map((r) => (
            <li
              key={r.id ?? r.name}
              className={
                onPick && r.id
                  ? "-mx-2 grid cursor-pointer gap-1 rounded-md px-2 py-1 hover:bg-muted/60"
                  : "grid gap-1"
              }
              onClick={onPick && r.id ? () => onPick(r.id) : undefined}
              onKeyDown={onPick && r.id ? (e) => e.key === "Enter" && onPick(r.id) : undefined}
              tabIndex={onPick && r.id ? 0 : undefined}
              role={onPick && r.id ? "button" : undefined}
            >
              <div className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className="shrink-0 tabular-nums">{money(r.sales)}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${top ? Math.max(2, (r.sales / top) * 100) : 0}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                  {formatMoney(r.orders)} {r.orders === 1 ? unit[0] : unit[1]}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {footer}
    </Card>
  );
}
