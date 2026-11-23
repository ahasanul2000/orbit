// [SALES · Ahasanul]
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db.server", () => ({ sql: vi.fn(), transaction: vi.fn() }));

import { sql } from "@/lib/db.server";
import { canMoveTo, hasMessage, SOLD_STATUSES, STATUS_TARGETS } from "@/features/orders/types";

import { OTHER_COLOR, pageColor, SERIES } from "../colors";
import { nextSort, pageCount, pageWindow, sortRows } from "../table";

import {
  averageOrder,
  bestDay,
  cancelRate,
  customerFlag,
  fillDays,
  itemKey,
  orderRows,
  phoneKey,
  reportRows,
  returnRate,
  type CustomerRecord,
  type SalesFilter,
  type SalesOrder,
  type SalesReport,
} from "../types";

const {
  customerByPhone,
  listCustomers,
  listSalesOrders,
  listSoldProducts,
  salesReport,
  shopStats,
  countPending,
  CUSTOMER_MADE,
} = await import("../sales.server");

const NOV: SalesFilter = { from: "2026-11-01", to: "2026-11-30", source: "all" };

const record = (r: Partial<CustomerRecord>): CustomerRecord => ({
  orders: 0,
  pending: 0,
  delivered: 0,
  cancelled: 0,
  returned: 0,
  spent: 0,
  last_order_at: null,
  ...r,
});

describe("order statuses", () => {
  it("never moves an order back to Pending", () => {
    expect(STATUS_TARGETS).not.toContain("pending");
  });

  it("confirms or cancels a Pending order", () => {
    expect(canMoveTo("pending", "confirmed")).toBe(true);
    expect(canMoveTo("pending", "cancelled")).toBe(true);
  });

  it("returns only a parcel that went out", () => {
    expect(canMoveTo("shipped", "returned")).toBe(true);
    expect(canMoveTo("delivered", "returned")).toBe(true);
    expect(canMoveTo("pending", "returned")).toBe(false);
    expect(canMoveTo("confirmed", "returned")).toBe(false);
    expect(canMoveTo("returned", "returned")).toBe(false);
  });

  it("sends no customer message for Pending or Returned", () => {
    expect(hasMessage("pending")).toBe(false);
    expect(hasMessage("returned")).toBe(false);
    expect(hasMessage("confirmed")).toBe(true);
  });

  it("counts as sold only from Confirmed to Delivered", () => {
    expect(SOLD_STATUSES).toEqual(["confirmed", "paid", "shipped", "delivered"]);
  });
});

describe("phoneKey", () => {
  it("is the same customer however the number is written", () => {
    const key = "1711000000";
    expect(phoneKey("01711000000")).toBe(key);
    expect(phoneKey("+880 1711-000000")).toBe(key);
    expect(phoneKey("8801711000000")).toBe(key);
    expect(phoneKey("০১৭১১০০০০০০")).toBe(key);
  });

  it("is null for too few digits", () => {
    expect(phoneKey("")).toBeNull();
    expect(phoneKey(null)).toBeNull();
    expect(phoneKey("12345")).toBeNull();
  });
});

describe("customerFlag", () => {
  it("has nothing to say without a record", () => {
    expect(customerFlag(null)).toBeNull();
  });

  it("calls a number with no other order new", () => {
    expect(customerFlag(record({}))).toBe("new");
  });

  it("warns when half the orders were cancelled or returned", () => {
    expect(customerFlag(record({ orders: 1, returned: 1 }))).toBe("risky");
    expect(customerFlag(record({ orders: 4, cancelled: 1, returned: 1 }))).toBe("risky");
  });

  it("is quiet for a good customer", () => {
    expect(customerFlag(record({ orders: 5, delivered: 4, returned: 1 }))).toBeNull();
  });
});

