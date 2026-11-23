// [SALES · Ahasanul] The Sales page's Orders: every order the filter picks
// (any status), with its products, customer, Page and where it came from. One
// product's or one customer's orders when picked on Products or Customers.
// Click an order for its full details (the Orders page's side panel); Excel
// has one row per product line.
import { useEffect, useState } from "react";
import { Download, Loader2, Search, ShoppingBag, X } from "lucide-react";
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
import { DataTable } from "./data-table";

const ALL = "all";

function itemsSummary(o: SalesOrder): string {
  const first = o.items[0];
  if (!first) return "—";
  const more = o.items.length - 1;
  return `${first.name} × ${first.qty}${more > 0 ? ` +${more} more` : ""}`;
}

export function OrdersPanel({
  filter,
  label,
  focus,
  onClearFocus,
}: {
  filter: SalesFilter;
  label: string;
  focus: OrdersFocus | null;
  onClearFocus: () => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(ALL);
  const [openId, setOpenId] = useState<string | null>(null);

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error } = useSalesOrders(filter, {
    status: status === ALL ? undefined : status,
    product: focus?.kind === "product" ? focus.key : undefined,
    phone: focus?.kind === "customer" ? focus.phone : undefined,
    search: query || undefined,
  });
  const total = (data ?? []).reduce((sum, o) => sum + o.total, 0);

  const download = () => {
    if (!data) return;
    try {
      const slug = focus?.label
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
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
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
          {focus && (
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/50 py-1 pl-3 pr-1 text-sm">
              {focus.kind === "product" ? "Product" : "Customer"}:{" "}
              <span className="max-w-[16rem] truncate font-medium">{focus.label}</span>
              <button
                type="button"
                className="grid h-6 w-6 place-items-center rounded-full hover:bg-muted"
                aria-label="Show all orders"
                onClick={onClearFocus}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
        </div>
        <Button
          variant="outline"
          className="shrink-0 gap-1.5"
          disabled={!data?.length}
          onClick={download}
        >
          <Download className="h-4 w-4" /> Excel
        </Button>
      </div>

      {!!data?.length && (
        <p className="text-sm text-muted-foreground">
          {label} · {data.length} order{data.length === 1 ? "" : "s"} · ৳{formatMoney(total)} (every
          status shown)
        </p>
      )}

      <Card className="overflow-hidden">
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
            <p className="font-medium">No orders in these days</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Change the days, the Page or where the orders came from above.
            </p>
          </div>
        ) : (
          <DataTable
            rows={data}
            rowKey={(o) => o.id}
            onRowClick={(o) => setOpenId(o.id)}
            columns={[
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
                    {o.phone && <div className="text-xs text-muted-foreground">{o.phone}</div>}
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
            ]}
          />
        )}
      </Card>
      {data && data.length >= MAX_SALES_ORDERS && (
        <p className="text-xs text-muted-foreground">
          Showing the newest {MAX_SALES_ORDERS}. Pick fewer days to see the rest.
        </p>
      )}

      <OrderDetailSheet orderId={openId} onOpenChange={(open) => !open && setOpenId(null)} />
    </div>
  );
}
