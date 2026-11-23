// [SALES · Ahasanul] Sales: shared types and pure rules for the customer
// record (found by phone number) and the sales numbers. No server code here.

/** A customer's other orders, found by their phone number. */
export type CustomerRecord = {
  orders: number;
  pending: number;
  delivered: number;
  cancelled: number;
  returned: number;
  /** Taka of the orders that count as sold. */
  spent: number;
  last_order_at: string | null;
};

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * The part of a phone number that names the customer: its last 10 digits, so
 * 01711-000000, +8801711000000 and ০১৭১১০০০০০০ are one customer. Null when
 * it has fewer than 6 digits (too little to tell people apart).
 */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "")
    .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
    .replace(/\D/g, "");
  return digits.length >= 6 ? digits.slice(-10) : null;
}

/** The same key in SQL, for a phone column. Must stay as written: the index
 *  orders_workspace_phone_key_idx is built on exactly this. */
export function phoneKeySql(column: string): string {
  return `right(regexp_replace(translate(coalesce(${column}, ''), '${BANGLA_DIGITS}', '0123456789'), '\\D', '', 'g'), 10)`;
}

export type CustomerFlag = "new" | "risky" | null;

/**
 * What the team should notice: a first-time customer, or one whose orders were
 * cancelled or returned at least half the time. Null without a record (no
 * usable phone number).
 */
export function customerFlag(r: CustomerRecord | null | undefined): CustomerFlag {
  if (!r) return null;
  if (r.orders === 0) return "new";
  const bad = r.cancelled + r.returned;
  return bad > 0 && bad * 2 >= r.orders ? "risky" : null;
}

/** One way a customer ordered: through which Page, and how. */
export type CustomerChannel = {
  /** The Page (shop) name; null for an order not tied to a Page. */
  page: string | null;
  source: Exclude<OrderSource, "all"> | null;
};

/** A row of the Customers list. */
export type CustomerRow = CustomerRecord & {
  phone: string;
  name: string | null;
  /** Each Page and way (team chat, Order button, shop website) they ordered through. */
  from: CustomerChannel[];
};

