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
import { STICKER_TEXT, stickerText } from "../sticker";
import {
  callableNumbers,
  DEFAULT_HUMAN_TOUCH,
  plainText,
  SPLIT_MIN_LENGTH,
  splitReply,
  typingPause,
} from "../types";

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

  it("uses the defaults when the table isn't there, and fetches the name and Page once", async () => {
    sqlMock.mockRejectedValue(new Error("relation does not exist"));
    graph.get.mockImplementation(async (path: string) =>
      path.startsWith("/p?")
        ? {
            ok: true,
            body: {
              name: "Rahim Motors",
              category: "Motor dealer",
              about: "Bikes  in\n Mymensingh",
            },
          }
        : { ok: true, body: { first_name: "Rahim", last_name: "Uddin" } },
    );
    const channel = {
      provider: "messenger" as const,
      creds: { access_token: "t", page_id: "p" },
      recipient: "psid-1",
      knownName: "messenger 0001",
    };
    const t = await prepareHumanTouch("agent", channel);
    expect(t.settings).toEqual(DEFAULT_HUMAN_TOUCH);
    expect(t.name).toBe("Rahim Uddin");
    expect(t.page).toEqual({
      name: "Rahim Motors",
      category: "Motor dealer",
      about: "Bikes in Mymensingh",
    });
    await prepareHumanTouch("agent", channel);
    expect(graph.get).toHaveBeenCalledTimes(2); // name + Page, each once
    expect(graph.post).toHaveBeenCalledWith(
      "/p/messages",
      "t",
      expect.objectContaining({ sender_action: "typing_on" }),
    );
  });

  it("falls back to the saved Page name when Facebook won't share the profile", async () => {
    sqlMock.mockImplementation(async (q: string) =>
      q.includes("display_name") ? { rows: [{ name: "Techtob" }] } : { rows: [] },
    );
    graph.get.mockResolvedValue({ ok: false, body: { error: { code: 100 } } });
    const t = await prepareHumanTouch("agent", {
      provider: "messenger",
      creds: { access_token: "t", page_id: "techtob-page" },
      knownName: "Karim",
    });
    expect(t.page).toEqual({ name: "Techtob" });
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

describe("stickerText", () => {
  it("reads the like button as 👍, in every size", () => {
    expect(stickerText({ sticker_id: 369239263222822 })).toBe("👍");
    expect(
      stickerText({ attachments: [{ type: "image", payload: { sticker_id: 369239383222810 } }] }),
    ).toBe("👍");
  });

  it("labels any other sticker, and Instagram's heart", () => {
    expect(stickerText({ sticker_id: 126361874215276 })).toBe(STICKER_TEXT);
    expect(stickerText({ attachments: [{ type: "like_heart" }] })).toBe("❤️");
  });

  it("leaves a real photo and plain text alone", () => {
    expect(
      stickerText({ attachments: [{ type: "image", payload: { url: "https://x/y.jpg" } }] }),
    ).toBeNull();
    expect(stickerText({ text: "hi" })).toBeNull();
    expect(stickerText(undefined)).toBeNull();
  });
});

describe("Page info in the prompt", () => {
  it("names the Page and its Facebook details", () => {
    const out = humanTouchPrompt(
      "Base",
      turn({ page: { name: "Balashpur Mymensingh", category: "Local business", phone: "017" } }),
    );
    expect(out).toContain('Facebook Page "Balashpur Mymensingh" (Local business)');
    expect(out).toContain("- Phone: 017");
    expect(out).not.toContain("- About:");
  });
});

describe("plainText", () => {
  it("drops markdown but keeps the words and numbers", () => {
    expect(plainText("স্যার, মোবাইল নাম্বার: **01329-728028**।")).toBe(
      "স্যার, মোবাইল নাম্বার: 01329-728028।",
    );
    expect(plainText("## Supro\n__13,30,000__ টাকা, `T4`")).toBe("Supro\n13,30,000 টাকা, T4");
  });

  it("leaves a lone star or underscore alone", () => {
    expect(plainText("2 * 3 = 6, file_name")).toBe("2 * 3 = 6, file_name");
  });
});

describe("deliverWithHumanTouch without markdown", () => {
  it("sends the reply without ** stars", async () => {
    const sent: string[] = [];
    const turn = {
      settings: { ...DEFAULT_HUMAN_TOUCH, split_messages: false, typing_delay: false },
      channel: null,
      startedAt: Date.now(),
    } as unknown as HumanTouchTurn;
    await deliverWithHumanTouch(turn, "নম্বর: **01700-767927**", async (t) => sent.push(t));
    expect(sent).toEqual(["নম্বর: 01700-767927"]);
  });
});

describe("callableNumbers", () => {
  it("writes a phone number in English digits so it can be tapped", () => {
    expect(callableNumbers("মোবাইল নম্বর: ০১৭০০-৭৬৭৯২৭।")).toBe("মোবাইল নম্বর: 01700-767927।");
    expect(callableNumbers("নম্বর: ০১৭১৩০৫৩০৩৬")).toBe("নম্বর: 01713053036");
  });

  it("leaves prices, short numbers and English digits alone", () => {
    const text = "দাম ১৩,৩০,০০০ টাকা, ১৮/৪৮ মাস, ৯০০ কেজি, 01322-845194";
    expect(callableNumbers(text)).toBe(text);
  });
});
