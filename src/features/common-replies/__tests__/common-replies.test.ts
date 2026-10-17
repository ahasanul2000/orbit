// [COMMON-REPLIES · Ahasanul] Matching and the safety of the lookup, with no
// database: sql is faked.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rows: [] as unknown[], fail: false, calls: [] as string[] }));
vi.mock("@/lib/db.server", () => ({
  sql: vi.fn(async (text: string) => {
    db.calls.push(text.trim().split(/\s+/).slice(0, 2).join(" "));
    if (db.fail) throw Object.assign(new Error("no table"), { code: "42P01" });
    if (text.includes("select workspace_id from public.ai_agents")) {
      return { rows: [{ workspace_id: "ws1" }] };
    }
    if (text.includes("from public.common_replies")) return { rows: db.rows };
    return { rows: [] };
  }),
}));

import { findCommonReply } from "../common-replies.server";
import {
  containsKeyword,
  findMatch,
  normalize,
  parseKeywords,
  wordCount,
  type CommonReply,
} from "../match";

const reply = (over: Partial<CommonReply>): CommonReply => ({
  id: "r1",
  workspace_id: "ws1",
  keywords: ["showroom", "ঠিকানা", "location"],
  reply: "Showroom: Tejgaon, Dhaka. 10am–8pm.",
  agent_ids: [],
  match_mode: "short",
  is_enabled: true,
  use_count: 0,
  last_used_at: null,
  created_at: "2026-10-15T00:00:00Z",
  updated_at: "2026-10-15T00:00:00Z",
  ...over,
});

describe("matching", () => {
  it("normalizes English and Bangla punctuation and case", () => {
    expect(normalize("  Showroom  কোথায়?। ")).toBe("showroom কোথায়");
    expect(wordCount("ভাই, ঠিকানা টা দিন!")).toBe(4);
  });

  it("matches a keyword at the start of a word, Bangla suffixes included", () => {
    expect(containsKeyword("আপনাদের ঠিকানাটা কোথায়?", "ঠিকানা")).toBe(true);
    expect(containsKeyword("Showroom কোথায়", "showroom")).toBe(true);
    expect(containsKeyword("myshowroom", "showroom")).toBe(false);
    expect(containsKeyword("anything", "  ")).toBe(false);
  });

  it("answers short messages and leaves long questions to the AI", () => {
    const r = reply({});
    expect(findMatch([r], "showroom কোথায়?", null)?.keyword).toBe("showroom");
    expect(findMatch([r], "ভাই আপনাদের showroom টা কোথায় বলবেন", null)).not.toBeNull();
    expect(
      findMatch([r], "showroom e giye kisti te R15 nite koto down payment lagbe bhai?", null),
    ).toBeNull();
    // "anywhere" ignores length.
    expect(
      findMatch(
        [reply({ match_mode: "anywhere" })],
        "showroom e giye kisti te R15 nite koto down payment lagbe?",
        null,
      ),
    ).not.toBeNull();
  });

  it("gives a long keyword room to match", () => {
    const r = reply({ keywords: ["EMI te bike nite ki ki document lage"] });
    expect(
      findMatch([r], "bhai EMI te bike nite ki ki document lage janaben", null),
    ).not.toBeNull();
  });

  it("respects agents, the on switch and empty replies", () => {
    const forA = reply({ agent_ids: ["agentA"] });
    expect(findMatch([forA], "location?", "agentA")).not.toBeNull();
    expect(findMatch([forA], "location?", "agentB")).toBeNull();
    expect(findMatch([forA], "location?", null)).toBeNull();
    expect(findMatch([reply({ is_enabled: false })], "location?", null)).toBeNull();
    expect(findMatch([reply({ reply: "  " })], "location?", null)).toBeNull();
    expect(findMatch([reply({})], "   ", null)).toBeNull();
  });

  it("prefers the more specific (longer) keyword", () => {
    const general = reply({ id: "g", keywords: ["dam"], reply: "General price list" });
    const specific = reply({ id: "s", keywords: ["r15 dam"], reply: "R15 price" });
    expect(findMatch([general, specific], "R15 dam koto?", null)?.reply.id).toBe("s");
  });

  it("splits keywords on commas, semicolons and lines, without repeats", () => {
    expect(parseKeywords("location, Location ; ঠিকানা\nshowroom,, ")).toEqual([
      "location",
      "ঠিকানা",
      "showroom",
    ]);
  });
});

describe("findCommonReply", () => {
  beforeEach(() => {
    db.rows = [];
    db.fail = false;
    db.calls = [];
  });

  it("returns the fixed answer and counts the use", async () => {
    db.rows = [reply({})];
    await expect(
      findCommonReply({ agentId: "a1", workspaceId: "ws1", text: "location?" }),
    ).resolves.toBe("Showroom: Tejgaon, Dhaka. 10am–8pm.");
    expect(db.calls).toContain("update public.common_replies");
  });

  it("looks the workspace up from the agent when it isn't given", async () => {
    db.rows = [reply({})];
    await expect(findCommonReply({ agentId: "a1", text: "showroom?" })).resolves.not.toBeNull();
  });

  it("returns null (the AI answers) when nothing matches or the database fails", async () => {
    db.rows = [reply({})];
    await expect(
      findCommonReply({ agentId: "a1", workspaceId: "ws1", text: "R15 er dam koto?" }),
    ).resolves.toBeNull();
    db.fail = true;
    await expect(
      findCommonReply({ agentId: "a1", workspaceId: "ws1", text: "location?" }),
    ).resolves.toBeNull();
    await expect(findCommonReply({ agentId: null, text: "location?" })).resolves.toBeNull();
  });
});
