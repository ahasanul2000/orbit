// [ORDERS · Ahasanul] Colour badges for an order's status and a message's delivery.
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { STATUS_LABEL } from "../types";

const STATUS_STYLE: Record<string, string> = {
  // [SALES · Ahasanul] Pending waits for the team, so it stands out; Returned.
  pending: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  confirmed: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  paid: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  shipped: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  returned: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  cancelled: "bg-destructive/15 text-destructive",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "border-0 font-medium",
        STATUS_STYLE[status] ?? STATUS_STYLE.pending,
        className,
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

const DELIVERY_STYLE: Record<string, string> = {
  sent: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  failed: "bg-destructive/15 text-destructive",
  skipped: "bg-muted text-muted-foreground",
};

const DELIVERY_LABEL: Record<string, string> = {
  sent: "Sent",
  failed: "Failed",
  skipped: "Not sent",
};

export function DeliveryBadge({ delivery }: { delivery: string | null }) {
  if (!delivery) return null;
  return (
    <Badge variant="secondary" className={cn("border-0 text-[11px]", DELIVERY_STYLE[delivery])}>
      {DELIVERY_LABEL[delivery] ?? delivery}
    </Badge>
  );
}
