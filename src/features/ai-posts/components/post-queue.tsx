import { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  ImageOff,
  ListTodo,
  Loader2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import {
  PLATFORM_LABELS,
  STATUS_LABELS,
  type AiPost,
  type Platform,
  type PostStatus,
  type PostTarget,
} from "../types";
import { downloadName, formatWhen, relativeWhen } from "./format";
import { PlatformIcon } from "./platform-icon";

type Filter = "all" | "draft" | "scheduled" | "posted" | "failed";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "scheduled", label: "Scheduled" },
  { key: "posted", label: "Posted" },
  { key: "failed", label: "Failed" },
];

const STATUS_STYLES: Record<PostStatus, string> = {
  draft: "border-transparent bg-muted text-muted-foreground",
  scheduled: "border-transparent bg-primary/10 text-primary",
  publishing: "border-transparent bg-warning/15 text-warning",
  posted: "border-transparent bg-success/15 text-success",
  failed: "border-transparent bg-destructive/10 text-destructive",
};

export type QueueActions = {
  edit: (post: AiPost) => void;
  approve: (post: AiPost, now: boolean) => void;
  unapprove: (post: AiPost) => void;
  remove: (post: AiPost) => void;
  openImage: (url: string) => void;
};

export function PostQueue({
  posts,
  targets,
  loading,
  busyId,
  actions,
  inPanel = false,
}: {
  posts: AiPost[];
  /** Connected Pages, for showing names before a post has gone out. */
  targets: PostTarget[];
  loading: boolean;
  busyId: string | null;
  actions: QueueActions;
  /** Shown inside the slide-out panel: fill it, no card chrome, room for its close button. */
  inPanel?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      all: posts.length,
      draft: 0,
      scheduled: 0,
      posted: 0,
      failed: 0,
    };
    for (const p of posts) {
      if (p.status === "publishing") c.scheduled++;
      else c[p.status]++;
    }
    return c;
  }, [posts]);

  const visible = useMemo(
    () =>
      filter === "all"
        ? posts
        : posts.filter(
            (p) => p.status === filter || (filter === "scheduled" && p.status === "publishing"),
          ),
    [posts, filter],
  );

  return (
    <Card
      className={cn(
        "flex min-h-[400px] flex-col lg:h-[calc(100vh-16rem)] lg:min-h-[560px]",
        inPanel && "h-full min-h-0 rounded-none border-0 shadow-none lg:h-full lg:min-h-0",
      )}
    >
      <div className={cn("flex flex-wrap items-center gap-2 border-b p-4", inPanel && "pr-12")}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ListTodo className="h-4 w-4 text-primary" /> Post queue
        </div>
        <div className="ml-auto flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                filter === f.key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f.label}
              {counts[f.key] > 0 && <span className="ml-1 opacity-70">{counts[f.key]}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-10 text-center">
            <CalendarClock className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">
              {filter === "all"
                ? "No posts yet"
                : `No ${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()}`}
            </p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {filter === "all"
                ? "Chat with the AI on the left, then press “Add to queue” on a post you like."
                : "Posts show up here as they move through the queue."}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {visible.map((post) => (
              <QueueRow
                key={post.id}
                post={post}
                targets={targets}
                busy={busyId === post.id}
                actions={actions}
              />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** "Shop · Facebook" when a post went to several Pages; just the platform
 *  when it went to one. */
function resultLabel(key: string, name: string | undefined, multiPage: boolean): string {
  const platform = PLATFORM_LABELS[key.split(":").pop() as Platform] ?? key;
  return multiPage && name ? `${name} · ${platform}` : platform;
}

function QueueRow({
  post,
  targets,
  busy,
  actions,
}: {
  post: AiPost;
  targets: PostTarget[];
  busy: boolean;
  actions: QueueActions;
}) {
  const editable =
    post.status === "draft" || post.status === "scheduled" || post.status === "failed";
  const multiPage = post.page_ids.length > 1;
  const entries = Object.entries(post.results ?? {});
  const links = entries.filter(([, r]) => r.ok && r.url);
  const failed = entries.filter(([, r]) => !r.ok);
  const pageNames = post.page_ids.map(
    (id) => targets.find((t) => t.page_id === id)?.page_name ?? id,
  );
  const when = post.status === "posted" ? post.published_at : post.scheduled_at;
  const soon = post.status === "scheduled" ? relativeWhen(post.scheduled_at) : null;

  return (
    <li className="flex gap-3 p-4 transition-colors hover:bg-muted/40">
      {/* Thumbnail */}
      {post.image_url ? (
        <button
          type="button"
          onClick={() => actions.openImage(post.image_url!)}
          className="h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-muted sm:h-20 sm:w-20"
          aria-label="View image"
        >
          <img src={post.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
        </button>
      ) : (
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground sm:h-20 sm:w-20">
          <ImageOff className="h-5 w-5" />
        </div>
      )}

      {/* Body */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={cn("gap-1 text-[11px] font-medium", STATUS_STYLES[post.status])}>
            {post.status === "publishing" && <Loader2 className="h-3 w-3 animate-spin" />}
            {post.status === "posted" && <CheckCircle2 className="h-3 w-3" />}
            {STATUS_LABELS[post.status]}
          </Badge>
          <span className="flex items-center gap-1">
            {post.platforms.map((p) => (
              <PlatformIcon key={p} platform={p} className="h-3.5 w-3.5" />
            ))}
          </span>
          {post.page_ids.length > 0 && (
            <span
              className="max-w-[180px] truncate text-xs font-medium text-foreground/80"
              title={pageNames.join(", ")}
            >
              {multiPage ? `${post.page_ids.length} Pages` : pageNames[0]}
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {formatWhen(when)}
            {soon && ` · ${soon}`}
          </span>
        </div>

        <p
          className={cn("mt-1.5 line-clamp-2 text-sm", editable && "cursor-pointer")}
          onClick={editable ? () => actions.edit(post) : undefined}
        >
          {/* One flowing preview; the full layout shows in Edit. */}
          {post.caption.replace(/\s*\n+\s*/g, " ")}
        </p>

        {post.status === "failed" && failed.length > 0 ? (
          <ul className="mt-1 space-y-0.5 text-xs text-destructive">
            {failed.map(([key, r]) => (
              <li key={key}>
                {resultLabel(key, r.page_name, multiPage)}: {r.error ?? "failed"}
              </li>
            ))}
          </ul>
        ) : (
          post.error && <p className="mt-1 text-xs text-destructive">{post.error}</p>
        )}

        {links.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-3">
            {links.map(([key, r]) => (
              <a
                key={key}
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                View on {resultLabel(key, r.page_name, multiPage)}{" "}
                <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        )}

        {/* The one action that matters most for this row, one tap away. */}
        <div className="mt-2 flex flex-wrap gap-2">
          {post.status === "draft" && (
            <Button
              size="sm"
              className="h-7 gap-1 text-xs"
              disabled={busy}
              onClick={() =>
                post.scheduled_at ? actions.approve(post, false) : actions.edit(post)
              }
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {post.scheduled_at ? "Approve" : "Set time & approve"}
            </Button>
          )}
          {post.status === "failed" && (
            <Button
              size="sm"
              className="h-7 gap-1 text-xs"
              disabled={busy}
              onClick={() => actions.approve(post, true)}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Retry now
            </Button>
          )}
          {editable && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs"
              onClick={() => actions.edit(post)}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Button>
          )}
        </div>
      </div>

      {/* Everything else */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0"
            aria-label="More actions"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {editable && (
            <DropdownMenuItem onClick={() => actions.edit(post)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </DropdownMenuItem>
          )}
          {(post.status === "draft" || post.status === "scheduled" || post.status === "failed") && (
            <DropdownMenuItem onClick={() => actions.approve(post, true)} disabled={busy}>
              <Send className="mr-2 h-4 w-4" /> Approve & post now
            </DropdownMenuItem>
          )}
          {post.status === "scheduled" && (
            <DropdownMenuItem onClick={() => actions.unapprove(post)} disabled={busy}>
              <Undo2 className="mr-2 h-4 w-4" /> Move back to draft
            </DropdownMenuItem>
          )}
          {post.image_url && (
            <DropdownMenuItem asChild>
              <a href={post.image_url} download={downloadName(post.image_url)}>
                <Download className="mr-2 h-4 w-4" /> Download image
              </a>
            </DropdownMenuItem>
          )}
          {post.status !== "publishing" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => actions.remove(post)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" /> Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
