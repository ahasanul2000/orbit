// [POST-ANALYTICS · Ahasanul] Reach, views, likes, comments and shares for the
// latest posts on each connected Page and its Instagram account, asked of Meta
// when the Analytics tab opens. Nothing is stored: Meta keeps the numbers.
//
// Likes, comments and shares come with the post (pages_read_engagement /
// instagram_basic, which connections already have). Reach and views come from
// the insights endpoint, which needs read_insights (Facebook) or
// instagram_manage_insights (Instagram). Without those the posts still show,
// with reach marked as needing the permission.
//
// Meta renames insight metrics now and then (post_impressions became
// post_media_view, Instagram impressions became views), so each lookup tries
// the current names first and falls back to the older ones.

import { listPosts } from "./ai-posts.server";
import { targetsFor, type TargetCredentials } from "./targets.server";
import type { InsightsState, PostAnalytics, PostStats, SourceProblem } from "./analytics";
import type { Platform } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

/** Latest posts read per Page and platform. */
export const RECENT_LIMIT = 25;

type GraphError = { message?: string; code?: number };
type GraphResult<T> = { ok: boolean; body: T & { error?: GraphError } };

async function graphGet<T>(path: string, token: string): Promise<GraphResult<T>> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${GRAPH}${path}${sep}access_token=${encodeURIComponent(token)}`);
  const body = (await res.json().catch(() => ({}))) as T & { error?: GraphError };
  return { ok: res.ok && !body?.error, body };
}

function isPermissionError(error: GraphError | undefined): boolean {
  const code = error?.code;
  return code === 10 || code === 190 || (code !== undefined && code >= 200 && code < 300);
}

function readProblem(error: GraphError | undefined, platform: Platform): string {
  if (error?.code === 190)
    return "The connection has expired. Reconnect it in Settings → Integrations.";
  if (isPermissionError(error)) {
    return platform === "facebook"
      ? "Orbit isn't allowed to read this Page's posts. Reconnect Messenger in Settings → Integrations."
      : "Orbit isn't allowed to read this Instagram account's posts. Reconnect Instagram in Settings → Integrations.";
  }
  return error?.message ? `Meta said: ${error.message}` : "Meta couldn't be reached.";
}

/* ------------------------------------------------------------------ */
/*  Insights                                                           */
/* ------------------------------------------------------------------ */

type InsightsBody = {
  data?: Array<{
    name: string;
    values?: Array<{ value?: unknown }>;
    total_value?: { value?: unknown };
  }>;
};

/** Metric names to try, newest first. Each set is asked in one request; a set
 *  Meta rejects as unknown moves on to the next. */
const FACEBOOK_METRICS = [
  ["post_total_media_view_unique", "post_media_view"],
  ["post_impressions_unique", "post_impressions"],
];
const INSTAGRAM_METRICS = [
  ["reach", "views", "shares"],
  ["reach", "impressions", "shares"],
  ["reach"],
];

const REACH_NAMES = ["post_total_media_view_unique", "post_impressions_unique", "reach"];
const VIEW_NAMES = ["post_media_view", "post_impressions", "views", "impressions"];

export async function fetchInsights(
  id: string,
  token: string,
  metricSets: string[][],
): Promise<{ values: Record<string, number>; state: InsightsState; reason: string | null }> {
  let reason: string | null = null;
  for (const metrics of metricSets) {
    const r = await graphGet<InsightsBody>(`/${id}/insights?metric=${metrics.join(",")}`, token);
    if (r.ok) {
      const values: Record<string, number> = {};
      for (const row of r.body.data ?? []) {
        const raw = row.values?.[0]?.value ?? row.total_value?.value;
        if (typeof raw === "number") values[row.name] = raw;
      }
      if (Object.keys(values).length > 0) return { values, state: "ok", reason: null };
      // Answered, but with none of these metrics: older names may still work.
      reason = "Meta answered without any reach or view numbers for this post.";
      continue;
    }
    const error = r.body.error;
    reason = error?.message
      ? `${error.message}${error.code ? ` (code ${error.code})` : ""}`
      : "Meta couldn't be reached.";
    // Meta sometimes reports a missing permission as a plain "invalid
    // parameter" (100), naming the permission only in the message.
    if (
      isPermissionError(error) ||
      /permission|read_insights|manage_insights/i.test(error?.message ?? "")
    ) {
      return { values: {}, state: "no_permission", reason };
    }
    // 100 is "invalid parameter", which an unknown metric name gives.
    if (error?.code !== 100) break;
  }
  return { values: {}, state: "unavailable", reason };
}

function firstOf(values: Record<string, number>, names: string[]): number | null {
  for (const name of names) if (name in values) return values[name];
  return null;
}

/* ------------------------------------------------------------------ */
/*  Facebook                                                           */
/* ------------------------------------------------------------------ */

type FacebookPost = {
  id: string;
  message?: string;
  story?: string;
  created_time: string;
  full_picture?: string;
  permalink_url?: string;
  shares?: { count?: number };
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
};

const FACEBOOK_FIELDS = [
  "id",
  "message",
  "story",
  "created_time",
  "full_picture",
  "permalink_url",
  "shares",
  "reactions.summary(total_count).limit(0)",
  "comments.summary(total_count).limit(0)",
].join(",");

async function facebookPosts(
  target: TargetCredentials,
  aiIds: Set<string>,
): Promise<{ posts: PostStats[]; problem?: string }> {
  const token = target.page_token!;
  const list = await graphGet<{ data?: FacebookPost[] }>(
    `/${target.page_id}/posts?fields=${FACEBOOK_FIELDS}&limit=${RECENT_LIMIT}`,
    token,
  );
  if (!list.ok) return { posts: [], problem: readProblem(list.body.error, "facebook") };

  const raw = list.body.data ?? [];
  // An AI post older than the latest few is still worth showing.
  const missing = [...aiIds].filter(
    (id) => id.startsWith(`${target.page_id}_`) && !raw.some((p) => p.id === id),
  );
  const older = await mapLimited(missing.slice(0, RECENT_LIMIT), (id) =>
    graphGet<FacebookPost>(`/${id}?fields=${FACEBOOK_FIELDS}`, token),
  );
  for (const r of older) if (r.ok && r.body.id) raw.push(r.body);

  const posts = await mapLimited(raw, async (p): Promise<PostStats> => {
    const { values, state, reason } = await fetchInsights(p.id, token, FACEBOOK_METRICS);
    return {
      id: p.id,
      platform: "facebook",
      page_id: target.page_id,
      page_name: target.page_name,
      text: p.message ?? p.story ?? "",
      image: p.full_picture ?? null,
      url: p.permalink_url ?? `https://www.facebook.com/${p.id}`,
      created_at: p.created_time,
      from_ai: aiIds.has(p.id),
      reach: firstOf(values, REACH_NAMES),
      views: firstOf(values, VIEW_NAMES),
      reactions: p.reactions?.summary?.total_count ?? null,
      comments: p.comments?.summary?.total_count ?? null,
      shares: p.shares?.count ?? 0,
      insights: state,
      insights_reason: reason,
    };
  });
  return { posts };
}

