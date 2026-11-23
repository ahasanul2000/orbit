// [SHOP · Ahasanul] The Sales page's Shops tab: each Facebook Page's public shop
// link, on or off. The owner sees every Page and switches shops on or off; a
// helper with Orders sees only the Pages assigned to them and copies the link.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, ExternalLink, Loader2, Plug } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useOrbit, useWorkspaceId } from "@/lib/orbit-context";

import { listShopPagesFn, setShopFn } from "../shop.functions";
import type { ShopPage } from "../types";

function shopUrl(slug: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/shop/${slug}`;
}

export function ShopsPanel() {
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
        pages.data.map((p) => (
          <ShopRow
            key={p.integrationId}
            page={p}
            canEdit={isOwner}
            busy={toggle.isPending}
            onToggle={(on) => toggle.mutate({ integrationId: p.integrationId, on })}
          />
        ))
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
  canEdit,
  busy,
  onToggle,
}: {
  page: ShopPage;
  canEdit: boolean;
  busy: boolean;
  onToggle: (on: boolean) => void;
}) {
  const url = page.slug ? shopUrl(page.slug) : null;
  const live = page.enabled && page.connected;
  return (
    <Card className="grid gap-3 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{page.name}</p>
          <p className="text-muted-foreground">
            {page.products} products · {page.inStock} in stock
          </p>
        </div>
        <Switch
          checked={page.enabled}
          disabled={!canEdit || busy}
          onCheckedChange={onToggle}
          aria-label={`Shop for ${page.name}`}
        />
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
    </Card>
  );
}
