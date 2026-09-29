import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  ImageOff,
  ListTodo,
  Loader2,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

import {
  PAGE_SIZES,
  SORT_OPTIONS,
  paginate,
  sortPosts,
  type PageSize,
  type SortOrder,
} from "../queue-view";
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

/** A setting remembered in this browser; falls back quietly when storage is blocked. */
function useStoredChoice<T extends string | number>(
  key: string,
  allowed: readonly T[],
  initial: T,
) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = allowed.find((a) => String(a) === raw);
      if (parsed !== undefined) setValue(parsed);
    } catch {
      // keep the default
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const choose = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      // private mode: lasts until reload
    }
  };
  return [value, choose] as const;
}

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
  const [sort, setSort] = useStoredChoice<SortOrder>(
    "orbit:ai-posts:sort",
    SORT_OPTIONS.map((o) => o.value),
    "newest",
  );
  const [pageSize, setPageSize] = useStoredChoice<PageSize>(
    "orbit:ai-posts:page-size",
    PAGE_SIZES,
    10,
  );
  const [page, setPage] = useState(1);

  // A new filter, order or page size starts again from the first page.
  useEffect(() => setPage(1), [filter, sort, pageSize]);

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

  const view = useMemo(() => {
    const filtered =
      filter === "all"
        ? posts
        : posts.filter(
            (p) => p.status === filter || (filter === "scheduled" && p.status === "publishing"),
          );
    return paginate(sortPosts(filtered, sort), pageSize, page);
  }, [posts, filter, sort, pageSize, page]);

  return (
    <Card
      className={cn(
        "flex min-h-[400px] flex-col",
        inPanel && "h-full min-h-0 rounded-none border-0 shadow-none",
      )}
    >
      {/* Title, status filters and order */}
      <div className={cn("flex flex-wrap items-center gap-3 border-b p-4", inPanel && "pr-12")}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ListTodo className="h-4 w-4 text-primary" /> Post queue
        </div>
        <div className="flex flex-wrap gap-1">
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
        <div className="ml-auto flex items-center gap-2">
          <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
          <Select value={sort} onValueChange={(v) => setSort(v as SortOrder)}>
            <SelectTrigger className="h-8 w-[220px] text-xs" aria-label="Sort posts">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-xs">
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : view.total === 0 ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-2 p-10 text-center">
            <CalendarClock className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">
              {filter === "all"
                ? "No posts yet"
                : `No ${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()}`}
            </p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {filter === "all"
                ? "Create a post with the AI, then press “Add to queue” on one you like."
                : "Posts show up here as they move through the queue."}
            </p>
          </div>
        ) : (
          <>
            {/* Wide screens: a table */}
            <Table className="hidden md:table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-24 pl-4">Image</TableHead>
                  <TableHead>Post</TableHead>
                  <TableHead className="w-40">Status</TableHead>
                  <TableHead className="w-48 pr-4">
                    {sort === "recently-posted" ? "Posted" : "Scheduled"}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.items.map((post) => (
                  <TableRow key={post.id} className="align-top">
                    <TableCell className="pl-4">
                      <Thumb post={post} onOpen={actions.openImage} />
                    </TableCell>
                    <TableCell className="min-w-0">
                      <PostBody
                        post={post}
                        targets={targets}
                        busy={busyId === post.id}
                        actions={actions}
                      />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={post.status} />
                    </TableCell>
                    <TableCell className="pr-4">
                      <When post={post} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {/* Phones: cards */}
            <ul className="divide-y md:hidden">
              {view.items.map((post) => (
                <li key={post.id} className="flex gap-3 p-4">
                  <Thumb post={post} onOpen={actions.openImage} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <StatusBadge status={post.status} />
                      <When post={post} inline />
                    </div>
                    <PostBody
                      post={post}
                      targets={targets}
                      busy={busyId === post.id}
                      actions={actions}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* Paging */}
      {!loading && view.total > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            Rows per page
            <Select
              value={String(pageSize)}
              onValueChange={(v) => setPageSize(v === "all" ? "all" : (Number(v) as PageSize))}
            >
              <SelectTrigger className="h-8 w-[76px] text-xs" aria-label="Rows per page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((s) => (
                  <SelectItem key={s} value={String(s)} className="text-xs">
                    {s === "all" ? "All" : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="tabular-nums">
            {view.from}–{view.to} of {view.total}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={view.page <= 1}
              onClick={() => setPage(view.page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 tabular-nums">
              Page {view.page} of {view.pageCount}
            </span>
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={view.page >= view.pageCount}
              onClick={() => setPage(view.page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function StatusBadge({ status }: { status: PostStatus }) {
  return (
    <Badge className={cn("gap-1 whitespace-nowrap text-[11px] font-medium", STATUS_STYLES[status])}>
      {status === "publishing" && <Loader2 className="h-3 w-3 animate-spin" />}
      {status === "posted" && <CheckCircle2 className="h-3 w-3" />}
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** When the post goes (or went) out, with how far away that is. */
function When({ post, inline = false }: { post: AiPost; inline?: boolean }) {
  const at = post.status === "posted" ? post.published_at : post.scheduled_at;
  const soon = post.status === "scheduled" ? relativeWhen(post.scheduled_at) : null;
  if (inline) {
    return (
      <span className="text-xs text-muted-foreground">
        {formatWhen(at)}
        {soon && ` · ${soon}`}
      </span>
    );
  }
  return (
    <div className="text-xs">
      <div className="font-medium text-foreground">{formatWhen(at)}</div>
      {soon && <div className="mt-0.5 text-muted-foreground">{soon}</div>}
    </div>
  );
}

function Thumb({ post, onOpen }: { post: AiPost; onOpen: (url: string) => void }) {
  return post.image_url ? (
    <button
      type="button"
      onClick={() => onOpen(post.image_url!)}
      className="h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-muted"
      aria-label="View image"
    >
      <img src={post.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
    </button>
  ) : (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
      <ImageOff className="h-5 w-5" />
    </div>
  );
}

/** "Shop · Facebook" when a post went to several Pages; just the platform
 *  when it went to one. */
function resultLabel(key: string, name: string | undefined, multiPage: boolean): string {
  const platform = PLATFORM_LABELS[key.split(":").pop() as Platform] ?? key;
  return multiPage && name ? `${name} · ${platform}` : platform;
}

/** The text, where it goes, what happened, and every action — the same in
 *  the table and in the phone cards. */
function PostBody({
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

  return (
    <div className="min-w-0">
      <p
        className={cn("line-clamp-2 text-sm", editable && "cursor-pointer")}
        onClick={editable ? () => actions.edit(post) : undefined}
      >
        {/* One flowing preview; the full layout shows in Edit. */}
        {post.caption.replace(/\s*\n+\s*/g, " ")}
      </p>

      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          {post.platforms.map((p) => (
            <PlatformIcon key={p} platform={p} className="h-3.5 w-3.5" />
          ))}
        </span>
        {post.page_ids.length > 0 && (
          <span
            className="max-w-[220px] truncate font-medium text-foreground/80"
            title={pageNames.join(", ")}
          >
            {multiPage ? `${post.page_ids.length} Pages` : pageNames[0]}
          </span>
        )}
      </div>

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

      {/* Every action sits under the text, most important first. */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {post.status === "draft" && (
          <Button
            size="sm"
            className="h-7 gap-1 text-xs"
            disabled={busy}
            onClick={() => (post.scheduled_at ? actions.approve(post, false) : actions.edit(post))}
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
        {(post.status === "draft" || post.status === "scheduled") && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            disabled={busy}
            onClick={() => actions.approve(post, true)}
          >
            <Send className="h-3.5 w-3.5" /> Approve & post now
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
        {post.status === "scheduled" && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            disabled={busy}
            onClick={() => actions.unapprove(post)}
          >
            <Undo2 className="h-3.5 w-3.5" /> Move back to draft
          </Button>
        )}
        {post.image_url && (
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" asChild>
            <a href={post.image_url} download={downloadName(post.image_url)}>
              <Download className="h-3.5 w-3.5" /> Download image
            </a>
          </Button>
        )}
        {post.status !== "publishing" && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => actions.remove(post)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        )}
      </div>
    </div>
  );
}
