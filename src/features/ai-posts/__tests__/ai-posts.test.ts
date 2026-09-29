import { describe, expect, it } from "vitest";

import {
  defaultPostTime,
  extractJsonObject,
  normalizeScheduledAt,
  parseModelAnswer,
} from "../parse";
import { explainGraphError } from "../publish.server";
import {
  platformProblem,
  resultKey,
  selectionLabel,
  summarizeResults,
  targetProblem,
} from "../types";

const NOW = new Date("2026-10-01T10:00:00Z");
const opts = { hasUpload: false, hasPreviousImage: false, now: NOW };

describe("extractJsonObject", () => {
  it("reads plain JSON", () => {
    expect(extractJsonObject('{"a":1}')).toEqual({ a: 1 });
  });

  it("digs JSON out of code fences and prose", () => {
    expect(extractJsonObject('Sure!\n```json\n{"reply":"hi"}\n```')).toEqual({ reply: "hi" });
  });

  it("gives null when there is no object", () => {
    expect(extractJsonObject("no json here")).toBeNull();
  });
});

describe("normalizeScheduledAt", () => {
  it("keeps a future time", () => {
    expect(normalizeScheduledAt("2026-10-03T19:00:00+06:00", NOW)).toBe("2026-10-03T13:00:00.000Z");
  });

  it("drops a past or invalid time", () => {
    expect(normalizeScheduledAt("2026-09-01T10:00:00Z", NOW)).toBeNull();
    expect(normalizeScheduledAt("next friday", NOW)).toBeNull();
    expect(normalizeScheduledAt(undefined, NOW)).toBeNull();
  });
});

describe("defaultPostTime", () => {
  it("is tomorrow at 7pm in the user's zone", () => {
    // 10:00Z is 16:00 in Dhaka (+06); tomorrow 19:00 Dhaka is 13:00Z.
    expect(defaultPostTime(NOW, "Asia/Dhaka")).toBe("2026-10-02T13:00:00.000Z");
    expect(defaultPostTime(NOW, "UTC")).toBe("2026-10-02T19:00:00.000Z");
  });

  it("uses the local date, not the UTC one", () => {
    // 20:00Z on 1 Oct is already 2 Oct in Dhaka, so "tomorrow" is 3 Oct there.
    expect(defaultPostTime(new Date("2026-10-01T20:00:00Z"), "Asia/Dhaka")).toBe(
      "2026-10-03T13:00:00.000Z",
    );
  });
});

describe("parseModelAnswer", () => {
  it("reads a full draft", () => {
    const answer = parseModelAnswer(
      JSON.stringify({
        reply: "Here you go",
        draft: {
          caption: "Eid Mubarak! 20% off 🌙",
          image: "new",
          image_prompt: "crescent moon over a motorbike",
          platforms: ["facebook", "instagram"],
          scheduled_at: "2026-10-03T19:00:00+06:00",
        },
      }),
      opts,
    );
    expect(answer.reply).toBe("Here you go");
    expect(answer.draft).toEqual({
      caption: "Eid Mubarak! 20% off 🌙",
      imageAction: "new",
      imagePrompt: "crescent moon over a motorbike",
      platforms: ["facebook", "instagram"],
      scheduledAt: "2026-10-03T13:00:00.000Z",
    });
  });

  it("returns no draft when the model is just chatting", () => {
    const answer = parseModelAnswer('{"reply":"What is the offer?","draft":null}', opts);
    expect(answer).toEqual({ reply: "What is the offer?", draft: null });
  });

  it("shows the raw text when the model ignored the format", () => {
    const answer = parseModelAnswer("I can help with that.", opts);
    expect(answer).toEqual({ reply: "I can help with that.", draft: null });
  });

  it("won't keep or use an image that doesn't exist", () => {
    const keep = parseModelAnswer('{"reply":"ok","draft":{"caption":"x","image":"keep"}}', opts);
    expect(keep.draft?.imageAction).toBe("none");
    const uploaded = parseModelAnswer(
      '{"reply":"ok","draft":{"caption":"x","image":"uploaded"}}',
      opts,
    );
    expect(uploaded.draft?.imageAction).toBe("none");
  });

  it("assumes an attached photo is meant for the post when the model doesn't say", () => {
    const answer = parseModelAnswer('{"reply":"ok","draft":{"caption":"x"}}', {
      ...opts,
      hasUpload: true,
    });
    expect(answer.draft?.imageAction).toBe("uploaded");
  });

  it("falls back to Facebook for unknown platforms and trims long captions", () => {
    const answer = parseModelAnswer(
      JSON.stringify({ reply: "ok", draft: { caption: "a".repeat(3000), platforms: ["tiktok"] } }),
      opts,
    );
    expect(answer.draft?.platforms).toEqual(["facebook"]);
    expect(answer.draft?.caption).toHaveLength(2200);
  });
});

