// [ACCOUNTING · Ahasanul] Recording and reporting AI usage, with no database or
// network: sql is captured, fetch is faked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const inserts = vi.hoisted(() => [] as unknown[][]);
const sqlError = vi.hoisted(() => ({ next: null as null | { code: string } }));
vi.mock("@/lib/db.server", () => ({
  sql: vi.fn(async (_text: string, params: unknown[]) => {
    if (sqlError.next) {
      const e = sqlError.next;
      sqlError.next = null;
      throw Object.assign(new Error("db"), e);
    }
    inserts.push(params);
    return { rows: [] };
  }),
}));

import { setPricesForTest } from "../pricing.server";
import {
  observeUsage,
  recordUsage,
  resetRecorderForTest,
  usageFromJson,
  usageFromSse,
} from "../record.server";
import { invoiceHtml, invoiceNumber } from "../invoice";
import { foldUsers, rangeBounds } from "../report.server";
import { dayOf, excelRows, periodLabel, presetRange, type UsageReport } from "../types";

const flush = () => new Promise((r) => setTimeout(r, 0));
const column = (row: unknown[], name: string) =>
  row[
    [
      "workspace_id",
      "user_id",
      "integration_id",
      "feature",
      "model",
      "route",
      "input_tokens",
      "output_tokens",
      "cost_usd",
      "cost_source",
    ].indexOf(name)
  ];

beforeEach(() => {
  inserts.length = 0;
  resetRecorderForTest();
  setPricesForTest({ "openai/gpt-5.6-sol": { input: 0.000002, output: 0.00001 } });
});
afterEach(() => setPricesForTest(null));

describe("reading usage", () => {
  it("reads OpenAI-style usage, with OpenRouter's cost and chosen model", () => {
    expect(
      usageFromJson({
        model: "z-ai/glm-5.3-flash",
        usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.0004 },
      }),
    ).toEqual({ input: 100, output: 20, cost: 0.0004, model: "z-ai/glm-5.3-flash" });
    expect(usageFromJson({})).toBeNull();
  });

  it("takes the last usage in a stream", () => {
    const sse = [
      'data: {"choices":[{"delta":{"content":"Hi"}}]}',
      'data: {"choices":[],"usage":{"prompt_tokens":7,"completion_tokens":3}}',
      "data: [DONE]",
    ].join("\n\n");
    expect(usageFromSse(sse)).toMatchObject({ input: 7, output: 3, cost: null });
  });
});

describe("recordUsage", () => {
  it("uses OpenRouter's own cost, and the model openrouter/auto picked", async () => {
    await recordUsage(
      {
        workspaceId: "ws",
        userId: "u1",
        feature: "agent_test",
        model: "openrouter/auto",
        route: "openrouter",
      },
      { input: 10, output: 5, cost: 0.002, model: "z-ai/glm-5.3-flash" },
    );
    const row = inserts[0];
    expect(column(row, "model")).toBe("z-ai/glm-5.3-flash");
    expect(column(row, "cost_usd")).toBe(0.002);
    expect(column(row, "cost_source")).toBe("openrouter");
    expect(column(row, "user_id")).toBe("u1");
  });

  it("prices a direct call from the price list", async () => {
    await recordUsage(
      { integrationId: "i1", feature: "agent_reply", model: "openai/gpt-5.6-sol", route: "direct" },
      { input: 1000, output: 100, cost: null, model: null },
    );
    expect(column(inserts[0], "cost_usd")).toBeCloseTo(1000 * 0.000002 + 100 * 0.00001);
    expect(column(inserts[0], "cost_source")).toBe("price_list");
    expect(column(inserts[0], "integration_id")).toBe("i1");
  });

  it("records the free model as costing nothing, and an unknown price as null", async () => {
    await recordUsage(
      { model: "ollama/qwen2.5:3b", route: "local" },
      { input: 9, output: 9, cost: null, model: null },
    );
    await recordUsage(
      { model: "acme/unknown", route: "direct" },
      { input: 9, output: 9, cost: null, model: null },
    );
    expect([column(inserts[0], "cost_usd"), column(inserts[0], "cost_source")]).toEqual([
      0,
      "free",
    ]);
    expect([column(inserts[1], "cost_usd"), column(inserts[1], "cost_source")]).toEqual([
      null,
      "unknown",
    ]);
    expect(column(inserts[1], "feature")).toBe("other");
  });

  it("never throws, and stops trying for a while when the table is missing", async () => {
    sqlError.next = { code: "42P01" };
    await expect(recordUsage({ model: "m", route: "direct" }, null)).resolves.toBeUndefined();
    await recordUsage({ model: "m", route: "direct" }, null);
    expect(inserts).toHaveLength(0);
  });
});

