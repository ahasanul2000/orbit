// [BYOK · Ahasanul] "My API keys ↔ Orbit AI": which AI the workspace answers
// with. A real switch only when both are open; otherwise a line saying which
// one is in use (or why replies are off). Shown on the AI keys page and the
// agent page — the same setting in both places.
import { Link } from "@tanstack/react-router";
import { AlertTriangle, KeyRound, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

import { useAiAccess, useSetAiSource } from "../hooks";
import type { AiSource } from "../types";

export function AiSourceSwitch({ className }: { className?: string }) {
  const { data: access } = useAiAccess();
  const set = useSetAiSource();
  if (!access) return null;

  if (access.effective === "off") {
    return (
      <div
        className={cn(
          "flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs",
          className,
        )}
      >
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
        <span>
          AI replies are off. {access.off_reason}{" "}
          <Link
            to="/billing"
            search={{ sslcz: undefined, tran: undefined, overdue: undefined }}
            className="font-medium text-primary hover:underline"
          >
            Open Billing
          </Link>
        </span>
      </div>
    );
  }

  if (!access.can_switch) {
    const own = access.effective === "own";
    return (
      <div className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
        {own ? <KeyRound className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
        {own ? "Answering with your own API keys" : "Answering with Orbit AI"}
        {!own && access.subscription_valid && access.billing_mode === "subscription" && (
          <Link to="/ai-keys" className="font-medium text-primary hover:underline">
            Add your API keys
          </Link>
        )}
      </div>
    );
  }

  const choose = (source: AiSource) => {
    if (source === access.chosen || !access.can_manage) return;
    set.mutate(source, {
      onSuccess: () =>
        toast.success(
          source === "own" ? "Now answering with your API keys" : "Now answering with Orbit AI",
        ),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't switch"),
    });
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <span className="text-xs font-semibold text-foreground">AI source</span>
      <div
        role="radiogroup"
        aria-label="AI source"
        className={cn(
          "inline-flex rounded-lg border p-0.5 transition-colors",
          access.chosen === "own"
            ? "border-amber-500/40 bg-amber-500/10"
            : "border-primary/30 bg-primary/10",
        )}
      >
        {(
          [
            ["own", "My API keys", KeyRound],
            ["orbit", "Orbit AI", Sparkles],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={access.chosen === value}
            disabled={set.isPending || !access.can_manage}
            onClick={() => choose(value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              access.chosen === value
                ? value === "own"
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm"
                  : "bg-gradient-to-r from-primary to-violet-500 text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
              !access.can_manage && "cursor-not-allowed",
            )}
            title={access.can_manage ? undefined : "Only owners and admins can switch"}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
    </div>
  );
}
