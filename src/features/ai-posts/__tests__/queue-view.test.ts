import { describe, expect, it } from "vitest";

import { paginate, sortPosts } from "../queue-view";
import type { AiPost } from "../types";

const post = (
  id: string,
  created: string,
  scheduled: string | null,
  published: string | null = null,
) =>
  ({
    id,
    created_at: created,
    scheduled_at: scheduled,
    published_at: published,
  }) as AiPost;

const posts = [
  post("a", "2026-09-01T00:00:00Z", "2026-10-05T00:00:00Z"),
  post("b", "2026-09-03T00:00:00Z", null),
  post("c", "2026-09-02T00:00:00Z", "2026-10-01T00:00:00Z", "2026-10-01T00:05:00Z"),
];
const ids = (list: AiPost[]) => list.map((p) => p.id);

describe("sortPosts", () => {
  it("orders by when the post was made", () => {
    expect(ids(sortPosts(posts, "newest"))).toEqual(["b", "c", "a"]);
    expect(ids(sortPosts(posts, "oldest"))).toEqual(["a", "c", "b"]);
  });

  it("orders by schedule, posts without a time last either way", () => {
    expect(ids(sortPosts(posts, "schedule-soonest"))).toEqual(["c", "a", "b"]);
    expect(ids(sortPosts(posts, "schedule-latest"))).toEqual(["a", "c", "b"]);
  });

  it("puts what went out most recently first", () => {
    expect(ids(sortPosts(posts, "recently-posted"))[0]).toBe("c");
  });

  it("doesn't change the list it was given", () => {
    const before = ids(posts);
    sortPosts(posts, "oldest");
    expect(ids(posts)).toEqual(before);
  });
});

describe("paginate", () => {
  const items = Array.from({ length: 23 }, (_, i) => i + 1);

  it("slices a page and says where it is", () => {
    const p = paginate(items, 10, 2);
    expect(p.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(p).toMatchObject({ page: 2, pageCount: 3, from: 11, to: 20, total: 23 });
    expect(paginate(items, 10, 3).items).toEqual([21, 22, 23]);
  });

  it("clamps a page that no longer exists", () => {
    expect(paginate(items, 20, 9)).toMatchObject({ page: 2, from: 21, to: 23 });
    expect(paginate(items, 10, 0).page).toBe(1);
  });

  it("shows everything for All, and handles an empty list", () => {
    expect(paginate(items, "all", 3)).toMatchObject({ page: 1, pageCount: 1, from: 1, to: 23 });
    expect(paginate([], 10, 1)).toMatchObject({ from: 0, to: 0, total: 0, pageCount: 1 });
  });
});