describe("observeUsage", () => {
  it("leaves a plain reply readable by the caller and records it", async () => {
    const body = {
      choices: [{ message: { content: "ok" } }],
      usage: { prompt_tokens: 4, completion_tokens: 2 },
    };
    const res = observeUsage(
      new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } }),
      {
        model: "openai/gpt-5.6-sol",
        route: "direct",
      },
    );
    expect(await res.json()).toEqual(body);
    await flush();
    await flush();
    expect(column(inserts[0], "input_tokens")).toBe(4);
  });

  it("passes a stream through unchanged and records the usage at its end", async () => {
    const sse =
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":5,"completion_tokens":1,"cost":0.001}}\n\ndata: [DONE]\n\n';
    const res = observeUsage(
      new Response(sse, { headers: { "content-type": "text/event-stream" } }),
      {
        model: "openai/gpt-5.6-sol",
        route: "openrouter",
      },
    );
    expect(await res.text()).toBe(sse);
    await flush();
    await flush();
    expect(column(inserts[0], "cost_usd")).toBe(0.001);
  });

  it("ignores failed responses", async () => {
    const res = new Response("busy", { status: 429 });
    expect(observeUsage(res, { model: "m", route: "direct" })).toBe(res);
    await flush();
    expect(inserts).toHaveLength(0);
  });
});

describe("report", () => {
  it("folds rows into users by model and feature, leaving unowned Pages out", () => {
    const names = new Map([["u1", { id: "u1", email: "rahim@aci.test", name: "Rahim" }]]);
    const row = (over: Record<string, unknown>) => ({
      billed: "u1",
      integration_id: null,
      model: "openai/gpt-5.6-sol",
      feature: "ai_post_text",
      calls: "2",
      input_tokens: "100",
      output_tokens: "20",
      cost_usd: "0.01",
      unpriced: "0",
      ...over,
    });
    const users = foldUsers(
      [
        row({}),
        row({
          model: "anthropic/claude-opus-5.5",
          feature: "agent_reply",
          cost_usd: "0.05",
          calls: "1",
        }),
        row({ feature: "agent_reply", calls: "3", cost_usd: "0.02", unpriced: "1" }),
        // A Page with no owner yet: shown separately, not here.
        row({ billed: null, integration_id: "i9", cost_usd: "9" }),
        // Nobody behind it at all: "Not assigned".
        row({ billed: null, integration_id: null, model: "ollama/qwen2.5:3b", cost_usd: "0" }),
      ] as never,
      names,
    );
    expect(users.map((u) => [u.user_id, u.name, u.calls])).toEqual([
      ["u1", "Rahim", 6],
      [null, null, 2],
    ]);
    const rahim = users[0];
    expect(rahim.cost_usd).toBeCloseTo(0.08);
    expect(rahim.unpriced_calls).toBe(1);
    expect(rahim.models.map((m) => [m.model, m.calls])).toEqual([
      ["anthropic/claude-opus-5.5", 1],
      ["openai/gpt-5.6-sol", 5],
    ]);
    expect(rahim.features.find((f) => f.feature === "agent_reply")?.calls).toBe(4);
  });

  it("counts whole days in Bangladesh time, both ends included", () => {
    // 1 Oct 00:00 in Dhaka is 30 Sep 18:00 UTC; the day after 12 Oct ends it.
    expect(rangeBounds("2026-10-01", "2026-10-12")).toEqual([
      "2026-09-30T18:00:00.000Z",
      "2026-10-12T18:00:00.000Z",
    ]);
    expect(rangeBounds("2026-12-31", "2026-12-31")[1]).toBe("2026-12-31T18:00:00.000Z");
    expect(() => rangeBounds("2026-10-12", "2026-10-01")).toThrow(/before/);
    expect(() => rangeBounds("2025-01-01", "2026-10-01")).toThrow(/at most/);
  });

  it("works out the presets in Bangladesh time", () => {
    // 20:00 UTC on 31 Oct is already 1 Nov in Dhaka.
    expect(dayOf(new Date("2026-10-31T20:00:00Z"))).toBe("2026-11-01");
    const now = new Date("2026-10-12T06:00:00Z");
    expect(presetRange("this_month", now)).toEqual({ from: "2026-10-01", to: "2026-10-12" });
    expect(presetRange("last_month", now)).toEqual({ from: "2026-09-01", to: "2026-09-30" });
    expect(presetRange("last_7", now)).toEqual({ from: "2026-10-06", to: "2026-10-12" });
    expect(presetRange("last_30", now)).toEqual({ from: "2026-09-13", to: "2026-10-12" });
    expect(presetRange("last_month", new Date("2026-01-15T06:00:00Z"))).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
    expect(periodLabel("2026-10-01", "2026-10-12")).toBe("1 Oct 2026 – 12 Oct 2026");
  });

  it("writes one Excel row per user in taka, with a total and no dollars", () => {
    const report: UsageReport = {
      from: "2026-10-01",
      to: "2026-10-12",
      usd_to_bdt: 120,
      enforce_token_limits: false,
      unowned: [],
      total: { calls: 1, cost_usd: 0.5 },
      users: [
        {
          user_id: "u1",
          name: "Rahim, Sales",
          email: "r@aci.test",
          calls: 1,
          input_tokens: 10,
          output_tokens: 2,
          cost_usd: 0.5,
          unpriced_calls: 0,
          free_tokens: 0,
          own_key_tokens: 0,
          models: [
            {
              model: "openai/gpt-5.6-sol",
              calls: 1,
              input_tokens: 10,
              output_tokens: 2,
              cost_usd: 0.5,
            },
          ],
          features: [],
        },
      ],
    };
    const rows = excelRows(report);
    expect(rows[0]).toEqual([
      "From",
      "To",
      "User",
      "Email",
      "Replies",
      "Input tokens",
      "Output tokens",
      "Free model tokens",
      "Own key tokens",
      "Cost (BDT)",
    ]);
    expect(rows[1]).toEqual([
      "2026-10-01",
      "2026-10-12",
      "Rahim, Sales",
      "r@aci.test",
      1,
      10,
      2,
      0,
      0,
      60,
    ]);
    expect(rows[2]).toEqual(["Total", "", "", "", 1, 10, 2, 0, 0, 60]);
    expect(JSON.stringify(rows)).not.toMatch(/USD|openai/);
  });
});

