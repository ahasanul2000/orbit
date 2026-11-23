// [SALES · Ahasanul] A customer's record (their orders by phone number): a
// small flag for lists, and the full line for an order and the order form.
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { formatMoney } from "@/features/orders/types";

import { customerFlag, type CustomerRecord } from "../types";

/** "New" for a first order, "Risky" when half their orders were cancelled or returned. */
export function CustomerFlagBadge({
  record,
  className,
}: {
  record: CustomerRecord | null | undefined;
  className?: string;
}) {
  const flag = customerFlag(record);
  if (!flag) return null;
  return (
    <Badge
      variant="secondary"
      title={
        flag === "new"
          ? "No other order from this phone number"
          : "Many of this number's orders were cancelled or returned"
      }
      className={cn(
        "border-0 px-1.5 py-0 text-[10px] font-medium",
        flag === "new"
          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
          : "bg-destructive/15 text-destructive",
        className,
      )}
    >
      {flag === "new" ? "New" : "Risky"}
    </Badge>
  );
}

/**
 * The record in words. `other`: the numbers leave out the order being looked
 * at ("other orders"); otherwise they are every order of this number.
 */
export function CustomerRecordLine({
  record,
  other,
}: {
  record: CustomerRecord | null | undefined;
  other?: boolean;
}) {
  if (!record) return null;
  if (record.orders === 0) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CustomerFlagBadge record={record} />
        {other ? "No other order from this number." : "No order from this number yet."}
      </p>
    );
  }
  const parts = [
    `${record.orders} ${other ? "other " : ""}order${record.orders === 1 ? "" : "s"}`,
    `${record.delivered} delivered`,
    record.cancelled ? `${record.cancelled} cancelled` : null,
    record.returned ? `${record.returned} returned` : null,
    record.pending ? `${record.pending} pending` : null,
    `৳${formatMoney(record.spent)} bought`,
  ].filter(Boolean);
  const risky = customerFlag(record) === "risky";
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-1.5 rounded-md px-2 py-1.5 text-xs",
        risky ? "bg-destructive/10 text-destructive" : "bg-muted/50 text-muted-foreground",
      )}
    >
      <CustomerFlagBadge record={record} />
      <span>{parts.join(" · ")}</span>
      {record.last_order_at && (
        <span>
          · last{" "}
          {new Date(record.last_order_at).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </span>
      )}
    </p>
  );
}
