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
import { fetchInsights, postAnalytics } from "../analytics.server";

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

const unknownMetric = { status: 400, body: { error: { code: 100, message: "invalid metric" } } };
const noPermission = { status: 403, body: { error: { code: 10, message: "needs read_insights" } } };

afterEach(() => vi.unstubAllGlobals());

describe("fetchInsights", () => {
  it("falls back to older metric names when Meta rejects the new ones", async () => {
    const calls = fakeGraph([
      [/metric=post_total_media_view_unique/, unknownMetric],
      [
        /metric=post_impressions_unique/,
        {
          body: {
            data: [
              { name: "post_impressions_unique", values: [{ value: 420 }] },
              { name: "post_impressions", values: [{ value: 900 }] },
            ],
          },
        },
      ],
    ]);
    const r = await fetchInsights("p1", "t", [
      ["post_total_media_view_unique", "post_media_view"],
      ["post_impressions_unique", "post_impressions"],
    ]);
    expect(r).toEqual({
      values: { post_impressions_unique: 420, post_impressions: 900 },
      state: "ok",
      reason: null,
    });
    expect(calls).toHaveLength(2);
  });

  it("reads Instagram's total_value shape", async () => {
    fakeGraph([[/insights/, { body: { data: [{ name: "reach", total_value: { value: 77 } }] } }]]);
    expect((await fetchInsights("m", "t", [["reach"]])).values).toEqual({ reach: 77 });
  });

  it("tries older names when Meta answers with no numbers, then says so", async () => {
    const calls = fakeGraph([[/insights/, { body: { data: [] } }]]);
    const r = await fetchInsights("p1", "t", [["a"], ["b"]]);
    expect(r).toEqual({
      values: {},
      state: "unavailable",
      reason: "Meta answered without any reach or view numbers for this post.",
    });
    expect(calls).toHaveLength(2);
  });

  it("passes Meta's own words on, and spots a permission named only in the message", async () => {
    fakeGraph([
      [/insights/, { status: 400, body: { error: { code: 1, message: "Something broke" } } }],
    ]);
    expect((await fetchInsights("p1", "t", [["a"]])).reason).toBe("Something broke (code 1)");

    fakeGraph([
      [
        /insights/,
        { status: 400, body: { error: { code: 100, message: "Requires read_insights" } } },
      ],
    ]);
    expect((await fetchInsights("p1", "t", [["a"], ["b"]])).state).toBe("no_permission");
  });

  it("stops at a permission error instead of trying more names", async () => {
    const calls = fakeGraph([[/insights/, noPermission]]);
    const r = await fetchInsights("p1", "t", [["a"], ["b"]]);
    expect(r.state).toBe("no_permission");
    expect(calls).toHaveLength(1);
  });
});

describe("postAnalytics", () => {
  it("lists Facebook and Instagram posts, newest first, with AI posts marked", async () => {
    fakeGraph([
      [
        /^\/v\d+\.\d+\/111\/posts/,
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
        /^\/v\d+\.\d+\/111_2\?fields/,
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
      [/111_1\/insights/, noPermission],
      [
        /111_2\/insights\?metric=post_total_media_view_unique/,
        {
          body: {
            data: [
              { name: "post_total_media_view_unique", values: [{ value: 1200 }] },
              { name: "post_media_view", values: [{ value: 2000 }] },
            ],
          },
        },
      ],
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
        /ig-9\/insights\?metric=reach,views,shares/,
        {
          body: {
            data: [
              { name: "reach", values: [{ value: 300 }] },
              { name: "views", values: [{ value: 500 }] },
              { name: "shares", values: [{ value: 3 }] },
            ],
          },
        },
      ],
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
    // No insights permission: the post still shows, reach marked missing.
    expect(posts[2]).toMatchObject({ reach: null, reactions: 5, insights: "no_permission" });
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
