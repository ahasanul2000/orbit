// [ORDERS · Ahasanul]
import { describe, expect, it } from "vitest";

import { canAccessNavItem, getDefaultRouteForUser } from "@/features/users/permissions";
import { DEFAULT_HELPER_PERMISSIONS } from "@/features/users/types";
import { NAV_ITEMS } from "@/lib/navigation";

import {
  DEFAULT_TEMPLATES,
  OPT_OUT_PATTERN,
  MESSAGE_STATUSES,
  REPLY_WINDOW_HOURS,
  itemsTotal,
  fieldValues,
  renderMetaText,
  renderTemplate,
  toMetaTemplate,
  withDefaults,
  type OrderItem,
} from "../types";

const items: OrderItem[] = [
  { catalog_item_id: null, name: "Helmet", price: 1500, qty: 2 },
  { catalog_item_id: null, name: "Gloves", price: 450.5, qty: 1 },
];

describe("order totals", () => {
  it("adds price × quantity", () => {
    expect(itemsTotal(items)).toBe(3450.5);
    expect(itemsTotal([])).toBe(0);
  });
});

describe("customer message", () => {
  const order = {
    customer_name: "Rahim",
    order_number: "1024",
    total: 3570.5,
    items,
    language: "bn" as const,
  };

  it("fills in every field", () => {
    expect(renderTemplate("{name} #{order} ৳{total} — {items}", order)).toBe(
      "Rahim #1024 ৳3,570.5 — Helmet × 2, Gloves × 1",
    );
  });

  it("has a polite fallback when the name is missing", () => {
    expect(renderTemplate("{name}", { ...order, customer_name: " " })).toBe("গ্রাহক");
    expect(renderTemplate("{name}", { ...order, customer_name: null, language: "en" })).toBe(
      "there",
    );
  });

  it("every default message is an order update in both languages", () => {
    for (const s of MESSAGE_STATUSES) {
      expect(DEFAULT_TEMPLATES[s].bn).toContain("{order}");
      expect(DEFAULT_TEMPLATES[s].en).toContain("{order}");
    }
  });
});

describe("templates", () => {
  it("uses the default text, switched on, where nothing is saved", () => {
    const own = { status: "paid" as const, body_bn: "x", body_en: "y", is_enabled: false };
    const list = withDefaults([own]);
    expect(list.map((t) => t.status)).toEqual([...MESSAGE_STATUSES]);
    expect(list.find((t) => t.status === "paid")).toEqual(own);
    expect(list.find((t) => t.status === "shipped")).toMatchObject({
      body_en: DEFAULT_TEMPLATES.shipped.en,
      is_enabled: true,
    });
  });
});

describe("reply window", () => {
  it("is 24 hours on Meta channels and has no limit on web chat", () => {
    expect(REPLY_WINDOW_HOURS.messenger).toBe(24);
    expect(REPLY_WINDOW_HOURS.instagram).toBe(24);
    expect(REPLY_WINDOW_HOURS.whatsapp).toBe(24);
    expect(REPLY_WINDOW_HOURS.webchat).toBeNull();
  });
});

describe("Orders permission", () => {
  const orders = NAV_ITEMS.find((i) => i.to === "/orders")!;
  const helper = (perms: Partial<typeof DEFAULT_HELPER_PERMISSIONS>) => (p: string) =>
    ({ ...DEFAULT_HELPER_PERMISSIONS, ...perms })[p as keyof typeof DEFAULT_HELPER_PERMISSIONS];

  it("is off for a new helper", () => {
    expect(DEFAULT_HELPER_PERMISSIONS.orders).toBe(false);
  });

  it("shows the menu to the owner and to helpers with Orders only", () => {
    expect(canAccessNavItem(orders, true, () => false)).toBe(true);
    expect(canAccessNavItem(orders, false, helper({}))).toBe(false);
    expect(canAccessNavItem(orders, false, helper({ orders: true }))).toBe(true);
  });

  it("sends an Orders-only helper to the Orders page", () => {
    expect(getDefaultRouteForUser(false, helper({ inbox: false, orders: true }))).toBe("/orders");
  });
});

describe("Meta templates (after 24 hours)", () => {
  it("every default English message is accepted by Meta's rules", () => {
    for (const s of MESSAGE_STATUSES)
      expect(toMetaTemplate(s, DEFAULT_TEMPLATES[s].en).ok).toBe(true);
  });

  it("turns {fields} into Meta's {{fields}} and lists them", () => {
    const r = toMetaTemplate("confirmed", "Hi {name}, order #{order} is ৳{total}. Thanks!");
    expect(r.ok && r.draft.text).toBe("Hi {{name}}, order #{{order}} is ৳{{total}}. Thanks!");
    expect(r.ok && r.draft.params).toEqual(["name", "order", "total"]);
    expect(r.ok && r.draft.name).toMatch(/^orbit_order_confirmed_[a-z0-9]{1,6}$/);
  });

  it("an edited text gets a new name; the same text keeps its name", () => {
    const a = toMetaTemplate("paid", "Paid {order}. Thanks!");
    const b = toMetaTemplate("paid", "Paid {order}. Thanks!");
    const c = toMetaTemplate("paid", "Payment for {order} received. Thanks!");
    expect(a.ok && b.ok && a.draft.name === b.draft.name).toBe(true);
    expect(a.ok && c.ok && a.draft.name !== c.draft.name).toBe(true);
  });

  it("refuses what Meta refuses: a field at the start or end, unknown fields", () => {
    expect(toMetaTemplate("paid", "{name}, paid.").ok).toBe(false);
    expect(toMetaTemplate("paid", "Your order is {order}").ok).toBe(false);
    expect(toMetaTemplate("paid", "Hi {phone}, paid.").ok).toBe(false);
  });

  it("fills a Meta template the same way as ours", () => {
    const order = {
      customer_name: "Rahim",
      order_number: "1024",
      total: 1500,
      items,
      language: "en" as const,
    };
    expect(renderMetaText("Hi {{name}}, #{{order}} ৳{{total}}.", fieldValues(order))).toBe(
      renderTemplate("Hi {name}, #{order} ৳{total}.", order),
    );
  });
});

describe("customer asks to stop", () => {
  const re = new RegExp(OPT_OUT_PATTERN, "i");
  it("matches a message that is only stop / বন্ধ", () => {
    for (const m of ["STOP", " stop! ", "Unsubscribe", "বন্ধ", "বন্ধ করুন।", "message dio na"]) {
      expect(re.test(m)).toBe(true);
    }
  });
  it("doesn't match ordinary messages", () => {
    for (const m of ["don't stop the delivery", "bus stop er kache", "kobe pabo?"]) {
      expect(re.test(m)).toBe(false);
    }
  });
});
