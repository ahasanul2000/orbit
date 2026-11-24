// [SHOP · Ahasanul]
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db.server", () => ({ sql: vi.fn(), transaction: vi.fn() }));

import { sql } from "@/lib/db.server";
import { NAV_ITEMS } from "@/lib/navigation";
import { canAccessNavItem, canAccessPath } from "@/features/users/permissions";
import type { HelperUserPermissions } from "@/features/users/types";

import { planStock, wantedStock } from "../stock";
import { SLUG_PATTERN, slugify } from "../types";

const { listShopPages, setShopPhone, toShopProduct } = await import("../shop.server");

const item = (id: string, qty: number) => ({ catalog_item_id: id, name: id, price: 10, qty });
const stock = (id: string, n: number, track = true) => ({
  id,
  name: id.toUpperCase(),
  track_stock: track,
  stock_quantity: n,
});

describe("wantedStock", () => {
  it("adds up each product's quantity", () => {
    expect(wantedStock("confirmed", [item("a", 2), item("b", 1), item("a", 3)])).toEqual({
      a: 5,
      b: 1,
    });
  });

  it("holds nothing while pending, cancelled or returned", () => {
    expect(wantedStock("cancelled", [item("a", 2)])).toEqual({});
    expect(wantedStock("pending", [item("a", 2)])).toEqual({});
    expect(wantedStock("returned", [item("a", 2)])).toEqual({}); // [SALES · Ahasanul]
  });

  it("holds stock for every other status", () => {
    for (const s of ["confirmed", "paid", "shipped", "delivered"]) {
      expect(wantedStock(s, [item("a", 1)])).toEqual({ a: 1 });
    }
  });

  it("skips typed-in items that aren't from Inventory", () => {
    expect(wantedStock("confirmed", [{ ...item("x", 1), catalog_item_id: null }])).toEqual({});
  });
});

describe("planStock", () => {
  it("takes stock for a new order", () => {
    const plan = planStock({}, { a: 2 }, [stock("a", 5)]);
    expect(plan.moves).toEqual([{ id: "a", take: 2 }]);
    expect(plan.next).toEqual({ a: 2 });
    expect(plan.short).toEqual([]);
  });

  it("puts it all back when cancelled", () => {
    const plan = planStock({ a: 2 }, {}, [stock("a", 3)]);
    expect(plan.moves).toEqual([{ id: "a", take: -2 }]);
    expect(plan.next).toEqual({});
  });

  it("moves only the difference after an edit", () => {
    const plan = planStock({ a: 2, b: 1 }, { a: 3 }, [stock("a", 3), stock("b", 0)]);
    expect(plan.moves).toEqual([
      { id: "a", take: 1 },
      { id: "b", take: -1 },
    ]);
    expect(plan.next).toEqual({ a: 3 });
  });

  it("does nothing the second time", () => {
    expect(planStock({ a: 2 }, { a: 2 }, [stock("a", 3)]).moves).toEqual([]);
  });

  it("reports products without enough stock", () => {
    const plan = planStock({}, { a: 4, b: 1 }, [stock("a", 3), stock("b", 1)]);
    expect(plan.short).toEqual([{ name: "A", left: 3 }]);
  });

  it("only checks what this change takes", () => {
    // Holding 2 already and stock 0 left: going from 2 to 2 is fine.
    expect(planStock({ a: 2 }, { a: 2 }, [stock("a", 0)]).short).toEqual([]);
  });

  it("leaves products that don't track stock alone", () => {
    const plan = planStock({}, { a: 5 }, [stock("a", 0, false)]);
    expect(plan).toEqual({ moves: [], next: {}, short: [] });
  });
});