export const CUSTOMER_SORTS = ["recent", "spent", "orders", "returned"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

type Cell = string | number | null;

// ---------------------------------------------------------------------------
// The Shop page's filter: days, one Page (shop) and where the orders came from.

export const ORDER_SOURCES = ["all", "team", "button", "shop"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

/** Short names for where an order came from (chips, charts). */
export const SOURCE_SHORT: Record<Exclude<OrderSource, "all">, string> = {
  team: "Chat (team)",
  button: "Order button",
  shop: "Shop website",
};

export const SOURCE_LABEL: Record<OrderSource, string> = {
  all: "All orders",
  team: "Made by the team",
  button: "Messenger Order button",
  shop: "Shop link",
};

export type SalesFilter = {
  /** YYYY-MM-DD, both included, Bangladesh days. */
  from: string;
  to: string;
  /** One Page only. */
  integrationId?: string;
  source: OrderSource;
};

// ---------------------------------------------------------------------------
// Sales numbers

export type SalesTotals = {
  /** Orders made in the range, every status. */
  orders: number;
  /** Orders that count as sold, and their taka. */
  sold: number;
  sales: number;
  delivered: number;
  deliveredAmount: number;
  pending: number;
  cancelled: number;
  returned: number;
};

export type SalesDay = { day: string; sales: number; orders: number };
export type SalesGroup = { id: string | null; name: string; orders: number; sales: number };
export type SalesProduct = { name: string; qty: number; sales: number };

/** Orders of one status (every status, for the status chart). */
export type SalesStatusCount = { status: string; orders: number };
/** Orders and sales by where they came from. `orders`: every status; `sales`: sold ones. */
export type SalesSourceCount = {
  source: Exclude<OrderSource, "all"> | null;
  orders: number;
  sales: number;
};

export type SalesReport = {
  totals: SalesTotals;
  days: SalesDay[];
  pages: SalesGroup[];
  products: SalesProduct[];
  people: SalesGroup[];
  statuses: SalesStatusCount[];
  sources: SalesSourceCount[];
};

/** The day with the most sales (null when nothing sold). */
export function bestDay(days: SalesDay[]): SalesDay | null {
  let best: SalesDay | null = null;
  for (const d of days) if (d.sales > 0 && (!best || d.sales > best.sales)) best = d;
  return best;
}

/** Each shop's numbers over some days (the Shops tab). */
export type ShopStats = {
  integrationId: string;
  orders: number;
  sold: number;
  sales: number;
  pending: number;
  customers: number;
  /** Orders placed on the shop website. */
  shopOrders: number;
  last_order_at: string | null;
  /** Sales by day, only days that sold. */
  days: SalesDay[];
  /** The top 3 products by sales. */
  top: SalesProduct[];
};

/** Average taka of a sold order. */
export function averageOrder(t: SalesTotals): number {
  return t.sold ? t.sales / t.sold : 0;
}

/** Share of the range's orders that were cancelled, as a percentage. */
export function cancelRate(t: SalesTotals): number {
  return t.orders ? (t.cancelled / t.orders) * 100 : 0;
}

/** Share of the parcels that reached the end (delivered or back) that came back. */
export function returnRate(t: SalesTotals): number {
  const ended = t.delivered + t.returned;
  return ended ? (t.returned / ended) * 100 : 0;
}

/** A product's sales in the filter's orders (Products tab). */
export type SoldProduct = {
  /** What finds this product's orders: its Inventory id, or "name:<name>". */
  key: string;
  /** The Inventory product; null for an item typed in by hand. */
  id: string | null;
  name: string;
  sku: string | null;
  qty: number;
  sales: number;
  orders: number;
  last_sold_at: string | null;
};

export const PRODUCT_SORTS = ["sales", "qty", "orders", "recent"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

/** The key of an order line's product, the same as SoldProduct.key. */
export function itemKey(item: { catalog_item_id: string | null; name: string }): string {
  return item.catalog_item_id ?? `name:${item.name.toLowerCase()}`;
}

/** One order in a product's or customer's orders list (every status). */
export type SalesOrder = {
  id: string;
  order_number: string;
  created_at: string;
  status: string;
  items: { catalog_item_id: string | null; name: string; price: number; qty: number }[];
  total: number;
  delivery_charge: number;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  page: string | null;
  source: Exclude<OrderSource, "all"> | null;
  made_by: string | null;
};

/** Only one product's or one customer's orders (picked on Products or Customers). */
export type OrdersFocus =
  | { kind: "product"; key: string; label: string }
  | { kind: "customer"; phone: string; label: string };

/** The most customers the Customers tab shows at once. */
export const MAX_CUSTOMERS = 1000;

/** The most orders a product's or customer's orders list (and its Excel) shows at once. */
export const MAX_SALES_ORDERS = 2000;

/**
 * A product's or customer's orders as spreadsheet rows: one row per product line, the order's
 * details on each, so it sorts and adds up in Excel.
 */
export function orderRows(orders: SalesOrder[], statusLabel: Record<string, string>): Cell[][] {
  const head: Cell[] = [
    "Order",
    "Date",
    "Status",
    "Page",
    "From",
    "Customer",
    "Phone",
    "Address",
    "Product",
    "Price (৳)",
    "Qty",
    "Line (৳)",
    "Delivery (৳)",
    "Order total (৳)",
    "Made by",
  ];
  const rows: Cell[][] = [head];
  for (const o of orders) {
    const date = o.created_at.slice(0, 10);
    const lines = o.items.length ? o.items : [null];
    lines.forEach((it, i) => {
      rows.push([
        o.order_number,
        date,
        statusLabel[o.status] ?? o.status,
        o.page,
        o.source ? SOURCE_LABEL[o.source] : null,
        o.customer_name,
        o.phone,
        o.address,
        it?.name ?? null,
        it ? it.price : null,
        it ? it.qty : null,
        it ? it.price * it.qty : null,
        // The order's own numbers once, on its first line, so the sums stay right.
        i === 0 ? o.delivery_charge : null,
        i === 0 ? o.total : null,
        o.made_by,
      ]);
    });
  }
  return rows;
}

/** Every day from `from` to `to` (YYYY-MM-DD, both included), with the days
 *  that had no sale as 0, so the chart has no gaps. */
export function fillDays(from: string, to: string, days: SalesDay[]): SalesDay[] {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const out: SalesDay[] = [];
  const end = new Date(`${to}T00:00:00Z`);
  for (let d = new Date(`${from}T00:00:00Z`); d <= end && out.length < 400;) {
    const key = d.toISOString().slice(0, 10);
    out.push(byDay.get(key) ?? { day: key, sales: 0, orders: 0 });
    d = new Date(d.getTime() + 86_400_000);
  }
  return out;
}

/**
 * The Sales report as spreadsheet rows (Excel download), and which rows are
 * headings (bold). `products`: every sold product (else the report's top 10);
 * `scope`: what the filter picked ("All pages · Shop link").
 */
export function reportRows(
  report: SalesReport,
  range: { from: string; to: string },
  products?: SoldProduct[],
  scope = "",
): { rows: Cell[][]; bold: number[] } {
  const t = report.totals;
  const bold: number[] = [0];
  const heading = (cells: Cell[]): Cell[] => {
    bold.push(rows.length);
    return cells;
  };
  const rows: Cell[][] = [];
  rows.push(["Sales report", `${range.from} to ${range.to}`, scope || null]);
  rows.push(
    [],
    ["Sales (৳)", t.sales],
    ["Sold orders", t.sold],
    ["All orders", t.orders],
    ["Average order (৳)", Math.round(averageOrder(t) * 100) / 100],
    ["Delivered orders", t.delivered],
    ["Delivered (৳)", t.deliveredAmount],
    ["Pending", t.pending],
    ["Cancelled", t.cancelled],
    ["Returned", t.returned],
    [],
  );
  rows.push(heading(["Day", "Orders", "Sales (৳)"]));
  rows.push(...report.days.map((d) => [d.day, d.orders, d.sales]), []);
  rows.push(heading(["Page", "Orders", "Sales (৳)"]));
  rows.push(...report.pages.map((p) => [p.name, p.orders, p.sales]), []);
  if (products) {
    rows.push(heading(["Product", "Code", "Quantity", "Orders", "Sales (৳)"]));
    rows.push(...products.map((p) => [p.name, p.sku, p.qty, p.orders, p.sales]), []);
  } else {
    rows.push(heading(["Product", "Quantity", "Sales (৳)"]));
    rows.push(...report.products.map((p) => [p.name, p.qty, p.sales]), []);
  }
  rows.push(heading(["Made by", "Orders", "Sales (৳)"]));
  rows.push(...report.people.map((p) => [p.name, p.orders, p.sales]));
  return { rows, bold };
}
