// [ORDERS · Ahasanul] "After 24 hours": each Facebook Page's English copy of
// the order messages at Meta, and where Meta stands on each. Only the owner
// sends them; anyone with Orders can check for Meta's answer.
import { Loader2, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { useMetaPageAction, useMetaPages } from "../hooks";
import {
  STATUS_LABEL,
  toMetaTemplate,
  type MetaPage,
  type MetaTemplateRow,
  type OrderTemplate,
} from "../types";

const META_STYLE: Record<string, string> = {
  APPROVED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  REJECTED: "bg-destructive/15 text-destructive",
  ERROR: "bg-destructive/15 text-destructive",
};

const META_LABEL: Record<string, string> = {
  APPROVED: "Approved",
  PENDING: "Waiting for Meta",
  REJECTED: "Rejected",
  ERROR: "Not accepted",
};

function stateOf(
  t: OrderTemplate,
  row: MetaTemplateRow | undefined,
): { label: string; style: string; note: string | null } {
  if (!t.is_enabled) return { label: "Off", style: "bg-muted text-muted-foreground", note: null };
  if (!row) return { label: "Not sent", style: "bg-muted text-muted-foreground", note: null };
  const conv = toMetaTemplate(t.status, t.body_en);
  const changed = conv.ok && row.meta_name && conv.draft.name !== row.meta_name;
  return {
    label: META_LABEL[row.meta_status] ?? row.meta_status,
    style: META_STYLE[row.meta_status] ?? "bg-muted text-muted-foreground",
    note: changed
      ? row.meta_status === "APPROVED"
        ? "The English text changed since: the approved one is still used until you send again."
        : "The English text changed since: send again."
      : row.reason,
  };
}

function PageCard({
  page,
  templates,
  isOwner,
}: {
  page: MetaPage;
  templates: OrderTemplate[];
  isOwner: boolean;
}) {
  const submit = useMetaPageAction("submit");
  const refresh = useMetaPageAction("refresh");
  const busy = submit.isPending || refresh.isPending;
  const run = (kind: "submit" | "refresh") =>
    (kind === "submit" ? submit : refresh).mutate(page.id, {
      onSuccess: () =>
        toast.success(kind === "submit" ? "Sent to Meta for approval" : "Updated from Meta"),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Meta didn't answer."),
    });

  return (
    <Card className="grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{page.name}</p>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            disabled={busy || page.templates.length === 0}
            onClick={() => run("refresh")}
          >
            {refresh.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Check Meta's answer
          </Button>
          {isOwner && (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={busy}
              onClick={() => run("submit")}
            >
              {submit.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send to Meta
            </Button>
          )}
        </div>
      </div>
      <ul className="grid gap-2 text-sm">
        {templates.map((t) => {
          const s = stateOf(
            t,
            page.templates.find((r) => r.status === t.status),
          );
          return (
            <li key={t.status} className="grid gap-0.5">
              <div className="flex items-center justify-between gap-3">
                <span>{STATUS_LABEL[t.status]}</span>
                <Badge variant="secondary" className={cn("border-0 text-[11px]", s.style)}>
                  {s.label}
                </Badge>
              </div>
              {s.note && <p className="text-xs text-muted-foreground">{s.note}</p>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function MetaApprovalPanel({
  templates,
  isOwner,
}: {
  templates: OrderTemplate[];
  isOwner: boolean;
}) {
  const { data: pages, isLoading } = useMetaPages();

  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-base font-semibold">After 24 hours (Messenger)</h2>
        <p className="text-sm text-muted-foreground">
          When the customer's last message is more than 24 hours old, Meta allows only templates it
          has approved. Send the English messages above to Meta for each Facebook Page; once
          approved, they're used automatically. Meta usually answers within a day.
        </p>
      </div>
      {isLoading ? (
        <div className="flex h-20 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : !pages?.length ? (
        <Card className="p-4 text-sm text-muted-foreground">
          No Facebook Page is connected. Connect one in Settings → Integrations.
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pages.map((p) => (
            <PageCard key={p.id} page={p} templates={templates} isOwner={isOwner} />
          ))}
        </div>
      )}
    </section>
  );
}
