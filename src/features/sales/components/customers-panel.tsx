// [SALES · Ahasanul] The Sales page's Customers: one row per phone number with
// their orders in the filter (days, one Page, where the orders came from),
// what they bought, how many were cancelled or returned, and which Pages
// (shops) they bought through.
import { useEffect, useState } from "react";
import { Loader2, Search, Users } from "lucide-react";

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

import { useCustomers } from "../hooks";
import { CUSTOMER_SORTS, type CustomerRow, type CustomerSort, type SalesFilter } from "../types";
import { CustomerFlagBadge } from "./customer-record";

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
  /** Shows this customer's orders (the Orders tab). */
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
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Page</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Delivered</TableHead>
                  <TableHead className="text-right">Cancelled</TableHead>
                  <TableHead className="text-right">Returned</TableHead>
                  <TableHead className="text-right">Bought</TableHead>
                  <TableHead>Last order</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((c) => (
                  <TableRow
                    key={c.phone}
                    className="cursor-pointer"
                    tabIndex={0}
                    title="See this customer's orders"
                    onClick={() => onOpen(c)}
                    onKeyDown={(e) => e.key === "Enter" && onOpen(c)}
                  >
                    <TableCell>
                      <div className="flex max-w-[14rem] items-center gap-1.5">
                        <span className="truncate">{c.name || "—"}</span>
                        {/* Every row has an order, so only "Risky" shows here. */}
                        <CustomerFlagBadge record={c} />
                      </div>
                      <div className="text-xs text-muted-foreground">{c.phone}</div>
                    </TableCell>
                    <TableCell className="max-w-[12rem] text-sm text-muted-foreground">
                      <div className="truncate" title={c.pages.join(", ")}>
                        {c.pages.join(", ") || "—"}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.orders}
                      {c.pending > 0 && (
                        <span className="ml-1 text-xs text-orange-600">({c.pending} pending)</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.delivered}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.cancelled}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.returned}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      ৳{formatMoney(c.spent)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {c.last_order_at
                        ? new Date(c.last_order_at).toLocaleDateString("en-GB", {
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
      {data && data.length >= 200 && (
        <p className="text-xs text-muted-foreground">
          Showing the first 200. Search to find someone else.
        </p>
      )}
    </div>
  );
}
