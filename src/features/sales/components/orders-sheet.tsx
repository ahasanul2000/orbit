// [SALES · Ahasanul] One product's or one customer's orders (picked on the Shop
// page's Products or Customers), in a side panel: every status, within the
// filter (days, one Page, where the orders came from), with the customer, Page
// and where each came from. Click an order for its full details (the Orders
// page's side panel); Excel has one row per product line.
import { useEffect, useState } from "react";
import { Download, Loader2, Search, ShoppingBag } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { buildXlsx } from "@/features/accounting/xlsx";
import { downloadXlsx } from "@/features/accounting/browser-files";
import { OrderDetailSheet } from "@/features/orders/components/order-detail-sheet";
import { StatusBadge } from "@/features/orders/components/status-badge";
import { formatMoney, ORDER_STATUSES, STATUS_LABEL } from "@/features/orders/types";

import { useSalesOrders } from "../hooks";
import {
  MAX_SALES_ORDERS,
  orderRows,
  SOURCE_LABEL,
  type OrdersFocus,
  type SalesFilter,
  type SalesOrder,
} from "../types";
import { DataTable, type Column } from "./data-table";

const ALL = "all";

function itemsSummary(o: SalesOrder): string {
  const first = o.items[0];
  if (!first) return "—";
  const more = o.items.length - 1;
  return `${first.name} × ${first.qty}${more > 0 ? ` +${more} more` : ""}`;
}

export function OrdersSheet({
  filter,
  label,
  focus,
  onClose,
}: {
  filter: SalesFilter;
  label: string;
  /** Whose orders; null keeps the panel closed. */
  focus: OrdersFocus | null;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(ALL);
  const [openId, setOpenId] = useState<string | null>(null);
  // The last one picked, so the title stays while the panel slides closed.
  const [shown, setShown] = useState(focus);
  if (focus && focus !== shown) setShown(focus);

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Start fresh for each product or customer.
  useEffect(() => {
    setSearch("");
    setQuery("");
    setStatus(ALL);
  }, [focus]);

  const { data, isLoading, isError, error } = useSalesOrders(
    filter,
    {
      status: status === ALL ? undefined : status,
      product: focus?.kind === "product" ? focus.key : undefined,
      phone: focus?.kind === "customer" ? focus.phone : undefined,
      search: query || undefined,
    },
    !!focus,
  );
  const total = (data ?? []).reduce((sum, o) => sum + o.total, 0);

  const download = () => {
    if (!data) return;
    try {
      const slug = shown?.label
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .slice(0, 40)
        .replace(/^-+|-+$/g, "");
      const name = slug ? `-${slug}` : "";
      downloadXlsx(
        buildXlsx(orderRows(data, STATUS_LABEL), {
          sheetName: "Orders",
          widths: [9, 11, 11, 24, 20, 22, 14, 30, 34, 10, 6, 11, 11, 13, 18],
        }),
        `orders-${filter.from}-to-${filter.to}${name}.xlsx`,
      );
    } catch {
      toast.error("Couldn't make the Excel file.");
    }
  };

  return (
    <>
      <Sheet open={!!focus} onOpenChange={(open) => !open && onClose()}>
        <SheetContent className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle className="truncate pr-6">
              {shown?.kind === "product" ? "Product" : "Customer"}: {shown?.label}
            </SheetTitle>
            <SheetDescription>
              {label}
              {data?.length
                ? ` · ${data.length} order${data.length === 1 ? "" : "s"} · ৳${formatMoney(total)} (every status)`
                : ""}
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Order no., name or phone"
                value={search}
                maxLength={100}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-36" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All statuses</SelectItem>
                {ORDER_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              className="ml-auto shrink-0 gap-1.5"
              disabled={!data?.length}
              onClick={download}
            >
              <Download className="h-4 w-4" /> Excel
            </Button>
          </div>

          <div className="overflow-hidden rounded-lg border">
            {isLoading ? (
              <div className="flex h-40 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : isError ? (
              <p className="p-6 text-sm text-destructive">
                {error instanceof Error ? error.message : "Couldn't load the orders."}
              </p>
            ) : !data?.length ? (
              <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                <ShoppingBag className="h-8 w-8 text-muted-foreground" />
                <p className="font-medium">No orders found</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Change the status or the search, or the days, Page or source on the Shop page.
                </p>
              </div>
            ) : (
              <DataTable
                rows={data}
                rowKey={(o) => o.id}
                onRowClick={(o) => setOpenId(o.id)}
                columns={(
                  [
                    {
                      key: "order",
                      header: "Order",
                      sort: (o) => Number(o.order_number) || o.order_number,
                      firstDir: "desc",
                      className: "font-medium",
                      cell: (o) => `#${o.order_number}`,
                    },
                    {
                      key: "date",
                      header: "Date",
                      sort: (o) => o.created_at,
                      firstDir: "desc",
                      className: "whitespace-nowrap text-sm text-muted-foreground",
                      cell: (o) =>
                        new Date(o.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        }),
                    },
                    {
                      key: "customer",
                      header: "Customer",
                      sort: (o) => o.customer_name?.toLowerCase(),
                      cell: (o) => (
                        <>
                          <div className="max-w-[12rem] truncate">{o.customer_name || "—"}</div>
                          {o.phone && (
                            <div className="text-xs text-muted-foreground">{o.phone}</div>
                          )}
                        </>
                      ),
                    },
                    {
                      key: "items",
                      header: "Items",
                      className: "max-w-[14rem] truncate text-sm",
                      cell: (o) => itemsSummary(o),
                    },
                    {
                      key: "total",
                      header: "Total",
                      align: "right",
                      sort: (o) => o.total,
                      firstDir: "desc",
                      cell: (o) => `৳${formatMoney(o.total)}`,
                    },
                    {
                      key: "status",
                      header: "Status",
                      sort: (o) => STATUS_LABEL[o.status] ?? o.status,
                      cell: (o) => <StatusBadge status={o.status} />,
                    },
                    {
                      key: "page",
                      header: "Page",
                      sort: (o) => o.page,
                      className: "max-w-[10rem] truncate text-sm text-muted-foreground",
                      cell: (o) => o.page ?? "—",
                    },
                    {
                      key: "from",
                      header: "From",
                      sort: (o) => (o.source ? SOURCE_LABEL[o.source] : null),
                      className: "whitespace-nowrap text-sm text-muted-foreground",
                      cell: (o) => (
                        <>
                          {o.source ? SOURCE_LABEL[o.source] : "—"}
                          {o.made_by && <div className="text-xs">{o.made_by}</div>}
                        </>
                      ),
                    },
                  ] satisfies Column<SalesOrder>[]
                ).filter(
                  // A customer's own orders don't need their name on every row.
                  (c) => !(shown?.kind === "customer" && c.key === "customer"),
                )}
              />
            )}
          </div>
          {data && data.length >= MAX_SALES_ORDERS && (
            <p className="text-xs text-muted-foreground">
              Showing the newest {MAX_SALES_ORDERS}. Pick fewer days to see the rest.
            </p>
          )}
        </SheetContent>
      </Sheet>

      <OrderDetailSheet orderId={openId} onOpenChange={(open) => !open && setOpenId(null)} />
    </>
  );
}
