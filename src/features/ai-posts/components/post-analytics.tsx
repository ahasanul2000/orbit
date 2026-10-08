// [POST-ANALYTICS · Ahasanul] The Analytics tab: reach and engagement of the
// latest live posts on the picked Pages, with AI Posts' own posts marked.
import { useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BarChart3,
  ExternalLink,
  ImageOff,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { missingReachReasons, totalsOf, type PostStats } from "../analytics";
import { usePostAnalytics } from "../hooks";
import { PLATFORM_LABELS, type Platform, type PostTarget } from "../types";
import { formatWhen, relativeWhen } from "./format";
import { PlatformIcon } from "./platform-icon";

type PlatformFilter = "all" | Platform;

const number = new Intl.NumberFormat("en");

function show(n: number | null): string {
  return n === null ? "—" : number.format(n);
}

export function PostAnalytics({
  pageIds,
  targets,
  active,
}: {
  pageIds: string[];
  targets: PostTarget[];
  /** Only asks Meta while the tab is open. */
  active: boolean;
}) {
  const { data, isLoading, isFetching, error, refetch } = usePostAnalytics(pageIds, active);
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [aiOnly, setAiOnly] = useState(false);

  const posts = useMemo(
    () =>
      (data?.posts ?? []).filter(
        (p) => (platform === "all" || p.platform === platform) && (!aiOnly || p.from_ai),
      ),
    [data, platform, aiOnly],
  );
  const totals = totalsOf(posts);
  const needsInsights = posts.some((p) => p.insights === "no_permission");
  const otherReasons = missingReachReasons(posts);
  const pageName = (id: string) => targets.find((t) => t.page_id === id)?.page_name ?? id;

  if (targets.length === 0) {
    return (
      <Card className="flex min-h-[300px] flex-col items-center justify-center gap-2 p-10 text-center">
        <BarChart3 className="h-8 w-8 text-muted-foreground" />
        <p className="font-medium">No Page connected</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          Connect a Facebook Page in Settings → Integrations to see how its posts are doing.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {/* Filters and refresh */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {(["all", "facebook", "instagram"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPlatform(key)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                platform === key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {key === "all" ? "All" : PLATFORM_LABELS[key]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAiOnly((v) => !v)}
          aria-pressed={aiOnly}
          className={cn(
            "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            aiOnly ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
          )}
        >
          <Sparkles className="h-3.5 w-3.5" /> AI posts only
        </button>
        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          {data && !isFetching && <span>Updated {relativeWhen(data.fetched_at)}</span>}
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            {isFetching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <Notice>
          {error instanceof Error ? error.message : "Couldn't load the numbers. Try Refresh."}
        </Notice>
      )}
      {data?.problems.map((p) => (
        <Notice key={`${p.page_id}:${p.platform}`}>
          {pageName(p.page_id)} · {PLATFORM_LABELS[p.platform]}: {p.message}
        </Notice>
      ))}
      {needsInsights && (
        <Notice>
          Reach and views need Meta's insights permission. Likes, comments and shares are shown
          meanwhile. Reconnect the Page in Settings → Integrations once the permission is enabled.
        </Notice>
      )}
      {otherReasons.length > 0 && (
        <Notice>
          Meta didn't give reach and views for some posts. Meta said:{" "}
          {otherReasons.map((r, i) => (
            <span key={r}>
              {i > 0 && " · "}“{r}”
            </span>
          ))}
        </Notice>
      )}

      {/* Totals for what's shown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat
          label="Reach"
          value={totals.reach}
          hint="People who saw these posts"
          loading={isLoading}
        />
        <Stat
          label="Views"
          value={totals.views}
          hint="Times shown, repeats counted"
          loading={isLoading}
        />
        <Stat
          label="Likes"
          value={totals.reactions}
          hint="Likes and reactions"
          loading={isLoading}
        />
        <Stat label="Comments" value={totals.comments} loading={isLoading} />
        <Stat label="Shares" value={totals.shares} loading={isLoading} />
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b p-4 text-sm font-semibold">
          <BarChart3 className="h-4 w-4 text-primary" /> Posts
          {!isLoading && (
            <span className="font-normal text-muted-foreground">{number.format(totals.posts)}</span>
          )}
        </div>
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 p-10 text-center">
            <BarChart3 className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">{aiOnly ? "No AI posts live yet" : "No posts found"}</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {aiOnly
                ? "Once a post from the queue is published, its numbers show up here."
                : "Posts published on the picked Pages show up here."}
            </p>
          </div>
        ) : (
          <>
            {/* Wide screens: a table */}
            <Table className="hidden md:table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Post</TableHead>
                  <TableHead className="w-24 text-right">Reach</TableHead>
                  <TableHead className="w-24 text-right">Views</TableHead>
                  <TableHead className="w-20 text-right">Likes</TableHead>
                  <TableHead className="w-24 text-right">Comments</TableHead>
                  <TableHead className="w-20 pr-4 text-right">Shares</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {posts.map((p) => (
                  <TableRow key={`${p.platform}:${p.id}`}>
                    <TableCell className="pl-4">
                      <PostCell post={p} />
                    </TableCell>
                    <Num value={p.reach} post={p} />
                    <Num value={p.views} post={p} />
                    <Num value={p.reactions} />
                    <Num value={p.comments} />
                    <Num value={p.shares} className="pr-4" />
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {/* Phones: cards */}
            <ul className="divide-y md:hidden">
              {posts.map((p) => (
                <li key={`${p.platform}:${p.id}`} className="space-y-2 p-4">
                  <PostCell post={p} />
                  <dl className="grid grid-cols-5 gap-1 text-center text-xs">
                    {(
                      [
                        ["Reach", p.reach],
                        ["Views", p.views],
                        ["Likes", p.reactions],
                        ["Comments", p.comments],
                        ["Shares", p.shares],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-semibold tabular-nums">{show(value)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
      <span>{children}</span>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  loading,
}: {
  label: string;
  value: number | null;
  hint?: string;
  loading: boolean;
}) {
  return (
    <Card className="p-4" title={hint}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {loading ? (
        <div className="mt-2 h-7 w-16 animate-pulse rounded bg-muted" />
      ) : (
        <p className="mt-1 text-2xl font-semibold tabular-nums">{show(value)}</p>
      )}
    </Card>
  );
}

function Num({
  value,
  post,
  className,
}: {
  value: number | null;
  /** Given for reach and views, so a missing number can say why. */
  post?: PostStats;
  className?: string;
}) {
  const why =
    value !== null
      ? undefined
      : post?.insights === "no_permission"
        ? "Needs Meta's insights permission"
        : (post?.insights_reason ?? "Meta didn't give this number");
  return (
    <TableCell
      className={cn(
        "text-right tabular-nums",
        value === null && "text-muted-foreground",
        className,
      )}
    >
      <span title={why}>{show(value)}</span>
    </TableCell>
  );
}

function PostCell({ post }: { post: PostStats }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      {post.image ? (
        <img
          src={post.image}
          alt=""
          loading="lazy"
          className="h-12 w-12 shrink-0 rounded-md border object-cover"
        />
      ) : (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border bg-muted">
          <ImageOff className="h-4 w-4 text-muted-foreground" />
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-sm">
          {post.text || <span className="text-muted-foreground">No text</span>}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <PlatformIcon platform={post.platform} className="h-3.5 w-3.5" />
          {post.page_name && <span>{post.page_name}</span>}
          <span>{formatWhen(post.created_at)}</span>
          {post.from_ai && (
            <Badge className="gap-1 border-transparent bg-primary/10 px-1.5 py-0 text-[11px] text-primary">
              <Sparkles className="h-3 w-3" /> AI
            </Badge>
          )}
          {post.url && (
            <a
              href={post.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-primary hover:underline"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
