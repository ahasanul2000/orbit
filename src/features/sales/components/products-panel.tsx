// [SALES · Ahasanul] The Sales page's Products: every product sold in the
// filter's orders (days, one Page, where the orders came from), with how many,
// for how much, in how many orders and when last.
import { useEffect, useState } from "react";
import { Loader2, Package, Search } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/features/orders/types";

import { useSoldProducts } from "../hooks";
import { PRODUCT_SORTS, type ProductSort, type SalesFilter, type SoldProduct } from "../types";

const SORT_LABEL: Record<ProductSort, string> = {
  sales: "Most sales (৳)",
  qty: "Most pieces",
  orders: "Most orders",
  recent: "Sold most recently",
};

export function ProductsPanel({
  filter,
  label,
  onOpen,
}: {
  filter: SalesFilter;
  label: string;
  /** Shows this product's orders (the Orders tab). */
  onOpen: (p: SoldProduct) => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ProductSort>("sales");

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error } = useSoldProducts(filter, {
    search: query || undefined,
    sort,
  });
  const totals = (data ?? []).reduce((t, p) => ({ qty: t.qty + p.qty, sales: t.sales + p.sales }), {
    qty: 0,
    sales: 0,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Product name or code"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={sort} onValueChange={(v) => setSort(v as ProductSort)}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRODUCT_SORTS.map((s) => (
              <SelectItem key={s} value={s}>
                {SORT_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!!data?.length && (
          <p className="text-sm text-muted-foreground">
            {label} · {data.length} product{data.length === 1 ? "" : "s"} ·{" "}
            {formatMoney(totals.qty)} pcs · ৳{formatMoney(totals.sales)}
          </p>
        )}
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <p className="p-6 text-sm text-destructive">
            {error instanceof Error ? error.message : "Couldn't load the products."}
          </p>
        ) : !data?.length ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <Package className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">{query ? "No product found" : "No sales in these days"}</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Products show here once an order with them is confirmed.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 text-right">#</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="text-right">Pieces</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                  <TableHead>Last sold</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((p, i) => (
                  <TableRow
                    key={p.key}
                    className="cursor-pointer"
                    tabIndex={0}
                    title="See this product's orders"
                    onClick={() => onOpen(p)}
                    onKeyDown={(e) => e.key === "Enter" && onOpen(p)}
                  >
                    <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                      {i + 1}
                    </TableCell>
                    <TableCell>
                      <div className="max-w-[18rem] truncate">{p.name}</div>
                      {!p.id && (
                        <div className="text-xs text-muted-foreground">Typed in, not Inventory</div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.sku || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(p.qty)}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.orders}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      ৳{formatMoney(p.sales)}
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground tabular-nums">
                      {totals.sales ? `${((p.sales / totals.sales) * 100).toFixed(1)}%` : "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {p.last_sold_at
                        ? new Date(p.last_sold_at).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
      <p className="text-xs text-muted-foreground">
        Click a product to see its orders. Counts Confirmed, Paid, Shipped and Delivered orders.
        Sales here are the products' prices (no delivery charge), so they can be a little less than
        the Overview's.
      </p>
    </div>
  );
}
