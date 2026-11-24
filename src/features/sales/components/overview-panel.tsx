// [SALES · Ahasanul] The Shop page's Overview: coloured number cards for the
// filter (days, one Page, where the orders came from), the best day, Page and
// product, sales by day, orders by status, sales by Page (click one to see
// only it), where the orders came from, the top 5 products, who made the
// orders, and an Excel download with every sold product.
import { useMemo, type ReactNode } from "react";
import {
  Ban,
  CalendarDays,
  Download,
  Loader2,
  PackageCheck,
  ReceiptText,
  RotateCcw,
  ShoppingCart,
  Store,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buildXlsx } from "@/features/accounting/xlsx";
import { downloadXlsx } from "@/features/accounting/browser-files";
import { useOrderChannels } from "@/features/orders/hooks";
import { formatMoney, ORDER_STATUSES, STATUS_LABEL } from "@/features/orders/types";

import { OTHER_COLOR, pageColor, SERIES, SOURCE_COLOR, STATUS_COLOR } from "../colors";
import { useSalesReport, useSoldProducts } from "../hooks";
import {
  averageOrder,
  bestDay,
  cancelRate,
  fillDays,
  reportRows,
  returnRate,
  SOURCE_SHORT,
} from "../types";
import { ALL_PAGES, useFilterLabel, type SalesFilterState } from "../filter-state";

const money = (n: number) => `৳${formatMoney(n)}`;
const percent = (n: number) => `${n.toFixed(n > 0 && n < 10 ? 1 : 0)}%`;
const shortDay = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

