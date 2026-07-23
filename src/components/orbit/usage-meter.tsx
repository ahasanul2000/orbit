import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import type { LimitState } from "@/hooks/use-billing";

function formatValue(metric: string, n: number) {
  if (metric === "storage_mb" || metric === "kb_mb") {
    if (n >= 1024) return (n / 1024).toFixed(1) + " GB";
    return n.toLocaleString() + " MB";
  }
  return n.toLocaleString();
}

export function UsageMeter({ state, compact = false }: { state: LimitState; compact?: boolean }) {
  const { label, used, limit, isUnlimited, percent, isWarning, isBlocked } = state;
  return (
    <div className={cn("rounded-lg border p-3", isBlocked && "border-destructive/40 bg-destructive/5")}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground truncate">{label}</span>
        <span className="font-medium tabular-nums">
          {formatValue(state.metric, used)}
          {" / "}
          {isUnlimited ? "∞" : formatValue(state.metric, limit)}
        </span>
      </div>
      {!compact && (
        <Progress
          value={isUnlimited ? 0 : percent}
          className={cn(
            "mt-2 h-1.5",
            isBlocked && "[&>div]:bg-destructive",
            isWarning && "[&>div]:bg-amber-500",
          )}
        />
      )}
      {(isWarning || isBlocked) && (
        <div className={cn("mt-2 flex items-center gap-1 text-[11px]", isBlocked ? "text-destructive" : "text-amber-600")}>
          <AlertTriangle className="h-3 w-3" />
          {isBlocked ? "Limit reached — upgrade to continue" : "Approaching limit"}
        </div>
      )}
    </div>
  );
}