describe("sales numbers", () => {
  const totals = {
    orders: 10,
    sold: 6,
    sales: 6000,
    delivered: 3,
    deliveredAmount: 3000,
    pending: 1,
    cancelled: 2,
    returned: 1,
  };

  it("works out the average and the rates", () => {
    expect(averageOrder(totals)).toBe(1000);
    expect(cancelRate(totals)).toBe(20);
    expect(returnRate(totals)).toBe(25);
  });

  it("is zero, not NaN, with no orders", () => {
    const none = { ...totals, orders: 0, sold: 0, delivered: 0, returned: 0, cancelled: 0 };
    expect(averageOrder(none)).toBe(0);
    expect(cancelRate(none)).toBe(0);
    expect(returnRate(none)).toBe(0);
  });

  it("fills the days without a sale", () => {
    const days = fillDays("2026-11-01", "2026-11-03", [
      { day: "2026-11-02", sales: 500, orders: 1 },
    ]);
    expect(days).toEqual([
      { day: "2026-11-01", sales: 0, orders: 0 },
      { day: "2026-11-02", sales: 500, orders: 1 },
      { day: "2026-11-03", sales: 0, orders: 0 },
    ]);
  });

  it("makes the Excel rows with bold headings", () => {
    const report: SalesReport = {
      totals,
      days: [{ day: "2026-11-02", sales: 500, orders: 1 }],
      pages: [{ id: "i1", name: "Page A", orders: 1, sales: 500 }],
      products: [{ name: "Helmet", qty: 2, sales: 500 }],
      people: [{ id: null, name: CUSTOMER_MADE, orders: 1, sales: 500 }],
      statuses: [],
      sources: [],
    };
    const { rows, bold } = reportRows(report, { from: "2026-11-01", to: "2026-11-03" });
    expect(rows).toContainEqual(["Sales (৳)", 6000]);
    expect(rows).toContainEqual(["Helmet", 2, 500]);
    expect(bold.map((i) => rows[i][0])).toEqual([
      "Sales report",
      "Day",
      "Page",
      "Product",
      "Made by",
    ]);
  });

  it("puts every sold product in the Excel file when given", () => {
    const report: SalesReport = {
      totals,
      days: [],
      pages: [],
      products: [],
      people: [],
      statuses: [],
      sources: [],
    };
    const all = [
      {
        key: "p1",
        id: "p1",
        name: "Wrench",
        sku: "J113",
        qty: 3,
        sales: 705,
        orders: 2,
        last_sold_at: null,
      },
      {
        key: "name:typed item",
        id: null,
        name: "Typed item",
        sku: null,
        qty: 1,
        sales: 50,
        orders: 1,
        last_sold_at: null,
      },
    ];
    const { rows, bold } = reportRows(report, NOV, all, "Page A · Shop link");
    expect(rows[0]).toEqual(["Sales report", "2026-11-01 to 2026-11-30", "Page A · Shop link"]);
    expect(rows).toContainEqual(["Product", "Code", "Quantity", "Orders", "Sales (৳)"]);
    expect(rows).toContainEqual(["Wrench", "J113", 3, 2, 705]);
    expect(rows).toContainEqual(["Typed item", null, 1, 1, 50]);
    expect(bold.map((i) => rows[i][0])).toContain("Product");
  });
});

describe("orders as spreadsheet rows", () => {
  const order: SalesOrder = {
    id: "o1",
    order_number: "1042",
    created_at: "2026-11-20T08:00:00.000Z",
    status: "delivered",
    items: [
      { catalog_item_id: "p1", name: "Wrench", price: 235, qty: 2 },
      { catalog_item_id: null, name: "Gift box", price: 50, qty: 1 },
    ],
    total: 580,
    delivery_charge: 60,
    customer_name: "Rahim",
    phone: "01711000000",
    address: "Feni",
    page: "Open Space",
    source: "shop",
    made_by: null,
  };

  it("has one row per product line, the order's totals once", () => {
    const rows = orderRows([order], { delivered: "Delivered" });
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual([
      "1042",
      "2026-11-20",
      "Delivered",
      "Open Space",
      "Shop link",
      "Rahim",
      "01711000000",
      "Feni",
      "Wrench",
      235,
      2,
      470,
      60,
      580,
      null,
    ]);
    expect(rows[2].slice(8, 14)).toEqual(["Gift box", 50, 1, 50, null, null]);
  });

  it("keeps an order with no items as one row", () => {
    expect(orderRows([{ ...order, items: [] }], {})).toHaveLength(2);
  });

  it("keys a product the same way the server does", () => {
    expect(itemKey({ catalog_item_id: "p1", name: "Wrench" })).toBe("p1");
    expect(itemKey({ catalog_item_id: null, name: "Gift Box" })).toBe("name:gift box");
  });
});

