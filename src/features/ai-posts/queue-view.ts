// Ordering and paging the post queue. Pure, so it can be tested without a page.

import type { AiPost } from "./types";

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "schedule-soonest", label: "Schedule date · soonest first" },
  { value: "schedule-latest", label: "Schedule date · latest first" },
  { value: "recently-posted", label: "Recently posted" },
] as const;
export type SortOrder = (typeof SORT_OPTIONS)[number]["value"];

export const PAGE_SIZES = [10, 20, 50, "all"] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

const time = (iso: string | null) => (iso ? new Date(iso).getTime() : null);

/** Compares two optional times so that missing ones always sink to the end. */
function byTime(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a - b) * direction;
}

export function sortPosts(posts: AiPost[], order: SortOrder): AiPost[] {
  const sorted = [...posts];
  const created = (p: AiPost) => time(p.created_at);
  sorted.sort((a, b) => {
    switch (order) {
      case "oldest":
        return byTime(created(a), created(b), 1);
      case "schedule-soonest":
        return (
          byTime(time(a.scheduled_at), time(b.scheduled_at), 1) ||
          byTime(created(a), created(b), -1)
        );
      case "schedule-latest":
        return (
          byTime(time(a.scheduled_at), time(b.scheduled_at), -1) ||
          byTime(created(a), created(b), -1)
        );
      case "recently-posted":
        return (
          byTime(time(a.published_at), time(b.published_at), -1) ||
          byTime(created(a), created(b), -1)
        );
      case "newest":
      default:
        return byTime(created(a), created(b), -1);
    }
  });
  return sorted;
}

export type Page<T> = {
  items: T[];
  page: number;
  pageCount: number;
  from: number;
  to: number;
  total: number;
};

/** One page of items. The page number is clamped, so shrinking the list never
 *  leaves the user on an empty page. */
export function paginate<T>(items: T[], size: PageSize, page: number): Page<T> {
  const total = items.length;
  if (size === "all" || total === 0) {
    return { items, page: 1, pageCount: 1, from: total ? 1 : 0, to: total, total };
  }
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * size;
  const slice = items.slice(start, start + size);
  return {
    items: slice,
    page: current,
    pageCount,
    from: start + 1,
    to: start + slice.length,
    total,
  };
}
