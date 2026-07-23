import type { ReactNode } from "react";
import * as motion from "motion/react-client";

import { cn } from "@/lib/utils";

type PageShellProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function PageShell({ title, description, actions, children, className }: PageShellProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={cn("mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8", className)}
    >
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-heading text-foreground">{title}</h1>
          {description && (
            <p className="mt-1.5 max-w-2xl text-body text-muted-foreground">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </motion.div>
  );
}

export function PlaceholderGrid() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-soft transition hover:shadow-elevated"
        >
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-primary/60" />
            <div className="h-3 w-24 rounded-full bg-muted" />
          </div>
          <div className="mt-4 h-7 w-32 rounded-md bg-muted" />
          <div className="mt-6 h-24 w-full rounded-lg bg-gradient-to-br from-muted to-secondary/40" />
          <div className="mt-4 flex items-center justify-between">
            <div className="h-3 w-16 rounded-full bg-muted" />
            <div className="h-3 w-10 rounded-full bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}
