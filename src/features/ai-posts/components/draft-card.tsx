import { useState } from "react";
import { CalendarClock, Check, Download, ImageOff, ListPlus, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { PLATFORM_LABELS, platformProblem, type PostDraft } from "../types";
import { downloadName, formatWhen } from "./format";
import { PlatformIcon } from "./platform-icon";

/** The post the assistant proposed, shown inside the chat. */
export function DraftCard({
  draft,
  inQueue,
  adding,
  onAdd,
  onOpenImage,
}: {
  draft: PostDraft;
  inQueue: boolean;
  adding: boolean;
  onAdd: () => void;
  onOpenImage: (url: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const warning = platformProblem(draft.platforms, Boolean(draft.image_url));
  const long = draft.caption.length > 280;

  return (
    <div className="mt-2 overflow-hidden rounded-xl border bg-card shadow-soft">
      {draft.image_url ? (
        <button
          type="button"
          className="group relative block w-full bg-muted"
          onClick={() => onOpenImage(draft.image_url!)}
          aria-label="View image"
        >
          <img
            src={draft.image_url}
            alt=""
            className="aspect-square w-full object-cover"
            loading="lazy"
          />
        </button>
      ) : draft.image_error ? (
        <div className="flex items-start gap-2 border-b bg-warning/10 p-3 text-xs text-foreground">
          <ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>{draft.image_error}</span>
        </div>
      ) : null}

      <div className="space-y-3 p-3">
        <div>
          <p
            className={cn(
              "whitespace-pre-wrap text-sm leading-relaxed",
              !expanded && long && "line-clamp-6",
            )}
          >
            {draft.caption}
          </p>
          {long && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 text-xs font-medium text-primary hover:underline"
            >
              {expanded ? "Show less" : "Show more"}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" /> {formatWhen(draft.scheduled_at)}
          </span>
          {draft.platforms.map((p) => (
            <span key={p} className="inline-flex items-center gap-1">
              <PlatformIcon platform={p} className="h-3.5 w-3.5" /> {PLATFORM_LABELS[p]}
            </span>
          ))}
        </div>

        {warning && <p className="text-xs text-warning">{warning}</p>}

        <div className="flex flex-wrap gap-2">
          {inQueue ? (
            <Button size="sm" variant="secondary" disabled className="gap-1.5">
              <Check className="h-4 w-4" /> Added to queue
            </Button>
          ) : (
            <Button size="sm" className="gap-1.5" onClick={onAdd} disabled={adding}>
              {adding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ListPlus className="h-4 w-4" />
              )}
              Add to queue
            </Button>
          )}
          {draft.image_url && (
            <Button size="sm" variant="outline" className="gap-1.5" asChild>
              <a href={draft.image_url} download={downloadName(draft.image_url)}>
                <Download className="h-4 w-4" /> Image
              </a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
