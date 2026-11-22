// [SALES · Ahasanul] The Sales page's Overview: the sales numbers for a range
// of days (and one Page, if picked), a chart by day, the Pages, the best
// selling products and who made the orders, and an Excel download.
import { useMemo, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildXlsx } from "@/features/accounting/xlsx";
import { downloadXlsx } from "@/features/accounting/browser-files";
import { useOrderChannels } from "@/features/orders/hooks";
import { formatMoney } from "@/features/orders/types";

import { useSalesReport } from "../hooks";
import {
  averageOrder,
  cancelRate,
  fillDays,
  reportHeadingRows,
  reportRows,
  returnRate,
  type SalesGroup,
} from "../types";

const ALL = "all";

const PRESETS = {
  today: "Today",
  week: "Last 7 days",
  month30: "Last 30 days",
  thisMonth: "This month",
  custom: "Pick dates",
} as const;
type Preset = keyof typeof PRESETS;

/** A date as YYYY-MM-DD on this computer's calendar. */
function localDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function presetRange(p: Exclude<Preset, "custom">): { from: string; to: string } {
  const today = new Date();
  const to = localDay(today);
  const back = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - days);
    return localDay(d);
  };
  if (p === "today") return { from: to, to };
  if (p === "week") return { from: back(6), to };
  if (p === "month30") return { from: back(29), to };
  return { from: localDay(new Date(today.getFullYear(), today.getMonth(), 1)), to };
}

const money = (n: number) => `৳${formatMoney(n)}`;
const percent = (n: number) => `${n.toFixed(n > 0 && n < 10 ? 1 : 0)}%`;

export function OverviewPanel() {
  const [preset, setPreset] = useState<Preset>("month30");
  const [custom, setCustom] = useState(() => presetRange("month30"));
  const [page, setPage] = useState(ALL);
  const range = preset === "custom" ? custom : presetRange(preset);
  const query = useMemo(
    () => ({
      from: range.from,
      to: range.to,
      integrationId: page === ALL ? undefined : page,
    }),
    [range.from, range.to, page],
  );
  const report = useSalesReport(query);
  const { data: channels } = useOrderChannels();
  const days = useMemo(
    () => (report.data ? fillDays(range.from, range.to, report.data.days) : []),
    [report.data, range.from, range.to],
  );

  const download = () => {
    if (!report.data) return;
    const rows = reportRows({ ...report.data, days }, range);
    try {
      downloadXlsx(
        buildXlsx(rows, {
          sheetName: "Sales",
          widths: [34, 14, 14],
          boldRows: reportHeadingRows(rows),
        }),
        `sales-${range.from}-to-${range.to}.xlsx`,
      );
    } catch {
      toast.error("Couldn't make the Excel file.");
    }
  };

  const t = report.data?.totals;
  const badRange = range.from > range.to;

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={preset} onValueChange={(v) => setPreset(v as Preset)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PRESETS) as Preset[]).map((p) => (
                <SelectItem key={p} value={p}>
                  {PRESETS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {preset === "custom" && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Input
                type="date"
                aria-label="From"
                className="w-[9.5rem]"
                value={custom.from}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
              />
              –
              <Input
                type="date"
                aria-label="To"
                className="w-[9.5rem]"
                value={custom.to}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
              />
            </div>
          )}
          <Select value={page} onValueChange={setPage}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All pages</SelectItem>
              {channels?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" className="gap-1.5" disabled={!t} onClick={download}>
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
            <GroupList title="By page" rows={report.data.pages} />
            <GroupList
              title="Best-selling products"
              rows={report.data.products.map((p) => ({
                id: p.name,
                name: p.name,
                orders: p.qty,
                sales: p.sales,
              }))}
              unit={["pc", "pcs"]}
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
}: {
  title: string;
  rows: SalesGroup[];
  /** What `orders` counts: one, many. */
  unit?: [string, string];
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
            <li key={r.id ?? r.name} className="grid gap-1">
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
    </Card>
  );
}
