// [SHOP · Ahasanul] The Shop page's Shops tab: each Facebook Page's public shop
// as a card: its link, on or off, its products and stock, and the last 30
// days (sales by day, orders, pending, customers, shop website orders, top
// products, last order). "See numbers" opens Overview for that Page. The owner
// sees every Page and switches shops on or off; a helper with Orders sees only
// the Pages assigned to them and copies the link.
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Package,
  Plug,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useOrbit, useWorkspaceId } from "@/lib/orbit-context";
import { useOrderChannels } from "@/features/orders/hooks";
import { formatMoney } from "@/features/orders/types";
import { pageColor } from "@/features/sales/colors";
import { useShopStats } from "@/features/sales/hooks";
import { fillDays, type ShopStats } from "@/features/sales/types";

import { listShopPagesFn, setShopFn } from "../shop.functions";
import type { ShopPage } from "../types";

function shopUrl(slug: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/shop/${slug}`;
}

/** The last 30 days, this computer's calendar (the same as the filter's "Last 30 days"). */
function last30(): { from: string; to: string } {
  const day = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 29);
  return { from: day(from), to: day(today) };
}

const money = (n: number) => `৳${formatMoney(n)}`;

export function ShopsPanel({
  onSeeNumbers,
}: {
  /** Opens Overview for this Page only. */
  onSeeNumbers: (integrationId: string) => void;
}) {
  const workspaceId = useWorkspaceId();
  const { isOwner } = useOrbit();
  const qc = useQueryClient();
  const key = ["shop", "pages", workspaceId];
  const list = useServerFn(listShopPagesFn);
  const set = useServerFn(setShopFn);
  const pages = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
  const range = useMemo(last30, []);
  const stats = useShopStats(range);
  // The same Page list as Overview's, so each Page keeps its colour.
  const { data: channels } = useOrderChannels();
  const pageIds = (channels ?? []).map((c) => c.id);
  const toggle = useMutation({
    mutationFn: (v: { integrationId: string; on: boolean }) =>
      set({ data: { workspaceId: workspaceId!, ...v } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save"),
  });

  return (
    <div className="grid gap-4">
      <Card className="grid gap-1 p-4 text-sm">
        <p className="text-muted-foreground">
          A public shop for each Facebook Page: customers add Inventory products to a cart and order
          with Cash on Delivery. Each Page's shop shows the products assigned to that Page and the
          common ones.
        </p>
        <p className="text-muted-foreground">
          A shop order lands on the Orders page as Pending: call the customer, then Confirm it. A
          confirmed order takes its products out of Inventory's stock; cancelling or a return puts
          them back. A product with no stock shows "Out of stock" and can't be ordered from the
          shop.
        </p>
      </Card>

      {pages.isPending ? (
        <div className="grid place-items-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : !pages.data?.length ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted-foreground">
          {isOwner ? (
            <>
              <span>Connect a Facebook Page first; each Page gets its own shop.</span>
              <Button size="sm" className="gap-1.5" asChild>
                <Link to="/settings" search={{ tab: "integrations" }}>
                  <Plug className="h-4 w-4" /> Connect a Page
                </Link>
              </Button>
            </>
          ) : (
            "No Facebook Page is assigned to you yet. Ask the workspace owner."
          )}
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {pages.data.map((p) => (
            <ShopRow
              key={p.integrationId}
              page={p}
              color={pageColor(p.integrationId, pageIds)}
              stats={stats.data?.find((s) => s.integrationId === p.integrationId)}
              statsLoading={stats.isPending}
              range={range}
              canEdit={isOwner}
              busy={toggle.isPending}
              onToggle={(on) => toggle.mutate({ integrationId: p.integrationId, on })}
              onSeeNumbers={() => onSeeNumbers(p.integrationId)}
            />
          ))}
        </div>
      )}
      {!isOwner && (
        <p className="text-sm text-muted-foreground">
          Only the workspace owner can switch a shop on or off.
        </p>
      )}
    </div>
  );
}

function ShopRow({
  page,
  color,
  stats,
  statsLoading,
  range,
  canEdit,
  busy,
  onToggle,
  onSeeNumbers,
}: {
  page: ShopPage;
  /** The Page's colour, the same as on the Overview charts. */
  color: string;
  /** The last 30 days; undefined when the Page had no order then. */
  stats: ShopStats | undefined;
  statsLoading: boolean;
  range: { from: string; to: string };
  canEdit: boolean;
  busy: boolean;
  onToggle: (on: boolean) => void;
  onSeeNumbers: () => void;
}) {
  const url = page.slug ? shopUrl(page.slug) : null;
  const live = page.enabled && page.connected;
  const days = useMemo(
    () => (stats ? fillDays(range.from, range.to, stats.days) : []),
    [stats, range.from, range.to],
  );
  const gradient = `sales-${page.integrationId}`;
  return (
    <Card className="grid content-start gap-3 overflow-hidden p-0 text-sm transition-shadow hover:shadow-md">
      <div
        className="flex items-center justify-between gap-3 px-4 py-3"
        style={{ background: `linear-gradient(90deg, ${color}26, transparent)` }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-base font-semibold text-white shadow-sm"
            style={{ background: color }}
          >
            {page.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{page.name}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={`h-2 w-2 rounded-full ${live ? "bg-emerald-500" : "bg-muted-foreground/40"}`}
              />
              {live ? "Shop is open" : page.enabled ? "Page disconnected" : "Shop is off"}
              <span>·</span>
              <Package className="h-3 w-3" /> {page.products} products, {page.inStock} in stock
            </p>
          </div>
        </div>
        <Switch
          checked={page.enabled}
          disabled={!canEdit || busy}
          onCheckedChange={onToggle}
          aria-label={`Shop for ${page.name}`}
        />
      </div>

      <div className="grid gap-3 px-4 pb-4">
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Last 30 days</p>
          {statsLoading ? (
            <div className="grid h-16 place-items-center text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini icon={Wallet} label="Sales" value={money(stats?.sales ?? 0)} color={color} />
                <Mini
                  icon={ShoppingCart}
                  label="Orders"
                  value={String(stats?.orders ?? 0)}
                  hint={stats?.pending ? `${stats.pending} pending` : undefined}
                  color={color}
                />
                <Mini
                  icon={Users}
                  label="Customers"
                  value={String(stats?.customers ?? 0)}
                  color={color}
                />
                <Mini
                  icon={Globe}
                  label="From the shop"
                  value={String(stats?.shopOrders ?? 0)}
                  hint="website orders"
                  color={color}
                />
              </div>
              {!!stats?.sales && (
                <div className="mt-2 h-14">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={days} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <Area
                        type="monotone"
                        dataKey="sales"
                        stroke={color}
                        strokeWidth={2}
                        fill={`url(#${gradient})`}
                        isAnimationActive
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
              {!!stats?.top.length && (
                <div className="mt-2 grid gap-1">
                  <p className="text-xs text-muted-foreground">Top products</p>
                  {stats.top.map((t, i) => (
                    <div key={t.name} className="flex items-center gap-2 text-xs">
                      <span className="w-4 shrink-0 text-muted-foreground">{i + 1}.</span>
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatMoney(t.qty)} pcs · {money(t.sales)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  {stats?.last_order_at
                    ? `Last order ${new Date(stats.last_order_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}`
                    : "No order in these days"}
                </span>
                <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={onSeeNumbers}>
                  <BarChart3 className="h-4 w-4" /> See numbers
                </Button>
              </div>
            </>
          )}
        </div>

        {page.enabled && !page.connected && (
          <p className="text-amber-700 dark:text-amber-400">
            This Page is disconnected, so its shop is closed until it's connected again.
          </p>
        )}
        {live && page.products > 0 && page.inStock === 0 && (
          <p className="text-amber-700 dark:text-amber-400">
            None of these products has stock, so nothing can be ordered yet. Set the stock in
            Inventory.
          </p>
        )}
        {live && page.products === 0 && (
          <p className="text-amber-700 dark:text-amber-400">
            No active products for this Page yet. Add them in Inventory.
          </p>
        )}
        {live && url && (
          <div className="flex gap-2">
            <Input readOnly value={url} className="h-9" onFocus={(e) => e.currentTarget.select()} />
            <Button
              size="icon"
              variant="outline"
              className="h-9 w-9 shrink-0"
              aria-label="Copy link"
              onClick={() =>
                navigator.clipboard
                  .writeText(url)
                  .then(() => toast.success("Shop link copied"))
                  .catch(() => toast.error("Couldn't copy"))
              }
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" asChild>
              <a href={url} target="_blank" rel="noreferrer" aria-label="Open shop">
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function Mini({
  icon: Icon,
  label,
  value,
  hint,
  color,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  color: string;
}) {
  return (
    <div className="rounded-lg border px-2.5 py-2" style={{ background: `${color}0f` }}>
      <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <Icon className="h-3 w-3" style={{ color }} /> {label}
      </p>
      <p className="truncate font-semibold tabular-nums">{value}</p>
      {hint && <p className="truncate text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
