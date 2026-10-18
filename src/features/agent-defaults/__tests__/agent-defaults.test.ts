// [AGENT-DEFAULTS · Ahasanul] Stored defaults made safe, prompt filling, and
// default replies added to a workspace only once. No real database.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql: sqlMock }));
vi.mock("@/lib/meta.server", () => ({ graphGet: vi.fn() }));

import { addDefaultRepliesOnce } from "../defaults.server";
import { BUILTIN_DEFAULTS, fillPrompt, normalizeDefaults, unfilledPlaceholders } from "../types";

describe("normalizeDefaults", () => {
  it("falls back to the built-in defaults for nothing stored", () => {
    expect(normalizeDefaults(null)).toEqual(BUILTIN_DEFAULTS);
    expect(normalizeDefaults("junk")).toEqual(BUILTIN_DEFAULTS);
  });

  it("keeps valid parts and replaces broken ones", () => {
    const d = normalizeDefaults({
      system_prompt: "Hi from {{business_name}}",
      temperature: 9,
      handoff_keywords: [" human ", "human", ""],
      common_replies: [
        { keywords: ["hi"], reply: "Hello", match_mode: "anywhere" },
        { keywords: [], reply: "no keywords" },
        { keywords: ["x"], reply: "  " },
      ],
    });
    expect(d.system_prompt).toBe("Hi from {{business_name}}");
    expect(d.temperature).toBe(BUILTIN_DEFAULTS.temperature);
    expect(d.model).toBe(BUILTIN_DEFAULTS.model);
    expect(d.handoff_keywords).toEqual(["human"]);
    expect(d.common_replies).toEqual([
      { keywords: ["hi"], reply: "Hello", match_mode: "anywhere" },
    ]);
  });

  it("keeps an empty reply list when the admin removed them all", () => {
    expect(normalizeDefaults({ common_replies: [] }).common_replies).toEqual([]);
  });
});

describe("prompt placeholders", () => {
  it("fills the business name and leaves the phone", () => {
    const filled = fillPrompt("{{business_name}} · {{phone}} · {{business_name}}", {
      business_name: "ACI Motors",
    });
    expect(filled).toBe("ACI Motors · {{phone}} · ACI Motors");
    expect(unfilledPlaceholders(filled)).toEqual(["{{phone}}"]);
  });

  it("leaves the prompt as it is without a name", () => {
    expect(fillPrompt("{{business_name}}", { business_name: null })).toBe("{{business_name}}");
  });
});

describe("addDefaultRepliesOnce", () => {
  beforeEach(() => {
    sqlMock.mockReset();
  });

  it("adds the replies for all agents the first time", async () => {
    sqlMock.mockResolvedValue({ rowCount: 1, rows: [] });
    const added = await addDefaultRepliesOnce("ws", "user");
    expect(added).toBe(BUILTIN_DEFAULTS.common_replies.length);
    const inserts = sqlMock.mock.calls.filter(([q]) => String(q).includes("common_replies"));
    expect(inserts).toHaveLength(BUILTIN_DEFAULTS.common_replies.length);
    expect(String(inserts[0][0])).toContain("'{}'::uuid[]");
  });

  it("adds nothing when the workspace already had them", async () => {
    sqlMock.mockResolvedValue({ rowCount: 0, rows: [] });
    expect(await addDefaultRepliesOnce("ws", "user")).toBe(0);
    expect(sqlMock).toHaveBeenCalledTimes(1);
  });

  it("never throws, so agent creation goes on", async () => {
    sqlMock.mockRejectedValue(Object.assign(new Error("missing"), { code: "42P01" }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(addDefaultRepliesOnce("ws", "user")).resolves.toBe(0);
    spy.mockRestore();
  });
});

describe("fillPhone", () => {
  it("puts in the Page's number", async () => {
    const { fillPhone } = await import("../first-agent.server");
    expect(fillPhone("Call {{phone}}. Phone: {{phone}}.", "01700000000")).toBe(
      "Call 01700000000. Phone: 01700000000.",
    );
  });

  it("without a number, drops the Phone line and points to the Page", async () => {
    const { fillPhone } = await import("../first-agent.server");
    const out = fillPhone("We sell bikes. Phone: {{phone}}.\nIf unsure, mention {{phone}}.", null);
    expect(out).toBe("We sell bikes.\nIf unsure, mention the phone number on our Facebook Page.");
    expect(out).not.toContain("{{");
  });
});
