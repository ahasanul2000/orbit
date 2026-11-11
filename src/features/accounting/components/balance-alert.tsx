// [AI-BALANCE-ALERT · Ahasanul] An alert icon in the top bar of every page. A
// plain icon that does nothing while the AI balance is fine; under $2 it turns
// red, hover or click shows the message, and it opens by itself now and every
// 15 minutes, until the balance is topped up.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ExternalLink, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { ADD_CREDIT_URL, BALANCE_ALERT_MESSAGE, type BalanceAlert } from "../balance";
import { getBalanceAlert } from "../balance.functions";

const EVERY_MS = 15 * 60 * 1000;
const SHOWN_KEY = "orbit:balance-alert-shown";

// When the box last opened by itself or was closed, kept in the browser so a
// page refresh doesn't open it again before the 15 minutes are up.
function lastShown(): number {
  try {
    return Number(localStorage.getItem(SHOWN_KEY)) || 0;
  } catch {
    return 0;
  }
}
function markShown() {
  try {
    localStorage.setItem(SHOWN_KEY, String(Date.now()));
  } catch {
    // private window or storage blocked: it just opens on every page load
  }
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const bdt = (n: number) =>
  `৳${new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(n)}`;

/** `workspaceId` null is the Super Admin panel: the platform's balance. */
export function BalanceAlertIcon({ workspaceId }: { workspaceId: string | null }) {
  const fetchAlert = useServerFn(getBalanceAlert);
  const { data: alert } = useQuery({
    queryKey: ["balance-alert", workspaceId],
    queryFn: () => fetchAlert({ data: { workspaceId } }) as Promise<BalanceAlert | null>,
    refetchInterval: EVERY_MS,
  });

  const [open, setOpen] = useState(false);
  // Opened by a click or by itself it stays until closed; by hover, until the mouse leaves.
  const [pinned, setPinned] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = (pin: boolean) => {
    clearTimeout(leaveTimer.current);
    setOpen(true);
    if (pin) setPinned(true);
  };
  const close = () => {
    setOpen(false);
    setPinned(false);
    markShown();
  };
  const hoverIn = () => show(false);
  const hoverOut = () => {
    if (pinned) return;
    // a moment to reach the box, so its button can be clicked
    leaveTimer.current = setTimeout(() => setOpen(false), 200);
  };

  const low = !!alert?.low;
  useEffect(() => {
    if (!low) {
      setOpen(false);
      setPinned(false);
      return;
    }
    const due = () => {
      if (Date.now() - lastShown() < EVERY_MS) return;
      markShown();
      show(true);
    };
    due();
    const timer = setInterval(due, 60_000);
    return () => clearInterval(timer);
  }, [low]);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  if (!alert) return null;
  if (!alert.low) {
    return (
      <span className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground">
        <AlertTriangle className="h-4 w-4" />
      </span>
    );
  }
  const canRecharge = alert.kind !== "orbit";

  return (
    <Popover
      open={open}
      // A click while it's open from hover keeps it open; otherwise a click,
      // Escape or a click outside closes it.
      onOpenChange={(next) => (next || !pinned ? show(true) : close())}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          aria-label="AI balance low"
          className="relative h-9 w-9 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
          onMouseEnter={hoverIn}
          onMouseLeave={hoverOut}
        >
          <AlertTriangle className="h-4 w-4" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-destructive" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        role="alert"
        className="w-80 border-destructive/50 p-3.5"
        onMouseEnter={hoverIn}
        onMouseLeave={hoverOut}
      >
        <div className="flex items-start gap-2.5 text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{BALANCE_ALERT_MESSAGE[alert.kind]}</p>
            <p className="mt-1">
              {usd(alert.usd)} · {bdt(alert.bdt)} left
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-mr-1 -mt-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {canRecharge && (
          <Button
            asChild
            size="sm"
            variant="destructive"
            className="mt-3 h-8 w-full gap-1.5 text-xs"
          >
            <a href={ADD_CREDIT_URL} target="_blank" rel="noreferrer">
              {alert.kind === "admin" ? "Add credit" : "Recharge"}{" "}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