describe("who sees what", () => {
  const run = vi.mocked(sql);

  it("counts only a helper's channels (and orders with none)", async () => {
    run.mockResolvedValue({ rows: [] } as never);
    await countPending("w1", ["i1"]);
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", ["i1"]]);
    expect(String(run.mock.calls.at(-1)?.[0])).toContain(
      "o.integration_id is null or o.integration_id = any($2::uuid[])",
    );
    await countPending("w1", null);
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1"]);
    expect(String(run.mock.calls.at(-1)?.[0])).not.toContain("any(");
  });

  it("limits the report and the customers to the helper's channels", async () => {
    run.mockResolvedValue({ rows: [] } as never);
    run.mockClear();
    await salesReport("w1", ["i1"], NOV);
    expect(run).toHaveBeenCalledTimes(7);
    for (const call of run.mock.calls) {
      expect(call[1]).toEqual(["w1", "2026-11-01", "2026-11-30", ["i1"]]);
      expect(String(call[0])).toContain("o.integration_id = any($4::uuid[])");
    }
    await listCustomers("w1", ["i1"], { ...NOV, sort: "recent" });
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", "2026-11-01", "2026-11-30", ["i1"]]);
    await listSoldProducts("w1", ["i1"], { ...NOV, sort: "sales" });
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", "2026-11-01", "2026-11-30", ["i1"]]);
    expect(String(run.mock.calls.at(-1)?.[0])).toContain("o.integration_id = any($4::uuid[])");
  });

  it("shows one Page's shop on its own", async () => {
    run.mockResolvedValue({ rows: [] } as never);
    run.mockClear();
    await salesReport("w1", null, { ...NOV, integrationId: "page-a" });
    for (const call of run.mock.calls) {
      expect(call[1]).toEqual(["w1", "2026-11-01", "2026-11-30", "page-a"]);
      expect(String(call[0])).toContain("o.integration_id = $4");
    }
    await listCustomers("w1", null, { ...NOV, integrationId: "page-a", sort: "recent" });
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", "2026-11-01", "2026-11-30", "page-a"]);
    await listSoldProducts("w1", null, { ...NOV, integrationId: "page-a", sort: "qty" });
    expect(String(run.mock.calls.at(-1)?.[0])).toContain("o.integration_id = $4");
  });

  it("tells where the orders came from", async () => {
    run.mockResolvedValue({ rows: [] } as never);
    const sqlFor = async (source: SalesFilter["source"]) => {
      await listSoldProducts("w1", null, { ...NOV, source, sort: "sales" });
      return String(run.mock.calls.at(-1)?.[0]);
    };
    expect(await sqlFor("team")).toContain("o.created_by is not null");
    expect(await sqlFor("button")).toContain(
      "o.created_by is null and o.conversation_id is not null",
    );
    expect(await sqlFor("shop")).toContain(
      "o.created_by is null and o.conversation_id is null and o.integration_id is not null",
    );
    expect(await sqlFor("all")).not.toContain("o.created_by is");
  });

  it("looks up a phone number by its key", async () => {
    run.mockResolvedValue({ rows: [] } as never);
    expect(await customerByPhone("w1", null, "12")).toBeNull();
    await customerByPhone("w1", null, "+8801711000000");
    expect(run.mock.calls.at(-1)?.[1]).toEqual(["w1", "1711000000"]);
  });

  it("finds one product's or one customer's orders", async () => {
    run.mockResolvedValue({ rows: [] } as never);
    await listSalesOrders("w1", ["i1"], { ...NOV, product: "p1", status: "returned" });
    const [text, params] = run.mock.calls.at(-1)!;
    expect(params).toEqual(["w1", "2026-11-01", "2026-11-30", ["i1"], "returned", "p1"]);
    expect(String(text)).toContain("o.integration_id = any($4::uuid[])");
    expect(String(text)).toContain("'name:' || lower(it->>'name')) = $6");
    await listSalesOrders("w1", null, { ...NOV, phone: "+880 1711-000000" });
    const [, byPhone] = run.mock.calls.at(-1)!;
    expect(byPhone).toEqual(["w1", "2026-11-01", "2026-11-30", "1711000000"]);
    run.mockClear();
    expect(await listSalesOrders("w1", null, { ...NOV, phone: "12" })).toEqual([]);
    expect(run).not.toHaveBeenCalled();
  });

  it("names orders no one on the team made", async () => {
    run.mockReset();
    run
      .mockResolvedValueOnce({ rows: [{}] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({
        rows: [{ id: null, name: null, orders: "2", sales: "900" }],
      } as never)
      .mockResolvedValueOnce({ rows: [{ status: "pending", orders: "3" }] } as never)
      .mockResolvedValueOnce({
        rows: [{ source: "shop", orders: "4", sales: "1200" }],
      } as never);
    const r = await salesReport("w1", null, NOV);
    expect(r.people).toEqual([{ id: null, name: CUSTOMER_MADE, orders: 2, sales: 900 }]);
    expect(r.totals.sales).toBe(0);
    expect(r.statuses).toEqual([{ status: "pending", orders: 3 }]);
    expect(r.sources).toEqual([{ source: "shop", orders: 4, sales: 1200 }]);
  });

  it("lists each way a customer ordered through", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      rows: [
        {
          phone: "01711000000",
          name: "Rahim",
          from: [{ page: "Page A", source: "shop" }],
          record: record({ orders: 1 }),
        },
        { phone: "01811000000", name: null, from: null, record: record({ orders: 1 }) },
      ],
    } as never);
    const rows = await listCustomers("w1", null, { ...NOV, sort: "recent" });
    expect(rows[0].from).toEqual([{ page: "Page A", source: "shop" }]);
    expect(rows[1].from).toEqual([]);
    expect(String(run.mock.calls.at(-1)?.[0])).toContain("jsonb_agg(distinct jsonb_build_object");
  });

  it("gives each shop its numbers, days and top products", async () => {
    run.mockReset();
    run
      .mockResolvedValueOnce({
        rows: [
          {
            id: "i1",
            orders: "5",
            sold: "3",
            sales: "1500",
            pending: "1",
            customers: "4",
            shop_orders: "2",
            last_order_at: new Date("2026-11-20T10:00:00Z"),
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          { id: "i1", day: "2026-11-20", sales: "1500", orders: "3" },
          { id: "i2", day: "2026-11-20", sales: "99", orders: "1" },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [{ id: "i1", name: "Helmet", qty: "3", sales: "1500" }],
      } as never);
    const [s] = await shopStats("w1", ["i1"], { from: "2026-11-01", to: "2026-11-30" });
    expect(s).toEqual({
      integrationId: "i1",
      orders: 5,
      sold: 3,
      sales: 1500,
      pending: 1,
      customers: 4,
      shopOrders: 2,
      last_order_at: "2026-11-20T10:00:00.000Z",
      days: [{ day: "2026-11-20", sales: 1500, orders: 3 }],
      top: [{ name: "Helmet", qty: 3, sales: 1500 }],
    });
    for (const call of run.mock.calls) {
      expect(call[1]).toEqual(["w1", "2026-11-01", "2026-11-30", ["i1"]]);
    }
  });
});

describe("best day and colours", () => {
  it("picks the day with the most sales, none when nothing sold", () => {
    expect(
      bestDay([
        { day: "2026-11-01", sales: 100, orders: 1 },
        { day: "2026-11-02", sales: 300, orders: 2 },
        { day: "2026-11-03", sales: 300, orders: 1 },
      ])?.day,
    ).toBe("2026-11-02");
    expect(bestDay([{ day: "2026-11-01", sales: 0, orders: 0 }])).toBeNull();
  });

  it("keeps a Page's colour by its place in the Page list", () => {
    expect(pageColor("b", ["a", "b"])).toBe(SERIES[1]);
    expect(pageColor(null, ["a"])).toBe(OTHER_COLOR);
    expect(pageColor("z", ["a"])).toBe(OTHER_COLOR);
  });
});

describe("data table", () => {
  it("sorts by a click: first way, the other way, then back to the list's order", () => {
    expect(nextSort(null, "total", "desc")).toEqual({ key: "total", dir: "desc" });
    expect(nextSort({ key: "total", dir: "desc" }, "total", "desc")).toEqual({
      key: "total",
      dir: "asc",
    });
    expect(nextSort({ key: "total", dir: "asc" }, "total", "desc")).toBeNull();
    expect(nextSort({ key: "total", dir: "asc" }, "name")).toEqual({ key: "name", dir: "asc" });
  });

  it("sorts numbers, text and dates, empty ones last", () => {
    const rows = [{ v: 5 }, { v: null }, { v: 20 }, { v: 3 }];
    expect(sortRows(rows, (r) => r.v, "asc").map((r) => r.v)).toEqual([3, 5, 20, null]);
    expect(sortRows(rows, (r) => r.v, "desc").map((r) => r.v)).toEqual([20, 5, 3, null]);
    const names = [{ v: "#1010" }, { v: "#1002" }, { v: "" }];
    expect(sortRows(names, (r) => r.v, "asc").map((r) => r.v)).toEqual(["#1002", "#1010", ""]);
  });

  it("keeps equal rows in the list's own order", () => {
    const rows = [
      { id: "a", v: 1 },
      { id: "b", v: 1 },
      { id: "c", v: 0 },
    ];
    expect(sortRows(rows, (r) => r.v, "desc").map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("counts pages and picks the page numbers to show", () => {
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(51, 25)).toBe(3);
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 20)).toEqual([1, 2, 3, 4, "…", 20]);
    expect(pageWindow(10, 20)).toEqual([1, "…", 9, 10, 11, "…", 20]);
    expect(pageWindow(20, 20)).toEqual([1, "…", 17, 18, 19, 20]);
  });
});