/** How many Products the Best-selling card shows. */
const TOP_PRODUCTS = 5;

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
  const { data: channels } = useOrderChannels();
  const pageIds = useMemo(() => (channels ?? []).map((c) => c.id), [channels]);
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

  const data = report.data;
  const t = data?.totals;
  const badRange = filter.from > filter.to;
  const best = bestDay(days);
  const topPage = data?.pages[0];
  const topProduct = data?.products[0];
  const canPickPage = state.page === ALL_PAGES;

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-muted-foreground">{label}</p>
        <Button
          variant="outline"
          size="sm"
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
      ) : data && t ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat
              tone="emerald"
              icon={Wallet}
              label="Sales"
              value={money(t.sales)}
              hint={`${t.sold} sold orders`}
            />
            <Stat
              tone="sky"
              icon={ShoppingCart}
              label="Orders"
              value={String(t.orders)}
              hint={t.pending ? `${t.pending} pending` : "All statuses"}
            />
            <Stat
              tone="violet"
              icon={ReceiptText}
              label="Average order"
              value={money(averageOrder(t))}
              hint="Of sold orders"
            />
            <Stat
              tone="teal"
              icon={PackageCheck}
              label="Delivered"
              value={money(t.deliveredAmount)}
              hint={`${t.delivered} orders`}
            />
            <Stat
              tone="rose"
              icon={Ban}
              label="Cancelled"
              value={percent(cancelRate(t))}
              hint={`${t.cancelled} of ${t.orders} orders`}
            />
            <Stat
              tone="amber"
              icon={RotateCcw}
              label="Returned"
              value={percent(returnRate(t))}
              hint={`${t.returned} came back, ${t.delivered} delivered`}
            />
          </div>

          {(best || topPage || topProduct) && (
            <div className="grid gap-2 sm:grid-cols-3">
              <Highlight
                tone="sky"
                icon={CalendarDays}
                label="Best day"
                value={best ? shortDay(best.day) : "—"}
                hint={best ? `${money(best.sales)} · ${best.orders} orders` : ""}
              />
              <Highlight
                tone="violet"
                icon={Store}
                label="Best page"
                value={topPage?.name || "—"}
                hint={topPage ? `${money(topPage.sales)} · ${topPage.orders} orders` : ""}
              />
              <Highlight
                tone="amber"
                icon={Trophy}
                label="Best product"
                value={topProduct?.name || "—"}
                hint={
                  topProduct
                    ? `${money(topProduct.sales)} · ${formatMoney(topProduct.qty)} pcs`
                    : ""
                }
              />
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-3">
            <Card className="flex flex-col p-4 lg:col-span-2">
              <CardTitle title="Sales by day" hint="Sold orders, delivery charge included" />
              <div className="h-52 lg:h-auto lg:min-h-52 lg:flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={days} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sales-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={SERIES[0]} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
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
                      formatter={(v: number, _n, item) => [
                        `${money(v)} · ${item.payload.orders} orders`,
                        "Sales",
                      ]}
                      labelFormatter={(d: string) => shortDay(d)}
                      contentStyle={{ borderRadius: 8, fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke={SERIES[0]}
                      strokeWidth={2}
                      fill="url(#sales-fill)"
                      activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Donut
              title="Orders by status"
              hint="Every order in these days"
              unit="orders"
              slices={ORDER_STATUSES.map((s) => ({
                key: s,
                name: STATUS_LABEL[s],
                value: data.statuses.find((x) => x.status === s)?.orders ?? 0,
                color: STATUS_COLOR[s],
              }))}
              center={String(t.orders)}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <TopProducts
              rows={data.products.slice(0, TOP_PRODUCTS)}
              more={data.products.length > 0}
              onAll={onAllProducts}
            />
            <Donut
              title="Sales by page"
              hint={canPickPage ? "Click a Page to see only it" : "Sold orders"}
              unit="money"
              slices={data.pages.map((p) => ({
                key: p.id ?? "none",
                name: p.name,
                value: p.sales,
                color: pageColor(p.id, pageIds),
                onPick: canPickPage && p.id ? () => state.setPage(p.id!) : undefined,
              }))}
              center={money(t.sales)}
            />
            <Donut
              title="Where orders came from"
              hint="Every order in these days"
              unit="orders"
              slices={data.sources.map((s) => ({
                key: s.source ?? "other",
                name: s.source ? SOURCE_SHORT[s.source] : "Other",
                value: s.orders,
                color: s.source ? SOURCE_COLOR[s.source] : OTHER_COLOR,
                extra: money(s.sales),
              }))}
              center={String(t.orders)}
            />
            <Card className="grid content-start gap-2 p-4">
              <CardTitle title="Orders made by" hint="Sold orders" />
              {!data.people.length ? (
                <Empty />
              ) : (
                <ul className="grid max-h-56 gap-2 overflow-y-auto pr-1 text-sm">
                  {data.people.map((p, i) => (
                    <li key={p.id ?? "customer"} className="flex items-center gap-2">
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
                        style={{ background: SERIES[(i + 6) % SERIES.length] }}
                      >
                        {(p.name || "?").slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {p.orders} order{p.orders === 1 ? "" : "s"}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">{money(p.sales)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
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

const TONES = {
  emerald: "from-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  sky: "from-sky-500/15 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  violet: "from-violet-500/15 text-violet-600 dark:text-violet-400 ring-violet-500/20",
  teal: "from-teal-500/15 text-teal-600 dark:text-teal-400 ring-teal-500/20",
  rose: "from-rose-500/15 text-rose-600 dark:text-rose-400 ring-rose-500/20",
  amber: "from-amber-500/15 text-amber-600 dark:text-amber-400 ring-amber-500/20",
} as const;

/** A solid coloured icon badge for each tone. */
const ICON_BADGE: Record<keyof typeof TONES, string> = {
  emerald: "from-emerald-400 to-emerald-600 shadow-emerald-500/30",
  sky: "from-sky-400 to-blue-600 shadow-sky-500/30",
  violet: "from-violet-400 to-purple-600 shadow-violet-500/30",
  teal: "from-teal-400 to-cyan-600 shadow-teal-500/30",
  rose: "from-rose-400 to-red-600 shadow-rose-500/30",
  amber: "from-amber-400 to-orange-500 shadow-amber-500/30",
};

function IconBadge({
  tone,
  icon: Icon,
  round,
}: {
  tone: keyof typeof TONES;
  icon: LucideIcon;
  round?: boolean;
}) {
  return (
    <span
      className={`grid h-8 w-8 shrink-0 place-items-center bg-gradient-to-br text-white shadow-md ${
        round ? "rounded-full" : "rounded-lg"
      } ${ICON_BADGE[tone]}`}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

function Stat({
  tone,
  icon: Icon,
  label,
  value,
  hint,
}: {
  tone: keyof typeof TONES;
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card
      className={`relative overflow-hidden bg-gradient-to-br to-transparent p-3 ring-1 ring-inset transition-all hover:-translate-y-0.5 hover:shadow-md ${TONES[tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <IconBadge tone={tone} icon={Icon} />
      </div>
      <p className="mt-1 truncate text-lg font-semibold tabular-nums text-foreground">{value}</p>
      <p className="truncate text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
}

function Highlight({
  tone,
  icon,
  label,
  value,
  hint,
}: {
  tone: keyof typeof TONES;
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg border bg-gradient-to-r to-transparent px-3 py-2 ${
        TONES[tone].split(" ")[0]
      }`}
    >
      <IconBadge tone={tone} icon={icon} round />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-semibold" title={value}>
          {value}
        </p>
        {hint && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

function CardTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-2">
      <p className="text-sm font-semibold">{title}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Empty() {
  return <p className="py-6 text-center text-sm text-muted-foreground">No sales in these days.</p>;
}

type Slice = {
  key: string;
  name: string;
  value: number;
  color: string;
  /** Shown after the value in the legend. */
  extra?: string;
  /** Makes the slice and its legend row a button. */
  onPick?: () => void;
};

/** A ring chart with its legend (name, value, share) beside it. */
function Donut({
  title,
  hint,
  slices,
  unit,
  center,
}: {
  title: string;
  hint?: string;
  slices: Slice[];
  unit: "orders" | "money";
  center: ReactNode;
}) {
  const shown = slices.filter((s) => s.value > 0);
  const sum = shown.reduce((n, s) => n + s.value, 0);
  const fmt = (v: number) => (unit === "money" ? money(v) : String(v));
  return (
    <Card className="grid content-start gap-2 p-4">
      <CardTitle title={title} hint={hint} />
      {!shown.length ? (
        <Empty />
      ) : (
        <>
          <div className="relative mx-auto h-36 w-36">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={shown}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="100%"
                  paddingAngle={shown.length > 1 ? 2 : 0}
                  stroke="var(--card)"
                  strokeWidth={2}
                  onClick={(_d, i) => shown[i]?.onPick?.()}
                >
                  {shown.map((s) => (
                    <Cell
                      key={s.key}
                      fill={s.color}
                      className={s.onPick ? "cursor-pointer outline-none" : "outline-none"}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number, name: string) => [
                    `${fmt(v)} (${percent((v / sum) * 100)})`,
                    name,
                  ]}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="max-w-[5.5rem] truncate text-sm font-semibold tabular-nums">
                {center}
              </span>
            </div>
          </div>
          <ul
            className={`grid max-h-48 gap-x-3 gap-y-1.5 overflow-y-auto pr-1 text-xs ${
              shown.length > 4 ? "grid-cols-2" : ""
            }`}
          >
            {shown.map((s) => (
              <li
                key={s.key}
                className={
                  s.onPick
                    ? "-mx-1.5 flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 hover:bg-muted/60"
                    : "flex items-center gap-2 py-0.5"
                }
                onClick={s.onPick}
                onKeyDown={s.onPick ? (e) => e.key === "Enter" && s.onPick?.() : undefined}
                tabIndex={s.onPick ? 0 : undefined}
                role={s.onPick ? "button" : undefined}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate" title={s.name}>
                    {s.name}
                  </span>
                  <span className="block truncate tabular-nums text-muted-foreground">
                    {fmt(s.value)}
                    {s.extra ? ` · ${s.extra}` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {percent((s.value / sum) * 100)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** The top products as short coloured bars, with a link to every product. */
function TopProducts({
  rows,
  more,
  onAll,
}: {
  rows: { name: string; qty: number; sales: number }[];
  more: boolean;
  onAll: () => void;
}) {
  const top = rows[0]?.sales || 0;
  return (
    <Card className="grid content-start gap-2 p-4">
      <CardTitle title="Best-selling products" hint={`Top ${TOP_PRODUCTS} by sales`} />
      {!rows.length ? (
        <Empty />
      ) : (
        <ul className="grid gap-2 text-xs">
          {rows.map((r, i) => (
            <li key={r.name} className="grid gap-1" title={`${r.name} · ${money(r.sales)}`}>
              <div className="flex items-center gap-2">
                <span
                  className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white"
                  style={{ background: SERIES[i] }}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
                <span className="shrink-0 tabular-nums">{money(r.sales)}</span>
              </div>
              <div className="ml-7 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${top ? Math.max(3, (r.sales / top) * 100) : 0}%`,
                      background: SERIES[i],
                    }}
                  />
                </div>
                <span className="w-12 shrink-0 text-right text-muted-foreground tabular-nums">
                  {formatMoney(r.qty)} pcs
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <Button variant="link" size="sm" className="h-auto justify-start p-0" onClick={onAll}>
          See every product →
        </Button>
      )}
    </Card>
  );
}
