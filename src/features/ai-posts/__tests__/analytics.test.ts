// [POST-ANALYTICS · Ahasanul] Analytics against a fake Meta: nothing here
// reaches the network or a database.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../ai-posts.server", () => ({
  listPosts: vi.fn(async () => [
    {
      results: {
        "111:facebook": { ok: true, id: "111_2" },
        "111:instagram": { ok: true, id: "ig-9" },
      },
    },
    { results: { "111:facebook": { ok: false, error: "nope" } } },
  ]),
}));
vi.mock("../targets.server", () => ({
  targetsFor: vi.fn(async () => [
    {
      pageId: "111",
      target: {
        page_id: "111",
        page_name: "Test Page",
        page_token: "page-token",
        ig_business_id: "ig-1",
        ig_token: "ig-token",
      },
    },
  ]),
}));

import { engagementOf, totalsOf, type PostStats } from "../analytics";
import { findInsightsPlan, postAnalytics, readInsights } from "../analytics.server";

type Reply = { status?: number; body: unknown };

/** Answers Graph requests by matching the path; unknown paths fail loudly. */
function fakeGraph(routes: Array<[RegExp, Reply]>) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const path = new URL(url).pathname + new URL(url).search;
      calls.push(path);
      const hit = routes.find(([re]) => re.test(path));
      if (!hit) throw new Error(`unexpected Graph call: ${path}`);
      const [, reply] = hit;
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
    }),
  );
  return calls;
}

const unknownMetric = {
  status: 400,
  body: { error: { code: 100, message: "(#100) The value must be a valid insights metric" } },
};
const noPermission = { status: 403, body: { error: { code: 10, message: "needs read_insights" } } };

/** An insights answer with these metric values. */
const numbers = (values: Record<string, number>) => ({
  body: { data: Object.entries(values).map(([name, value]) => ({ name, values: [{ value }] })) },
});

const FB_NAMES = {
  reach: ["post_total_media_view_unique", "post_impressions_unique"],
  views: ["post_media_view", "post_impressions"],
};

afterEach(() => vi.unstubAllGlobals());

describe("findInsightsPlan", () => {
  it("asks each metric alone and finds the version that knows it", async () => {
    // Only v24.0 knows the new names; one unknown name no longer sinks the rest.
    const calls = fakeGraph([
      [
        /^\/v24\.0\/p1\/insights\?metric=post_total_media_view_unique&/,
        numbers({ post_total_media_view_unique: 1 }),
      ],
      [/^\/v24\.0\/p1\/insights\?metric=post_media_view&/, numbers({ post_media_view: 1 })],
      [/insights/, unknownMetric],
    ]);
    const plan = await findInsightsPlan("p1", "t", FB_NAMES);
    expect(plan).toEqual({
      found: [
        { measure: "reach", metric: "post_total_media_view_unique", version: "v24.0" },
        { measure: "views", metric: "post_media_view", version: "v24.0" },
      ],
      state: "ok",
      reason: null,
    });
    expect(calls).toHaveLength(2);
  });

  it("falls back to an older name on an older version", async () => {
    fakeGraph([
      [
        /^\/v21\.0\/p1\/insights\?metric=post_impressions_unique&/,
        numbers({ post_impressions_unique: 1 }),
      ],
      [/insights/, unknownMetric],
    ]);
    const plan = await findInsightsPlan("p1", "t", FB_NAMES);
    expect(plan.found).toEqual([
      { measure: "reach", metric: "post_impressions_unique", version: "v21.0" },
    ]);
  });

  it("passes on Meta's words when no name works anywhere", async () => {
    fakeGraph([[/insights/, unknownMetric]]);
    expect(await findInsightsPlan("p1", "t", FB_NAMES)).toEqual({
      found: [],
      state: "unavailable",
      reason: "(#100) The value must be a valid insights metric (code 100)",
    });
  });

  it("stops at a permission error, even one Meta words as code 100", async () => {
    const calls = fakeGraph([[/insights/, noPermission]]);
    expect((await findInsightsPlan("p1", "t", FB_NAMES)).state).toBe("no_permission");
    expect(calls).toHaveLength(1);

    fakeGraph([
      [
        /insights/,
        { status: 400, body: { error: { code: 100, message: "Requires read_insights" } } },
      ],
    ]);
    expect((await findInsightsPlan("p1", "t", FB_NAMES)).state).toBe("no_permission");
  });
});