/* ------------------------------------------------------------------ */
/*  Instagram                                                          */
/* ------------------------------------------------------------------ */

type InstagramMedia = {
  id: string;
  caption?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
};

const INSTAGRAM_FIELDS =
  "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";

async function instagramPosts(
  target: TargetCredentials,
  aiIds: Set<string>,
): Promise<{ posts: PostStats[]; problem?: string }> {
  const token = target.ig_token!;
  const igId = target.ig_business_id!;
  const list = await graphGet<{ data?: InstagramMedia[] }>(
    `/${igId}/media?fields=${INSTAGRAM_FIELDS}&limit=${RECENT_LIMIT}`,
    token,
  );
  if (!list.ok) return { posts: [], problem: readProblem(list.body.error, "instagram") };

  const posts = await mapLimited(list.body.data ?? [], async (m): Promise<PostStats> => {
    const { values, state, reason } = await fetchInsights(m.id, token, INSTAGRAM_METRICS);
    return {
      id: m.id,
      platform: "instagram",
      page_id: target.page_id,
      page_name: target.page_name,
      text: m.caption ?? "",
      image: m.media_type === "VIDEO" ? (m.thumbnail_url ?? null) : (m.media_url ?? null),
      url: m.permalink ?? null,
      created_at: m.timestamp,
      from_ai: aiIds.has(m.id),
      reach: firstOf(values, REACH_NAMES),
      views: firstOf(values, VIEW_NAMES),
      reactions: m.like_count ?? null,
      comments: m.comments_count ?? null,
      shares: values.shares ?? null,
      insights: state,
      insights_reason: reason,
    };
  });
  return { posts };
}

/* ------------------------------------------------------------------ */
/*  All together                                                       */
/* ------------------------------------------------------------------ */

/** Runs at most `limit` requests at once, keeping Meta's rate limit happy. */
async function mapLimited<T, R>(items: T[], fn: (item: T) => Promise<R>, limit = 6): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** Ids Meta gave back when AI Posts published, for the "AI" badge. */
async function aiPublishedIds(workspaceId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const post of await listPosts(workspaceId)) {
    for (const r of Object.values(post.results ?? {})) if (r?.ok && r.id) ids.add(r.id);
  }
  return ids;
}

export async function postAnalytics(
  workspaceId: string,
  pageIds: string[],
): Promise<PostAnalytics> {
  const [pages, aiIds] = await Promise.all([
    targetsFor(workspaceId, pageIds),
    aiPublishedIds(workspaceId),
  ]);
  const posts: PostStats[] = [];
  const problems: SourceProblem[] = [];

  await Promise.all(
    pages.map(async ({ pageId, target }) => {
      if (!target) return;
      const jobs: Array<Promise<void>> = [];
      const run = (
        platform: Platform,
        read: () => Promise<{ posts: PostStats[]; problem?: string }>,
      ) =>
        jobs.push(
          read()
            .then((r) => {
              posts.push(...r.posts);
              if (r.problem) problems.push({ page_id: pageId, platform, message: r.problem });
            })
            .catch((error) => {
              console.error("[ai-posts] analytics failed", pageId, platform, error);
              problems.push({ page_id: pageId, platform, message: "Meta couldn't be reached." });
            }),
        );
      if (target.page_token) run("facebook", () => facebookPosts(target, aiIds));
      if (target.ig_business_id && target.ig_token)
        run("instagram", () => instagramPosts(target, aiIds));
      await Promise.all(jobs);
    }),
  );

  posts.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return { posts, problems, fetched_at: new Date().toISOString() };
}
