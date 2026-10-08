// [POST-ANALYTICS · Ahasanul] Shapes for the Analytics tab, shared by the
// server code that asks Meta and the page that shows it. Safe for the browser.

import type { Platform } from "./types";

/** Why a number is missing, so the page can say what would fix it. */
export type InsightsState = "ok" | "no_permission" | "unavailable";

/** One live post on a Page or its Instagram account, with what Meta knows. */
export type PostStats = {
  /** Facebook post id or Instagram media id. */
  id: string;
  platform: Platform;
  page_id: string;
  page_name: string | null;
  text: string;
  image: string | null;
  url: string | null;
  created_at: string;
  /** Published from AI Posts, matched by the id Meta gave back. */
  from_ai: boolean;
  /** Distinct people who saw it. Needs the insights permission. */
  reach: number | null;
  /** Times it was shown or played, counting repeat views. */
  views: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  insights: InsightsState;
  /** What Meta said when reach and views didn't come back, as it said it. */
  insights_reason: string | null;
};

/** A Page or account that couldn't be read at all, and why. */
export type SourceProblem = { page_id: string; platform: Platform; message: string };

export type PostAnalytics = {
  posts: PostStats[];
  problems: SourceProblem[];
  fetched_at: string;
};

export type AnalyticsTotals = {
  posts: number;
  reach: number | null;
  views: number | null;
  reactions: number;
  comments: number;
  shares: number;
};

/** Adds up a list of posts. Reach and views stay null when no post has them,
 *  so the page shows "—" rather than a misleading 0. */
export function totalsOf(posts: PostStats[]): AnalyticsTotals {
  const sum = (pick: (p: PostStats) => number | null) => {
    const known = posts.map(pick).filter((n): n is number => n !== null);
    return known.length ? known.reduce((a, b) => a + b, 0) : null;
  };
  return {
    posts: posts.length,
    reach: sum((p) => p.reach),
    views: sum((p) => p.views),
    reactions: sum((p) => p.reactions) ?? 0,
    comments: sum((p) => p.comments) ?? 0,
    shares: sum((p) => p.shares) ?? 0,
  };
}

/** Likes, comments and shares together. */
export function engagementOf(p: PostStats): number {
  return (p.reactions ?? 0) + (p.comments ?? 0) + (p.shares ?? 0);
}

/** Why reach is missing, once per distinct reason, for the note above the
 *  table. Permission problems have their own note, so they're left out. */
export function missingReachReasons(posts: PostStats[]): string[] {
  const reasons = posts
    .filter((p) => p.insights === "unavailable" && p.insights_reason)
    .map((p) => p.insights_reason as string);
  return [...new Set(reasons)].slice(0, 3);
}