describe("readInsights", () => {
  it("asks the found names together and reads Instagram's total_value shape", async () => {
    const calls = fakeGraph([
      [
        /^\/v24\.0\/m1\/insights\?metric=reach,shares&/,
        {
          body: {
            data: [
              { name: "reach", total_value: { value: 77 } },
              { name: "shares", values: [{ value: 2 }] },
            ],
          },
        },
      ],
    ]);
    const r = await readInsights("m1", "t", {
      found: [
        { measure: "reach", metric: "reach", version: "v24.0" },
        { measure: "shares", metric: "shares", version: "v24.0" },
      ],
      state: "ok",
      reason: null,
    });
    expect(r).toEqual({ values: { reach: 77, shares: 2 }, state: "ok", reason: null });
    expect(calls).toHaveLength(1);
  });

  it("asks nothing when the plan found nothing", async () => {
    const calls = fakeGraph([]);
    const r = await readInsights("m1", "t", { found: [], state: "no_permission", reason: "x" });
    expect(r).toEqual({ values: {}, state: "no_permission", reason: "x" });
    expect(calls).toHaveLength(0);
  });
});

describe("postAnalytics", () => {
  it("lists Facebook and Instagram posts, newest first, with AI posts marked", async () => {
    const calls = fakeGraph([
      [
        /^\/v21\.0\/111\/posts/,
        {
          body: {
            data: [
              {
                id: "111_1",
                message: "Old manual post",
                created_time: "2026-10-01T10:00:00+0000",
                reactions: { summary: { total_count: 5 } },
                comments: { summary: { total_count: 2 } },
              },
            ],
          },
        },
      ],
      // The AI post is older than the latest few, so it is fetched by id.
      [
        /^\/v21\.0\/111_2\?fields/,
        {
          body: {
            id: "111_2",
            message: "AI post",
            created_time: "2026-10-03T10:00:00+0000",
            shares: { count: 4 },
            reactions: { summary: { total_count: 30 } },
            comments: { summary: { total_count: 6 } },
          },
        },
      ],
      // Facebook: only the new names, only on v24.0.
      [
        /^\/v24\.0\/111_1\/insights\?metric=post_total_media_view_unique,post_media_view&/,
        numbers({ post_total_media_view_unique: 40, post_media_view: 90 }),
      ],
      [
        /^\/v24\.0\/111_2\/insights\?metric=post_total_media_view_unique,post_media_view&/,
        numbers({ post_total_media_view_unique: 1200, post_media_view: 2000 }),
      ],
      [/^\/v24\.0\/111_\d\/insights\?metric=post_total_media_view_unique&/, numbers({})],
      [/^\/v24\.0\/111_\d\/insights\?metric=post_media_view&/, numbers({})],
      [
        /ig-1\/media/,
        {
          body: {
            data: [
              {
                id: "ig-9",
                caption: "AI on Instagram",
                media_type: "IMAGE",
                media_url: "https://cdn/x.jpg",
                permalink: "https://instagram.com/p/x",
                timestamp: "2026-10-02T10:00:00+0000",
                like_count: 12,
                comments_count: 1,
              },
            ],
          },
        },
      ],
      [
        /^\/v24\.0\/ig-9\/insights\?metric=reach,views,shares&/,
        numbers({ reach: 300, views: 500, shares: 3 }),
      ],
      [/^\/v24\.0\/ig-9\/insights\?metric=(reach|views|shares)&/, numbers({})],
      [/insights/, unknownMetric],
    ]);

    const { posts, problems } = await postAnalytics("ws", ["111"]);
    expect(problems).toEqual([]);
    expect(posts.map((p) => [p.id, p.platform, p.from_ai])).toEqual([
      ["111_2", "facebook", true],
      ["ig-9", "instagram", true],
      ["111_1", "facebook", false],
    ]);
    expect(posts[0]).toMatchObject({
      reach: 1200,
      views: 2000,
      reactions: 30,
      comments: 6,
      shares: 4,
    });
    expect(posts[1]).toMatchObject({
      reach: 300,
      views: 500,
      reactions: 12,
      comments: 1,
      shares: 3,
    });
    expect(posts[2]).toMatchObject({ reach: 40, views: 90, reactions: 5, insights: "ok" });
    // The plan is found once per Page: two probes for Facebook, not two per post.
    const fbProbes = calls.filter((c) => /111_\d\/insights\?metric=[a-z_]+&/.test(c));
    expect(fbProbes).toHaveLength(2);
  });

  it("finds the plan on the next post when the first has no insights", async () => {
    fakeGraph([
      [
        /^\/v21\.0\/111\/posts/,
        {
          body: {
            data: [
              {
                id: "111_7",
                story: "Updated their profile picture",
                created_time: "2026-10-05T10:00:00+0000",
              },
              { id: "111_8", message: "A real post", created_time: "2026-10-04T10:00:00+0000" },
            ],
          },
        },
      ],
      [
        /^\/v21\.0\/111_2\?fields/,
        { status: 400, body: { error: { code: 100, message: "gone" } } },
      ],
      [/111_7\/insights/, unknownMetric],
      [/^\/v24\.0\/111_8\/insights\?metric=post_total_media_view_unique&/, numbers({})],
      [/^\/v24\.0\/111_8\/insights\?metric=post_media_view&/, numbers({})],
      [
        /^\/v24\.0\/111_8\/insights/,
        numbers({ post_total_media_view_unique: 15, post_media_view: 20 }),
      ],
      [/insights/, unknownMetric],
      [/ig-1\/media/, { body: { data: [] } }],
    ]);
    const { posts } = await postAnalytics("ws", ["111"]);
    const real = posts.find((p) => p.id === "111_8");
    expect(real).toMatchObject({ reach: 15, views: 20 });
  });

  it("reports a Page it can't read instead of failing the whole tab", async () => {
    fakeGraph([
      [/111\/posts/, { status: 400, body: { error: { code: 190, message: "expired" } } }],
      [/ig-1\/media/, { body: { data: [] } }],
    ]);
    const { posts, problems } = await postAnalytics("ws", ["111"]);
    expect(posts).toEqual([]);
    expect(problems).toEqual([
      { page_id: "111", platform: "facebook", message: expect.stringContaining("expired") },
    ]);
  });
});

describe("totals", () => {
  const post = (over: Partial<PostStats>): PostStats => ({
    id: "x",
    platform: "facebook",
    page_id: "1",
    page_name: null,
    text: "",
    image: null,
    url: null,
    created_at: "2026-10-01T00:00:00Z",
    from_ai: false,
    reach: null,
    views: null,
    reactions: 0,
    comments: 0,
    shares: 0,
    insights: "ok",
    insights_reason: null,
    ...over,
  });

  it("adds up what is known and keeps unknown reach as null", () => {
    expect(
      totalsOf([post({ reactions: 3, comments: 1 }), post({ reactions: 2, shares: 5 })]),
    ).toEqual({
      posts: 2,
      reach: null,
      views: null,
      reactions: 5,
      comments: 1,
      shares: 5,
    });
    expect(totalsOf([post({ reach: 10 }), post({ reach: null })]).reach).toBe(10);
  });

  it("counts engagement as likes + comments + shares", () => {
    expect(engagementOf(post({ reactions: 3, comments: 2, shares: 1 }))).toBe(6);
  });
});
