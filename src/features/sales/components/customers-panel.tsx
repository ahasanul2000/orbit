// [SALES · Ahasanul] The Shop page's Customers: one row per phone number with
// their orders in the filter (days, one Page, where the orders came from),
// what they bought, how many were cancelled or returned, and each Page (shop)
// and way they ordered through: the team in chat, the Messenger Order button,
// or the shop website.
import { useEffect, useState } from "react";
import { Globe, Loader2, MessageCircle, MousePointerClick, Search, Users } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatMoney } from "@/features/orders/types";

import { useCustomers } from "../hooks";
import {
  CUSTOMER_SORTS,
  MAX_CUSTOMERS,
  SOURCE_SHORT,
  type CustomerChannel,
  type CustomerRow,
  type CustomerSort,
  type SalesFilter,
} from "../types";
import { CustomerFlagBadge } from "./customer-record";
import { DataTable } from "./data-table";

const SORT_LABEL: Record<CustomerSort, string> = {
  recent: "Latest order",
  spent: "Bought the most",
  orders: "Most orders",
  returned: "Most cancelled / returned",
};

export function CustomersPanel({
  filter,
  label,
  onOpen,
}: {
  filter: SalesFilter;
  label: string;
  /** Shows this customer's orders. */
  onOpen: (c: CustomerRow) => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CustomerSort>("recent");

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error } = useCustomers(filter, {
    search: query || undefined,
    sort,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Name or phone"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={sort} onValueChange={(v) => setSort(v as CustomerSort)}>
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CUSTOMER_SORTS.map((s) => (
              <SelectItem key={s} value={s}>
                {SORT_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!!data?.length && (
          <p className="text-sm text-muted-foreground">
            {label} · {data.length} customer{data.length === 1 ? "" : "s"}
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
            {error instanceof Error ? error.message : "Couldn't load customers."}
          </p>
        ) : !data?.length ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <Users className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">
              {query ? "No customer found" : "No customers in these days"}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Every order with a phone number adds its customer here. The numbers count the orders
              the filter above picks.
            </p>
          </div>
        ) : (
          <DataTable
            rows={data}
            rowKey={(c) => c.phone}
            onRowClick={onOpen}
            rowTitle="See this customer's orders"
            columns={[
              {
                key: "name",
                header: "Customer",
                sort: (c) => c.name?.toLowerCase(),
                cell: (c) => (
                  <>
                    <div className="flex max-w-[14rem] items-center gap-1.5">
                      <span className="truncate">{c.name || "—"}</span>
                      {/* Every row has an order, so only "Risky" shows here. */}
                      <CustomerFlagBadge record={c} />
                    </div>
                    <div className="text-xs text-muted-foreground">{c.phone}</div>
                  </>
                ),
              },
              {
                key: "from",
                header: "Ordered from",
                sort: (c) => c.from.map(channelText).join(", "),
                className: "max-w-[18rem]",
                cell: (c) => <ChannelChips from={c.from} />,
              },
              {
                key: "orders",
                header: "Orders",
                align: "right",
                sort: (c) => c.orders,
                firstDir: "desc",
                cell: (c) => (
                  <>
                    {c.orders}
                    {c.pending > 0 && (
                      <span className="ml-1 text-xs text-orange-600">({c.pending} pending)</span>
                    )}
                  </>
                ),
              },
              {
                key: "delivered",
                header: "Delivered",
                align: "right",
                sort: (c) => c.delivered,
                firstDir: "desc",
                cell: (c) => c.delivered,
              },
              {
                key: "cancelled",
                header: "Cancelled",
                align: "right",
                sort: (c) => c.cancelled,
                firstDir: "desc",
                cell: (c) => c.cancelled,
              },
              {
                key: "returned",
                header: "Returned",
                align: "right",
                sort: (c) => c.returned,
                firstDir: "desc",
                cell: (c) => c.returned,
              },
              {
                key: "spent",
                header: "Bought",
                align: "right",
                sort: (c) => c.spent,
                firstDir: "desc",
                cell: (c) => `৳${formatMoney(c.spent)}`,
              },
              {
                key: "last",
                header: "Last order",
                sort: (c) => c.last_order_at,
                firstDir: "desc",
                className: "whitespace-nowrap text-sm text-muted-foreground",
                cell: (c) =>
                  c.last_order_at
                    ? new Date(c.last_order_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "—",
              },
            ]}
          />
        )}
      </Card>
      {data && data.length >= MAX_CUSTOMERS && (
        <p className="text-xs text-muted-foreground">
          Showing the first {MAX_CUSTOMERS}. Search to find someone else.
        </p>
      )}
    </div>
  );
}

const SOURCE_STYLE: Record<NonNullable<CustomerChannel["source"]>, string> = {
  team: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  button: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  shop: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};
const SOURCE_ICON = { team: MessageCircle, button: MousePointerClick, shop: Globe };

function channelText(ch: CustomerChannel): string {
  const how = ch.source ? SOURCE_SHORT[ch.source] : "Other";
  return ch.page ? `${ch.page} · ${how}` : how;
}

/** Each Page and way the customer ordered through, as small coloured chips. */
function ChannelChips({ from }: { from: CustomerChannel[] }) {
  if (!from.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {from.map((ch) => {
        const Icon = ch.source ? SOURCE_ICON[ch.source] : null;
        return (
          <span
            key={channelText(ch)}
            title={channelText(ch)}
            className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
              ch.source ? SOURCE_STYLE[ch.source] : "bg-muted text-muted-foreground"
            }`}
          >
            {Icon && <Icon className="h-3 w-3 shrink-0" />}
            <span className="truncate">{ch.page ?? "No page"}</span>
            <span className="shrink-0 opacity-70">
              · {ch.source ? SOURCE_SHORT[ch.source] : "Other"}
            </span>
          </span>
        );
      })}
    </div>
  );
}
