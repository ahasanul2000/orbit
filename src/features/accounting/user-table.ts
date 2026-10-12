// [ACCOUNTING · Ahasanul] Searching, sorting and paging the Accounting user
// list. Pure, so it can be tested without a page.

import type { UserUsage } from "./types";

export const USER_SORT_KEYS = [
  "name",
  "calls",
  "input_tokens",
  "output_tokens",
  "cost_usd",
] as const;
export type UserSortKey = (typeof USER_SORT_KEYS)[number];
export type SortDirection = "asc" | "desc";

export const USER_PAGE_SIZES = [10, 25, 50, 100] as const;
export type UserPageSize = (typeof USER_PAGE_SIZES)[number];

const NOT_ASSIGNED = "Not assigned";

/** The name the list shows and sorts by. */
export function displayName(u: UserUsage): string {
  if (!u.user_id) return NOT_ASSIGNED;
  return u.name ?? u.email ?? u.user_id;
}

/** Matches name or email, ignoring case; every word must match. */
export function searchUsers(users: UserUsage[], query: string): UserUsage[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return users;
  return users.filter((u) => {
    const haystack = `${displayName(u)} ${u.email ?? ""}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}

export function sortUsers(
  users: UserUsage[],
  key: UserSortKey,
  direction: SortDirection,
): UserUsage[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...users].sort((a, b) => {
    const primary =
      key === "name"
        ? displayName(a).localeCompare(displayName(b), undefined, { sensitivity: "base" })
        : a[key] - b[key];
    // Ties fall back to the biggest spend, then the name, so the order is stable.
    return (
      primary * sign ||
      b.cost_usd - a.cost_usd ||
      displayName(a).localeCompare(displayName(b), undefined, { sensitivity: "base" })
    );
  });
}

export type UserPage = {
  items: UserUsage[];
  page: number;
  pageCount: number;
  total: number;
  /** 1-based positions of the first and last row shown, 0 when empty. */
  from: number;
  to: number;
};

export function paginateUsers(users: UserUsage[], size: number, page: number): UserPage {
  const total = users.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * size;
  const items = users.slice(start, start + size);
  return {
    items,
    page: current,
    pageCount,
    total,
    from: total ? start + 1 : 0,
    to: start + items.length,
  };
}

/** Clicking a column: the same column flips direction; a new one starts with
 *  the order people usually want (names A→Z, numbers biggest first). */
export function nextSort(
  current: { key: UserSortKey; direction: SortDirection },
  clicked: UserSortKey,
): { key: UserSortKey; direction: SortDirection } {
  if (current.key === clicked) {
    return { key: clicked, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key: clicked, direction: clicked === "name" ? "asc" : "desc" };
}
