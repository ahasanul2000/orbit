// [HUMAN-TOUCH · Ahasanul] Splitting replies, names, the prompt addition and
// delivery with pauses. No database or network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.hoisted(() => vi.fn());
const graph = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/db.server", () => ({ sql: sqlMock }));
vi.mock("@/lib/meta.server", () => ({ graphGet: graph.get, graphPost: graph.post }));

import {
  deliverWithHumanTouch,
  humanTouchPrompt,
  prepareHumanTouch,
  usableName,
  type HumanTouchTurn,
} from "../human-touch.server";
import { DEFAULT_HUMAN_TOUCH, SPLIT_MIN_LENGTH, splitReply, typingPause } from "../types";

const long = (n: number, word = "dam") => Array.from({ length: n }, () => word).join(" ");

describe("splitReply", () => {
  it("keeps short replies whole", () => {
    expect(splitReply("Ji, ache. Dam 1,85,000 taka.")).toEqual(["Ji, ache. Dam 1,85,000 taka."]);
    expect(splitReply("   ")).toEqual([]);
  });

  it("splits paragraphs into at most 3 messages", () => {
    const paras = Array.from({ length: 5 }, (_, i) => `Para ${i} ${long(12)}.`);
    const parts = splitReply(paras.join("\n\n"));
    expect(parts.length).toBe(3);
    expect(parts.join("\n\n")).toBe(paras.join("\n\n"));
  });

  it("keeps a list together with the line before it", () => {
    const text = `Amader kache ei model gula ache:\n\n- Pulsar N160 ${long(5)}\n\n- Discover 125 ${long(5)}\n\nKonta dekhte chan bolen? ${long(10)}`;
    const parts = splitReply(text);
    expect(parts[0]).toContain("ache:");
    expect(parts[0]).toContain("Pulsar");
    expect(parts[0]).toContain("Discover");
  });

  it("splits one long paragraph between sentences, not inside 'Tk.'", () => {
    const text = `Ei bike-er dam Tk. 1,85,000 ar ekhon offer cholche ${long(10)}. Showroom Dhaka-te ${long(12)}. Test ride nite paren ${long(8)}.`;
    expect(text.length).toBeGreaterThan(SPLIT_MIN_LENGTH);
    const parts = splitReply(text);
    expect(parts.length).toBe(2);
    expect(parts.every((p) => !p.endsWith("Tk."))).toBe(true);
    expect(parts.join(" ")).toBe(text);
  });

  it("never leaves a tiny message on its own", () => {
    const parts = splitReply(`${long(30)}.\n\nOk?`);
    expect(parts).toHaveLength(1);
  });
});

describe("names", () => {
  it("ignores placeholder names", () => {
    expect(usableName("messenger 1234")).toBeNull();
    expect(usableName("Website visitor 1a2b")).toBeNull();
    expect(usableName("1234")).toBeNull();
    expect(usableName("  Rahim   Uddin ")).toBe("Rahim Uddin");
  });
});

const turn = (over: Partial<HumanTouchTurn> = {}): HumanTouchTurn => ({
  settings: DEFAULT_HUMAN_TOUCH,
  name: null,
  startedAt: Date.now(),
  channel: { provider: "messenger" },
  ...over,
});

describe("humanTouchPrompt", () => {
  it("adds Sir/Ma'am rules only with a name", () => {
    const withName = humanTouchPrompt("Base", turn({ name: "Nusrat Jahan" }));
    expect(withName).toContain('"Nusrat Jahan"');
    expect(withName).toContain("Ma'am");
    expect(humanTouchPrompt("Base", turn())).not.toContain("customer's name");
  });

  it("leaves an empty prompt and switched-off agents alone", () => {
    expect(humanTouchPrompt("", turn({ name: "Rahim" }))).toBe("");
    const off = { address_by_name: false, typing_delay: false, split_messages: false };
    expect(humanTouchPrompt("Base", turn({ settings: off }))).toBe("Base");
  });
});

describe("prepareHumanTouch", () => {
  beforeEach(() => {
    sqlMock.mockReset();
    graph.get.mockReset();
    graph.post.mockReset().mockResolvedValue({ ok: true });
  });

  it("uses the defaults when the table isn't there, and fetches the name once", async () => {
    sqlMock.mockRejectedValue(new Error("relation does not exist"));
    graph.get.mockResolvedValue({ ok: true, body: { first_name: "Rahim", last_name: "Uddin" } });
    const channel = {
      provider: "messenger" as const,
      creds: { access_token: "t", page_id: "p" },
      recipient: "psid-1",
      knownName: "messenger 0001",
    };
    const t = await prepareHumanTouch("agent", channel);
    expect(t.settings).toEqual(DEFAULT_HUMAN_TOUCH);
    expect(t.name).toBe("Rahim Uddin");
    await prepareHumanTouch("agent", channel);
    expect(graph.get).toHaveBeenCalledTimes(1);
    expect(graph.post).toHaveBeenCalledWith(
      "/p/messages",
      "t",
      expect.objectContaining({ sender_action: "typing_on" }),
    );
  });

  it("uses a saved real name without asking Facebook", async () => {
    sqlMock.mockResolvedValue({ rows: [] });
    const t = await prepareHumanTouch("agent", { provider: "messenger", knownName: "Karim" });
    expect(t.name).toBe("Karim");
    expect(graph.get).not.toHaveBeenCalled();
  });
});

describe("deliverWithHumanTouch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends each part after a pause", async () => {
    const sent: string[] = [];
    const text = `First ${long(30)}.\n\nSecond ${long(30)}.`;
    const done = deliverWithHumanTouch(turn(), text, async (p) => void sent.push(p));
    await vi.advanceTimersByTimeAsync(typingPause("x".repeat(200)) - 1);
    expect(sent.length).toBeLessThan(2);
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(sent).toHaveLength(2);
  });

  it("sends at once, whole, when switched off", async () => {
    const sent: string[] = [];
    const off = { address_by_name: false, typing_delay: false, split_messages: false };
    const text = `First ${long(30)}.\n\nSecond ${long(30)}.`;
    await deliverWithHumanTouch(turn({ settings: off }), text, async (p) => void sent.push(p));
    expect(sent).toEqual([text]);
  });

  it("doesn't pause on WhatsApp, where no typing shows", async () => {
    const sent: string[] = [];
    const t = turn({ channel: { provider: "whatsapp" } });
    await deliverWithHumanTouch(t, "Hi", async (p) => void sent.push(p));
    expect(sent).toEqual(["Hi"]);
  });
});
