// [ORDERS · Ahasanul] The Orders page: every order with search and filters,
// one order's details and history in a side panel, and the customer messages.
import { useEffect, useMemo, useState } from "react";
import { Clock, Loader2, Plus, Search, ShoppingBag } from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
// [SALES · Ahasanul] Pending orders to confirm, and each customer's flag.
import { CustomerFlagBadge } from "@/features/sales/components/customer-record";
import { usePendingCount } from "@/features/sales/hooks";

import { useOrderChannels, useOrders, type OrderListFilters } from "../hooks";
import { formatMoney, ORDER_STATUSES, SOLD_STATUSES, STATUS_LABEL, type Order } from "../types";
import { OrderDetailSheet } from "./order-detail-sheet";
import { OrderFormDialog } from "./order-form-dialog";
import { StatusBadge } from "./status-badge";
import { TemplatesPanel } from "./templates-panel";

const ALL = "all";

/** A date box's day, as the start of that day here; `next` gives the day after. */
function dayStart(day: string, next = false): string | undefined {
  if (!day) return undefined;
  const d = new Date(`${day}T00:00:00`);
  if (next) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

function itemsSummary(o: Order): string {
  const first = o.items[0];
  if (!first) return "—";
  const more = o.items.length - 1;
  return `${first.name} × ${first.qty}${more > 0 ? ` +${more} more` : ""}`;
}

function OrdersList() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(ALL);
  const [channel, setChannel] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const filters: OrderListFilters = useMemo(
    () => ({
      search: query || undefined,
      status: status === ALL ? undefined : status,
      integrationId: channel === ALL ? undefined : channel,
      from: dayStart(from),
      to: dayStart(to, true),
    }),
    [query, status, channel, from, to],
  );
  const { data: orders, isLoading, isError, error } = useOrders(filters);
  const { data: channels } = useOrderChannels();
  const { data: pending } = usePendingCount();

  const totals = useMemo(() => {
    const list = orders ?? [];
    return {
      count: list.length,
      value: list.filter((o) => SOLD_STATUSES.includes(o.status)).reduce((s, o) => s + o.total, 0),
    };
  }, [orders]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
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
            <SelectTrigger className="w-36">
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
          <Select value={channel} onValueChange={setChannel}>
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
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Input
              type="date"
              aria-label="From"
              className="w-[9.5rem]"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            –
            <Input
              type="date"
              aria-label="To"
              className="w-[9.5rem]"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
        <Button className="gap-1.5" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> New order
        </Button>
      </div>

      {!!pending && status !== "pending" && (
        <button
          type="button"
          className="flex items-center gap-2 rounded-md border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-left text-sm text-orange-800 hover:bg-orange-500/15 dark:text-orange-200"
          onClick={() => setStatus("pending")}
        >
          <Clock className="h-4 w-4 shrink-0" />
          {pending} pending order{pending === 1 ? "" : "s"} to confirm. Call the customer, then open
          the order and press Confirm.
        </button>
      )}

      <p className="text-sm text-muted-foreground">
        {totals.count} order{totals.count === 1 ? "" : "s"} · ৳{formatMoney(totals.value)} (not
        counting pending, cancelled or returned)
      </p>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <p className="p-6 text-sm text-destructive">
            {error instanceof Error ? error.message : "Couldn't load orders."}
          </p>
        ) : !orders?.length ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <ShoppingBag className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">No orders yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Open a customer's chat in the Inbox and press Create order, or add one here with New
              order.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Page</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow
                    key={o.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => setOpenId(o.id)}
                    onKeyDown={(e) => e.key === "Enter" && setOpenId(o.id)}
                  >
                    <TableCell className="font-medium">#{o.order_number}</TableCell>
                    <TableCell>
                      <div className="flex max-w-[12rem] items-center gap-1.5">
                        <span className="truncate">{o.customer_name || "—"}</span>
                        <CustomerFlagBadge record={o.customer} />
                      </div>
                      {o.phone && <div className="text-xs text-muted-foreground">{o.phone}</div>}
                    </TableCell>
                    <TableCell className="max-w-[14rem] truncate text-sm">
                      {itemsSummary(o)}
                    </TableCell>
                    <TableCell className="text-right">৳{formatMoney(o.total)}</TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="max-w-[10rem] truncate text-sm text-muted-foreground">
                      {o.channel_name ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {new Date(o.created_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <OrderDetailSheet orderId={openId} onOpenChange={(open) => !open && setOpenId(null)} />
      <OrderFormDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(o) => setOpenId(o.id)}
      />
    </div>
  );
}

export function OrdersPage() {
  return (
    <PageShell
      title="Orders"
      description="Orders from your customers' chats. When an order's status changes, the customer gets a message about it in the same chat."
    >
      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="messages">Customer messages</TabsTrigger>
        </TabsList>
        <TabsContent value="orders" className="mt-4">
          <OrdersList />
        </TabsContent>
        <TabsContent value="messages" className="mt-4">
          <TemplatesPanel />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
