// [SHOP · Ahasanul] The Shop page's Shops tab: one short row per Facebook
// Page's public shop: on or off, its phone number, its customers, orders (and pending) and sales
// in the last 30 days, products and stock, last order, and the link (copy or
// open). The chart button opens Overview for that Page. The owner sees every
// Page and switches shops on or off; a helper with Orders sees only the Pages
// assigned to them and copies the link.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  Phone,
  Plug,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useOrbit, useWorkspaceId } from "@/lib/orbit-context";
import { normalizeBdPhone } from "@/features/checkout/types";
import { useOrderChannels } from "@/features/orders/hooks";
import { formatMoney } from "@/features/orders/types";
import { pageColor } from "@/features/sales/colors";
import { DataTable } from "@/features/sales/components/data-table";
import { useShopStats } from "@/features/sales/hooks";
import type { ShopStats } from "@/features/sales/types";

import { listShopPagesFn, setShopFn, setShopPhoneFn } from "../shop.functions";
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

/** A shop's row: the Page, its shop, and its last 30 days (none without orders). */
type Row = ShopPage & { stats: ShopStats | undefined };

/** What needs fixing before customers can order, if anything. */
function problem(p: ShopPage): string | null {
  if (!p.enabled) return null;
  if (!p.connected) return "Page disconnected: the shop is closed until it's connected again.";
  if (p.products === 0) return "No active products for this Page yet. Add them in Inventory.";
  if (p.inStock === 0)
    return "No product has stock, so nothing can be ordered. Set it in Inventory.";
  return null;
}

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
  const rows: Row[] = (pages.data ?? []).map((p) => ({
    ...p,
    stats: stats.data?.find((s) => s.integrationId === p.integrationId),
  }));
  const toggle = useMutation({
    mutationFn: (v: { integrationId: string; on: boolean }) =>
      set({ data: { workspaceId: workspaceId!, ...v } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save"),
  });

  return (
    <div className="grid gap-4">
      <Card className="grid gap-1 p-3 text-xs">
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
        <Card className="overflow-hidden">
          <DataTable
            rows={rows}
            rowKey={(r) => r.integrationId}
            columns={[
              {
                key: "number",
                header: "#",
                className: "w-10 text-sm font-medium text-muted-foreground tabular-nums",
                cell: (_r, i) => i + 1,
              },
              {
                key: "shop",
                header: "Shop",
                sort: (r) => r.name.toLowerCase(),
                className: "min-w-[12rem]",
                cell: (r) => {
                  const live = r.enabled && r.connected;
                  const issue = problem(r);
                  return (
                    <div className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: pageColor(r.integrationId, pageIds) }}
                      />
                      <div className="min-w-0">
                        <p className="max-w-[16rem] truncate font-medium" title={r.name}>
                          {r.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {live ? (
                            <span className="text-emerald-600 dark:text-emerald-400">Open</span>
                          ) : r.enabled ? (
                            "Page disconnected"
                          ) : (
                            "Off"
                          )}
                        </p>
                        <ShopPhone
                          page={r}
                          canEdit={isOwner}
                          onSaved={() => void qc.invalidateQueries({ queryKey: key })}
                        />
                        {issue && (
                          <p className="max-w-[16rem] text-xs text-amber-700 dark:text-amber-400">
                            {issue}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                },
              },
              {
                key: "on",
                header: "On",
                cell: (r) => (
                  <Switch
                    checked={r.enabled}
                    disabled={!isOwner || toggle.isPending}
                    onCheckedChange={(on) => toggle.mutate({ integrationId: r.integrationId, on })}
                    aria-label={`Shop for ${r.name}`}
                  />
                ),
              },
              {
                key: "customers",
                header: "Customers",
                align: "right",
                sort: (r) => r.stats?.customers ?? 0,
                firstDir: "desc",
                cell: (r) => (stats.isPending ? "…" : (r.stats?.customers ?? 0)),
              },
              {
                key: "orders",
                header: "Orders",
                align: "right",
                sort: (r) => r.stats?.orders ?? 0,
                firstDir: "desc",
                cell: (r) =>
                  stats.isPending ? (
                    "…"
                  ) : (
                    <>
                      {r.stats?.orders ?? 0}
                      {!!r.stats?.pending && (
                        <span className="ml-1 text-xs text-orange-600">
                          ({r.stats.pending} pending)
                        </span>
                      )}
                    </>
                  ),
              },
              {
                key: "sales",
                header: "Sales",
                align: "right",
                sort: (r) => r.stats?.sales ?? 0,
                firstDir: "desc",
                className: "whitespace-nowrap",
                cell: (r) => (stats.isPending ? "…" : `৳${formatMoney(r.stats?.sales ?? 0)}`),
              },
              {
                key: "products",
                header: "Products",
                align: "right",
                sort: (r) => r.products,
                firstDir: "desc",
                className: "whitespace-nowrap text-sm",
                cell: (r) => (
                  <>
                    {r.products}
                    <span className="text-xs text-muted-foreground"> · {r.inStock} in stock</span>
                  </>
                ),
              },
              {
                key: "last",
                header: "Last order",
                sort: (r) => r.stats?.last_order_at,
                firstDir: "desc",
                className: "whitespace-nowrap text-sm text-muted-foreground",
                cell: (r) =>
                  r.stats?.last_order_at
                    ? new Date(r.stats.last_order_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })
                    : "—",
              },
              {
                key: "link",
                header: "",
                cell: (r) => (
                  <RowActions page={r} onSeeNumbers={() => onSeeNumbers(r.integrationId)} />
                ),
              },
            ]}
          />
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        Customers, orders and sales are of the last 30 days. Sales count Confirmed, Paid, Shipped
        and Delivered orders.
      </p>
      {!isOwner && (
        <p className="text-sm text-muted-foreground">
          Only the workspace owner can switch a shop on or off.
        </p>
      )}
    </div>
  );
}

/** The shop's phone number under its name; the owner adds or changes it here. */
function ShopPhone({
  page,
  canEdit,
  onSaved,
}: {
  page: ShopPage;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const workspaceId = useWorkspaceId();
  const save = useServerFn(setShopPhoneFn);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const mutation = useMutation({
    mutationFn: (phone: string) =>
      save({ data: { workspaceId: workspaceId!, integrationId: page.integrationId, phone } }),
    onSuccess: () => {
      setEditing(false);
      onSaved();
      toast.success("Phone number saved");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save"),
  });

  if (editing) {
    return (
      <form
        className="mt-1 flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim() && !normalizeBdPhone(value)) {
            toast.error("Enter a valid mobile number (01XXXXXXXXX).");
            return;
          }
          mutation.mutate(value);
        }}
      >
        <Input
          autoFocus
          value={value}
          maxLength={40}
          inputMode="tel"
          placeholder="01XXXXXXXXX"
          className="h-8 w-36 text-sm"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
        />
        <Button
          type="submit"
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
          disabled={mutation.isPending}
          aria-label="Save phone number"
        >
          {mutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-rose-600 hover:bg-rose-500/10 hover:text-rose-700"
          aria-label="Cancel"
          onClick={() => setEditing(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </form>
    );
  }

  if (!canEdit) {
    return page.phone ? (
      <p className="flex items-center gap-1 text-xs">
        <Phone className="h-3 w-3 text-sky-600" /> {page.phone}
      </p>
    ) : null;
  }
  // The shop is made the first time it's switched on; until then there's nowhere to save it.
  if (!page.slug) {
    return <p className="text-xs text-muted-foreground">Switch the shop on to add a phone.</p>;
  }
  return (
    <button
      type="button"
      className="group/phone mt-0.5 flex items-center gap-1 text-xs hover:text-sky-700"
      title={page.phone ? "Change the phone number" : "Add a phone number"}
      aria-label={page.phone ? `Change the phone number ${page.phone}` : "Add phone number"}
      onClick={() => {
        setValue(page.phone ?? "");
        setEditing(true);
      }}
    >
      <Phone className="h-3 w-3 text-sky-600" />
      {page.phone ? (
        <>
          {page.phone}
          <Pencil className="h-3 w-3 text-muted-foreground opacity-60 group-hover/phone:opacity-100" />
        </>
      ) : (
        <span className="text-sky-600">Add phone number</span>
      )}
    </button>
  );
}

/** Copy or open the shop's link (while it's open), and see its numbers. */
function RowActions({ page, onSeeNumbers }: { page: ShopPage; onSeeNumbers: () => void }) {
  const url = page.slug && page.enabled && page.connected ? shopUrl(page.slug) : null;
  return (
    <div className="flex justify-end gap-1">
      {url && (
        <>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-sky-600 hover:bg-sky-500/10 hover:text-sky-700"
            aria-label="Copy shop link"
            title={url}
            onClick={() =>
              navigator.clipboard
                .writeText(url)
                .then(() => toast.success("Shop link copied"))
                .catch(() => toast.error("Couldn't copy"))
            }
          >
            <Copy className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
            asChild
          >
            <a href={url} target="_blank" rel="noreferrer" aria-label="Open shop" title="Open shop">
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        </>
      )}
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 text-violet-600 hover:bg-violet-500/10 hover:text-violet-700"
        aria-label="See this shop's numbers"
        title="See numbers"
        onClick={onSeeNumbers}
      >
        <BarChart3 className="h-4 w-4" />
      </Button>
    </div>
  );
}