describe("slugify", () => {
  it("makes a link-friendly name", () => {
    expect(slugify("Mitsubishi Marine Engine Bangladesh - ACI Marine")).toBe(
      "mitsubishi-marine-engine-bangladesh-aci",
    );
    expect(slugify("Foton Bangladesh - ACI Motors Ltd. ")).toBe("foton-bangladesh-aci-motors-ltd");
    expect(slugify("দোকান")).toBe("shop");
  });

  it("always passes the link check", () => {
    for (const name of [
      "A",
      "x--y--",
      "  Open Space  ",
      "দোকান",
      "Jungheinrich Bangladesh - ACI Motors Ltd. ",
    ]) {
      expect(SLUG_PATTERN.test(slugify(name))).toBe(true);
    }
  });
});

describe("toShopProduct", () => {
  const row = {
    id: "p1",
    name: "Engine oil",
    description: " Good oil ",
    category: "Oil",
    price: "850.00",
    compare_at_price: "1000.00",
    unit: "pcs",
    pricing_type: "fixed",
    track_stock: true,
    stock_quantity: 3,
    media: ["data:x", "https://example.com/a.jpg"],
  };

  it("maps an orderable product in stock", () => {
    expect(toShopProduct(row)).toEqual({
      id: "p1",
      name: "Engine oil",
      description: "Good oil",
      category: "Oil",
      price: 850,
      compareAt: 1000,
      unit: "pcs",
      image: "https://example.com/a.jpg",
      orderable: true,
      inStock: true,
      left: 3,
    });
  });

  it("can't be ordered without a fixed price above zero", () => {
    expect(toShopProduct({ ...row, price: "0" }).orderable).toBe(false);
    expect(toShopProduct({ ...row, pricing_type: "starting_from" }).orderable).toBe(false);
  });

  it("is out of stock at zero or below, unless stock isn't tracked", () => {
    expect(toShopProduct({ ...row, stock_quantity: 0 }).inStock).toBe(false);
    expect(toShopProduct({ ...row, stock_quantity: -2 }).left).toBe(0);
    expect(toShopProduct({ ...row, stock_quantity: 0, track_stock: false })).toMatchObject({
      inStock: true,
      left: null,
    });
  });

  it("hides a compare price that isn't higher", () => {
    expect(toShopProduct({ ...row, compare_at_price: "800" }).compareAt).toBeNull();
  });
});

describe("Shop page access", () => {
  const sales = NAV_ITEMS.find((i) => i.to === "/sales")!;
  const helper = (perms: Partial<HelperUserPermissions>) => (p: keyof HelperUserPermissions) =>
    perms[p] === true;

  it("is in the sidebar for the owner and helpers with Orders", () => {
    expect(sales).toBeDefined();
    expect(canAccessNavItem(sales, true, () => false)).toBe(true);
    expect(canAccessNavItem(sales, false, helper({ orders: true }))).toBe(true);
  });

  it("is hidden, and closed by its link, for helpers without Orders", () => {
    expect(canAccessNavItem(sales, false, helper({ inbox: true }))).toBe(false);
    expect(canAccessPath("/sales", false, helper({ inbox: true }))).toBe(false);
  });

  it("lists every Page for the owner and only assigned Pages for a helper", async () => {
    const run = vi.mocked(sql);
    run.mockResolvedValue({ rows: [] } as never);
    await listShopPages("w1", null);
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", null]);
    await listShopPages("w1", ["i1", "i2"]);
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", ["i1", "i2"]]);
    expect(String(run.mock.calls.at(-1)?.[0])).toContain("i.id::text = any($2::text[])");
  });
});

describe("shop phone number", () => {
  const run = vi.mocked(sql);

  it("saves it on the shop, only in the owner's workspace", async () => {
    run.mockResolvedValueOnce({ rowCount: 1, rows: [] } as never);
    await setShopPhone("w1", "i1", "01711000000");
    const [text, params] = run.mock.calls.at(-1)!;
    expect(String(text)).toContain("set phone = $3");
    expect(String(text)).toContain("workspace_id = $2");
    expect(params).toEqual(["i1", "w1", "01711000000"]);
  });

  it("asks to switch the shop on first when it doesn't exist yet", async () => {
    run.mockResolvedValueOnce({ rowCount: 0, rows: [] } as never);
    await expect(setShopPhone("w1", "i1", null)).rejects.toThrow("Switch this shop on once first");
  });
});
