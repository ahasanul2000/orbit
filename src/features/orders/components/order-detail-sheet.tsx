// [ORDERS · Ahasanul] One order: details, the status buttons, and its full
// history (status changes and every message to the customer: sent, failed or
// not sent and why).
import { useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

// [SALES · Ahasanul] The customer's other orders by phone.
import { CustomerRecordLine } from "@/features/sales/components/customer-record";

import { useOrder, useSetOrderStatus } from "../hooks";
import {
  canMoveTo,
  formatMoney,
  LANGUAGE_LABEL,
  STATUS_LABEL,
  STATUS_TARGETS,
  type OrderEvent,
  type StatusTarget,
} from "../types";
import { OrderFormDialog } from "./order-form-dialog";
import { DeliveryBadge, StatusBadge } from "./status-badge";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

function eventTitle(e: OrderEvent): string {
  const status = e.status ? (STATUS_LABEL[e.status] ?? e.status) : "";
  if (e.kind === "created") return "Order created";
  if (e.kind === "edited") return "Details changed";
  if (e.kind === "status") return `Status → ${status}`;
  return `${status} message`;
}

export function OrderDetailSheet({
  orderId,
  onOpenChange,
}: {
  orderId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, isLoading, isError, error } = useOrder(orderId);
  const setStatus = useSetOrderStatus();
  const [editing, setEditing] = useState(false);
  const order = data?.order;

  const change = (status: StatusTarget) => {
    if (!order) return;
    setStatus.mutate(
      { orderId: order.id, status },
      {
        onSuccess: ({ short }) => {
          toast.success(`Order #${order.order_number} is ${STATUS_LABEL[status]}`);
          // [SALES · Ahasanul] The team may sell beyond the stock; say so.
          if (short.length) {
            toast.warning(
              `Not enough stock: ${short.map((p) => `${p.name} (${p.left} left)`).join(", ")}. Inventory now shows it below zero.`,
            );
          }
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't change the status."),
      },
    );
  };

  return (
    <Sheet open={!!orderId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {isLoading && (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {isError && (
          <p className="mt-8 text-sm text-destructive">
            {error instanceof Error ? error.message : "Couldn't load the order."}
          </p>
        )}
        {order && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                Order #{order.order_number} <StatusBadge status={order.status} />
              </SheetTitle>
              <SheetDescription>
                {when(order.created_at)}
                {order.channel_name && ` · ${order.channel_name}`}
                {order.created_by_name && ` · by ${order.created_by_name}`}
              </SheetDescription>
            </SheetHeader>

            <div className="mt-5 grid gap-5 text-sm">
              <section className="grid gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Change status
                </h3>
                {/* [SALES · Ahasanul] A Pending order: call, then Confirm or Cancel. */}
                {order.status === "pending" ? (
                  <div className="grid gap-2 rounded-md border border-orange-500/30 bg-orange-500/10 p-3">
                    <p className="text-xs">
                      Waiting for you to confirm. Call the customer first; confirming takes the
                      products out of stock.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        disabled={setStatus.isPending}
                        onClick={() => change("confirmed")}
                      >
                        Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs text-destructive"
                        disabled={setStatus.isPending}
                        onClick={() => change("cancelled")}
                      >
                        Cancel order
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {STATUS_TARGETS.filter(
                      (s) => s === order.status || canMoveTo(order.status, s),
                    ).map((s) => (
                      <Button
                        key={s}
                        size="sm"
                        variant={order.status === s ? "default" : "outline"}
                        className="h-8 text-xs"
                        disabled={order.status === s || setStatus.isPending}
                        onClick={() => change(s)}
                      >
                        {STATUS_LABEL[s]}
                      </Button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  {order.notify_customer
                    ? `The customer gets that status's message in ${LANGUAGE_LABEL[order.language]} (none for Returned).`
                    : "Customer messages are off for this order."}
                </p>
              </section>

              <Separator />

              <section className="grid gap-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Customer
                  </h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 text-xs"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                </div>
                <p className="font-medium">{order.customer_name || "—"}</p>
                {order.phone && <p>{order.phone}</p>}
                <CustomerRecordLine record={order.customer} other />
                {order.address && <p className="whitespace-pre-wrap">{order.address}</p>}
                {order.notes && (
                  <p className="mt-1 whitespace-pre-wrap rounded-md bg-muted/50 px-2 py-1.5 text-xs">
                    {order.notes}
                  </p>
                )}
              </section>

              <section className="grid gap-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Items
                </h3>
                {order.items.map((it, i) => (
                  <div key={i} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      {it.name} <span className="text-muted-foreground">× {it.qty}</span>
                    </span>
                    <span>৳{formatMoney(it.price * it.qty)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-muted-foreground">
                  <span>Delivery</span>
                  <span>৳{formatMoney(order.delivery_charge)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span>৳{formatMoney(order.total)}</span>
                </div>
              </section>

              <Separator />

              <section className="grid gap-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  History
                </h3>
                <ol className="grid gap-3 border-l pl-4">
                  {data.events.map((e) => (
                    <li key={e.id} className="relative">
                      <span
                        className={cn(
                          "absolute -left-[21px] top-1.5 h-2 w-2 rounded-full",
                          e.delivery === "failed"
                            ? "bg-destructive"
                            : e.kind === "message"
                              ? "bg-primary"
                              : "bg-muted-foreground",
                        )}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{eventTitle(e)}</span>
                        <DeliveryBadge delivery={e.delivery} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {when(e.created_at)}
                        {e.actor_name && ` · ${e.actor_name}`}
                      </p>
                      {e.body && (
                        <p className="mt-1 whitespace-pre-wrap rounded-md bg-muted/50 px-2 py-1.5 text-xs">
                          {e.body}
                        </p>
                      )}
                      {e.detail && <p className="mt-1 text-xs text-muted-foreground">{e.detail}</p>}
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            <OrderFormDialog open={editing} onOpenChange={setEditing} order={order} />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