describe("invoice", () => {
  const report: UsageReport = {
    from: "2026-10-01",
    to: "2026-10-12",
    usd_to_bdt: 120,
    enforce_token_limits: false,
    unowned: [],
    total: { calls: 3, cost_usd: 0.5 },
    users: [],
  };
  const rahim = {
    user_id: "a4ce5105-4ffb-42bf-af4a-a919664f8492",
    name: "Rahim <Sales>",
    email: "r@aci.test",
    calls: 3,
    input_tokens: 1200,
    output_tokens: 300,
    cost_usd: 0.5,
    unpriced_calls: 1,
    free_tokens: 0,
    own_key_tokens: 0,
    models: [
      {
        model: "openai/gpt-5.6-sol",
        calls: 2,
        input_tokens: 1000,
        output_tokens: 200,
        cost_usd: 0.4,
      },
      {
        model: "google/gemini-3.8-flash",
        calls: 1,
        input_tokens: 200,
        output_tokens: 100,
        cost_usd: 0.1,
      },
    ],
    features: [{ feature: "agent_reply" as const, calls: 3, cost_usd: 0.5 }],
  };

  it("numbers the invoice by dates and user, the same every time", () => {
    expect(invoiceNumber(rahim, report.from, report.to)).toBe("AI-20261001-20261012-A4CE5105");
  });

  it("shows the total in taka only, by feature, and escapes names", () => {
    const html = invoiceHtml(rahim, report, new Date("2026-10-12T06:00:00Z"));
    expect(html).toContain("Rahim &lt;Sales&gt;");
    expect(html).not.toContain("Rahim <Sales>");
    expect(html).not.toContain("openai/gpt-5.6-sol");
    expect(html).not.toMatch(/USD|\$\d/);
    expect(html).toContain("Inbox auto-reply");
    expect(html).toContain("৳60.00"); // $0.50 × 120
    expect(html).toContain("1 Oct 2026 – 12 Oct 2026");
    expect(html).toContain("1 replies had no known price");
  });
});