describe("platformProblem", () => {
  it("requires an image for Instagram", () => {
    expect(platformProblem(["instagram"], false)).toMatch(/Instagram needs an image/);
    expect(platformProblem(["instagram"], true)).toBeNull();
    expect(platformProblem(["facebook"], false)).toBeNull();
    expect(platformProblem([], true)).toMatch(/at least one/);
  });
});

describe("explainGraphError", () => {
  it("turns Graph codes into actions", () => {
    expect(explainGraphError({ code: 190 }, 400)).toMatch(/expired/);
    expect(explainGraphError({ code: 200 }, 403)).toMatch(/isn't allowed to post/);
    expect(explainGraphError({ message: "Odd" }, 400)).toBe("Meta said: Odd");
    expect(explainGraphError(undefined, 500)).toMatch(/HTTP 500/);
  });
});

describe("targetProblem", () => {
  const page = {
    page_id: "1",
    page_name: "Shop",
    facebook: true,
    ig_username: "shop",
    instagram: true,
    can_post_facebook: true,
    can_post_instagram: true,
  };

  it("is quiet when posting is allowed or Meta couldn't be asked", () => {
    expect(targetProblem(page)).toBeNull();
    expect(
      targetProblem({ ...page, can_post_facebook: null, can_post_instagram: null }),
    ).toBeNull();
    expect(targetProblem(undefined)).toBeNull();
  });

  it("says which connection needs reconnecting", () => {
    expect(targetProblem({ ...page, can_post_facebook: false, can_post_instagram: false })).toMatch(
      /isn't allowed to post/,
    );
    expect(targetProblem({ ...page, can_post_instagram: false })).toMatch(/Instagram posting/);
    expect(targetProblem({ ...page, can_post_facebook: false })).toMatch(/Facebook posting/);
  });
});

describe("summarizeResults", () => {
  it("counts every Page and platform", () => {
    const results = {
      [resultKey("A", "facebook")]: { ok: true, page_name: "Shop A" },
      [resultKey("B", "facebook")]: { ok: false, error: "expired", page_name: "Shop B" },
    };
    expect(summarizeResults(["A", "B"], ["facebook"], results)).toEqual({
      allOk: false,
      anyOk: true,
      failures: ["Shop B · Facebook: expired"],
    });
    expect(summarizeResults(["A"], ["facebook"], results).allOk).toBe(true);
  });

  it("treats a Page with no result yet as not done", () => {
    const r = summarizeResults(["A", "C"], ["facebook"], {
      [resultKey("A", "facebook")]: { ok: true },
    });
    expect(r.allOk).toBe(false);
    expect(r.failures).toEqual(["Facebook: failed"]);
  });
});

describe("selectionLabel", () => {
  const t = (id: string, name: string) => ({
    page_id: id,
    page_name: name,
    facebook: true,
    ig_username: null,
    instagram: false,
    can_post_facebook: true,
    can_post_instagram: false,
  });
  const targets = [t("1", "Shop A"), t("2", "Shop B"), t("3", "Shop C")];

  it("names one Page, counts several, says when it's all of them", () => {
    expect(selectionLabel(targets, ["2"])).toBe("Shop B");
    expect(selectionLabel(targets, ["1", "3"])).toBe("2 Pages");
    expect(selectionLabel(targets, ["1", "2", "3"])).toBe("All 3 Pages");
  });
});
