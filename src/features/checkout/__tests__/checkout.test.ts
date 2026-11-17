// [CHECKOUT · Ahasanul]
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { isAiButtonOn } from "../ai.server";
import { wantsToOrder } from "../intent";
import { cancelTaps } from "../postback.server";
import { checkoutUrl, makeCheckoutToken, readCheckoutToken } from "../token.server";
import {
  BUTTON_TITLES,
  CANCEL_ORDER_PAYLOAD,
  CHECKOUT_LINK_HOURS,
  CHECKOUT_TEXT,
  alreadyOrderedReply,
  buttonText,
  isEmail,
  normalizeBdPhone,
} from "../types";

const WS = "9344d109-77b9-4f10-b5e6-7fd4ea9b3c93";
const CONV = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";

describe("checkout link token", () => {
  const saved = process.env.CHECKOUT_LINK_SECRET;
  beforeAll(() => {
    process.env.CHECKOUT_LINK_SECRET = "test-secret";
  });
  afterAll(() => {
    process.env.CHECKOUT_LINK_SECRET = saved;
  });

  it("reads back what it was made with", () => {
    const now = Date.UTC(2026, 10, 16);
    const token = makeCheckoutToken(
      { workspaceId: WS, conversationId: CONV, productId: null },
      now,
    );
    const read = readCheckoutToken(token, now + 1000);
    expect(read).toEqual({
      ok: true,
      claims: {
        workspaceId: WS,
        conversationId: CONV,
        productId: null,
        issuedAt: now / 1000,
        expiresAt: now / 1000 + CHECKOUT_LINK_HOURS * 3600,
      },
    });
  });

  it("expires", () => {
    const now = Date.UTC(2026, 10, 16);
    const token = makeCheckoutToken(
      { workspaceId: WS, conversationId: CONV, productId: null },
      now,
    );
    const later = now + (CHECKOUT_LINK_HOURS * 3600 + 1) * 1000;
    expect(readCheckoutToken(token, later)).toEqual({ ok: false, problem: "expired" });
  });

  it("refuses a changed chat or a made-up signature", () => {
    const token = makeCheckoutToken({ workspaceId: WS, conversationId: CONV, productId: null });
    const [, mac] = token.split(".");
    const other = Buffer.from(JSON.stringify([WS, WS, null, 1, 9e12])).toString("base64url");
    expect(readCheckoutToken(`${other}.${mac}`)).toEqual({ ok: false, problem: "invalid" });
    expect(readCheckoutToken(`${token.split(".")[0]}.abc`)).toEqual({
      ok: false,
      problem: "invalid",
    });
    expect(readCheckoutToken("nonsense")).toEqual({ ok: false, problem: "invalid" });
    expect(readCheckoutToken(`${token}.x`)).toEqual({ ok: false, problem: "invalid" });
  });

  it("a different secret makes old links invalid", () => {
    const token = makeCheckoutToken({ workspaceId: WS, conversationId: CONV, productId: null });
    process.env.CHECKOUT_LINK_SECRET = "another";
    expect(readCheckoutToken(token)).toEqual({ ok: false, problem: "invalid" });
    process.env.CHECKOUT_LINK_SECRET = "test-secret";
  });

  it("points at the public checkout page", () => {
    expect(checkoutUrl("abc.def")).toMatch(/\/checkout\/abc\.def$/);
  });
});

describe("Bangladesh phone numbers", () => {
  it.each([
    ["01712345678", "01712345678"],
    ["+8801712345678", "01712345678"],
    ["8801912-345678", "01912345678"],
    ["017 1234 5678", "01712345678"],
    ["০১৭১২৩৪৫৬৭৮", "01712345678"],
  ])("%s → %s", (input, out) => expect(normalizeBdPhone(input)).toBe(out));

  it.each(["0171234567", "01212345678", "1712345678", "abc", ""])("rejects %s", (input) =>
    expect(normalizeBdPhone(input)).toBeNull(),
  );
});

describe("email", () => {
  it("checks the shape only", () => {
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("not an email")).toBe(false);
  });
});

describe("order intent", () => {
  it.each([
    "অর্ডার করতে চাই",
    "আমি এটা অর্ডার দিতে চাই",
    "এটা নিতে চাই",
    "আমি ২টা নিব",
    "order korte chai",
    "ami order dibo",
    "amr 2 ta nibo",
    "Order confirm",
    "I want to order this",
    "how can I order?",
    "order please",
    // How customers really type it
    "Ordar dibo",
    "Ordar template?",
    "ordr korbo",
    "odar dimu",
    "অডার দিব",
    "অরডার করতে চাই",
    "অর্ডার ফর্ম দেন",
  ])("yes: %s", (t) => expect(wantsToOrder(t)).toBe(true));

  it.each([
    "দাম কত?",
    "price koto?",
    "Where is my order?",
    "order kobe pabo?",
    "delivery charge koto",
    "oder dibo na",
    "ordar ta kobe pabo?",
    "",
  ])("no: %s", (t) => expect(wantsToOrder(t)).toBe(false));
});

describe("order button message", () => {
  it("names the product and price when there is one", () => {
    expect(buttonText("bn", { name: "Helmet", price: 1500 })).toMatch(/^Helmet — ৳1,500\n/);
    expect(buttonText("en", null)).toBe("Tap Order Now to place your order 👇");
  });

  it("tells a customer who already ordered that the order stays", () => {
    expect(alreadyOrderedReply("bn", "1005")).toContain("#1005");
    expect(alreadyOrderedReply("en", "1005")).toMatch(/^Your order #1005 has already been placed/);
  });

  it("keeps button titles within Meta's 20 characters", () => {
    for (const t of Object.values(BUTTON_TITLES)) expect([...t].length).toBeLessThanOrEqual(20);
  });

  it("has every page word in both languages", () => {
    expect(Object.keys(CHECKOUT_TEXT.bn).sort()).toEqual(Object.keys(CHECKOUT_TEXT.en).sort());
  });
});

describe("Cancel taps in a webhook delivery", () => {
  it("picks only the order button's Cancel", () => {
    const taps = cancelTaps({
      entry: [
        {
          id: "PAGE",
          messaging: [
            { sender: { id: "PSID" }, postback: { payload: CANCEL_ORDER_PAYLOAD, mid: "m1" } },
            { sender: { id: "PSID" }, postback: { payload: "GET_STARTED", mid: "m2" } },
            { sender: { id: "PSID" } },
          ],
        },
      ],
    });
    expect(taps).toEqual([{ pageId: "PAGE", psid: "PSID", mid: "m1" }]);
  });
});

describe("AI order button setting", () => {
  it("defaults to ON when unset or null", () => {
    expect(isAiButtonOn(null)).toBe(true);
    expect(isAiButtonOn(undefined)).toBe(true);
  });

  it("respects explicit true or false", () => {
    expect(isAiButtonOn(true)).toBe(true);
    expect(isAiButtonOn("true")).toBe(true);
    expect(isAiButtonOn(false)).toBe(false);
    expect(isAiButtonOn("false")).toBe(false);
  });
});
