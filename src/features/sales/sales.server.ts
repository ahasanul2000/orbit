// [SALES · Ahasanul] Database side of Sales: the customer record (a phone
// number's orders) and the sales numbers. Access is checked in
// sales.functions.ts (and orders.functions.ts) before anything here runs;
// `scope` is a helper's channels (null = everything, for the owner and the
// Super Admin). Like the Orders page, a helper also sees orders that aren't
// tied to any channel.

import { sql } from "@/lib/db.server";

import { SOLD_STATUSES } from "@/features/orders/types";

import {
  phoneKey,
  phoneKeySql,
  type CustomerChannel,
  type CustomerRecord,
  type CustomerRow,
  type CustomerSort,
  type OrderSource,
  type ProductSort,
  type SalesDay,
  type SalesFilter,
  type SalesGroup,
  type SalesOrder,
  type SalesProduct,
  type SalesReport,
  type SalesSourceCount,
  type SalesTotals,
  type ShopStats,
  type SoldProduct,
  MAX_CUSTOMERS,
  MAX_SALES_ORDERS,
} from "./types";

export type Scope = string[] | null;

/** Days are Bangladesh days, whatever the server's clock says. */
const ZONE = "Asia/Dhaka";

const SOLD_SQL = `array[${SOLD_STATUSES.map((s) => `'${s}'`).join(", ")}]::text[]`;

/** The record's numbers over the orders aliased `a`, for json_build_object. */
const recordFields = (a: string) => `
  'orders', count(*),
  'pending', count(*) filter (where ${a}.status = 'pending'),
  'delivered', count(*) filter (where ${a}.status = 'delivered'),
  'cancelled', count(*) filter (where ${a}.status = 'cancelled'),
  'returned', count(*) filter (where ${a}.status = 'returned'),
  'spent', coalesce(sum(${a}.total) filter (where ${a}.status = any(${SOLD_SQL})), 0),
  'last_order_at', max(${a}.created_at)`;

function scopeOn(alias: string, param: number | null): string {
  return param
    ? ` and (${alias}.integration_id is null or ${alias}.integration_id = any($${param}::uuid[]))`
    : "";
}

/** Where an order came from, told by who made it and whether it has a chat. */
const SOURCE_SQL: Record<Exclude<OrderSource, "all">, string> = {
  // Made by someone on the team (inbox Create order, Orders page New order).
  team: "o.created_by is not null",
  // The customer, from the Messenger order button (the checkout has the chat).
  button: "o.created_by is null and o.conversation_id is not null",
  // The customer, from a Page's public shop (no chat, but a Page).
  shop: "o.created_by is null and o.conversation_id is null and o.integration_id is not null",
};

/** Where an order came from, as 'team' / 'button' / 'shop' (null: none of them). */
const SOURCE_CASE = `case when ${SOURCE_SQL.team} then 'team'
                 when ${SOURCE_SQL.button} then 'button'
                 when ${SOURCE_SQL.shop} then 'shop' end`;

/** A Page's name, on integrations aliased `i`. */
const PAGE_NAME_SQL = "coalesce(i.metadata->>'display_name', i.provider)";

/** An order line's product key in SQL, the same as itemKey() in types.ts. */
const ITEM_KEY_SQL = "coalesce(it->>'catalog_item_id', 'name:' || lower(it->>'name'))";

/** The orders the Shop page's filter picks, on orders aliased `o`. */
function filterWhere(
  workspaceId: string,
  scope: Scope,
  f: SalesFilter,
): { where: string; params: unknown[] } {
  const params: unknown[] = [workspaceId, f.from, f.to];
  let where = `o.workspace_id = $1
      and o.created_at >= ($2::date)::timestamp at time zone '${ZONE}'
      and o.created_at < ($3::date + 1)::timestamp at time zone '${ZONE}'`;
  if (scope) {
    params.push(scope);
    where += scopeOn("o", params.length);
  }
  if (f.integrationId) {
    params.push(f.integrationId);
    where += ` and o.integration_id = $${params.length}`;
  }
  if (f.source !== "all") where += ` and ${SOURCE_SQL[f.source]}`;
  return { where, params };
}

/**
 * A select column: the customer's other orders (same phone number, this order
 * left out) as a CustomerRecord, or null when the order has no usable phone.
 * `scopeParam`: the query's parameter number holding the helper's channels.
 */
export function customerRecordColumn(orderAlias: string, scopeParam: number | null): string {
  const key = phoneKeySql(`${orderAlias}.phone`);
  return `case when length(${key}) >= 6 then (
      select json_build_object(${recordFields("c")})
        from public.orders c
       where c.workspace_id = ${orderAlias}.workspace_id and c.id <> ${orderAlias}.id
         and ${phoneKeySql("c.phone")} = ${key}${scopeOn("c", scopeParam)}
    ) end as customer`;
}

/** A phone number's orders (for a new order, before it exists). */
export async function customerByPhone(
  workspaceId: string,
  scope: Scope,
  phone: string,
): Promise<CustomerRecord | null> {
  const key = phoneKey(phone);
  if (!key) return null;
  const params: unknown[] = [workspaceId, key];
  if (scope) params.push(scope);
  const { rows } = await sql<{ record: CustomerRecord }>(
    `select json_build_object(${recordFields("c")}) as record
       from public.orders c
      where c.workspace_id = $1 and ${phoneKeySql("c.phone")} = $2${scopeOn("c", scope ? 3 : null)}`,
    params as never[],
  );
  return rows[0]?.record ?? null;
}

const SORT_SQL: Record<CustomerSort, string> = {
  recent: "max(o.created_at) desc",
  spent: "coalesce(sum(o.total) filter (where o.status = any(" + SOLD_SQL + ")), 0) desc",
  orders: "count(*) desc",
  returned:
    "count(*) filter (where o.status in ('returned', 'cancelled')) desc, max(o.created_at) desc",
};

/** Every customer (one per phone number) with their record over the filter's
 *  orders, and each Page and way they ordered through; at most MAX_CUSTOMERS. */
export async function listCustomers(
  workspaceId: string,
  scope: Scope,
  opts: SalesFilter & { search?: string; sort: CustomerSort },
): Promise<CustomerRow[]> {
  const { where, params } = filterWhere(workspaceId, scope, opts);
  let having = "";
  const search = opts.search?.trim();
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    having = ` having bool_or(o.customer_name ilike ${p} or o.phone ilike ${p})`;
  }
  const key = phoneKeySql("o.phone");
  const { rows } = await sql<{
    phone: string;
    name: string | null;
    from: CustomerChannel[] | null;
    record: CustomerRecord;
  }>(
    `select (array_agg(o.phone order by o.created_at desc))[1] as phone,
            (array_agg(o.customer_name order by o.created_at desc)
               filter (where coalesce(o.customer_name, '') <> ''))[1] as name,
            jsonb_agg(distinct jsonb_build_object('page', ${PAGE_NAME_SQL}, 'source', ${SOURCE_CASE}))
              as "from",
            json_build_object(${recordFields("o")}) as record
       from public.orders o
       left join public.integrations i on i.id = o.integration_id
      where ${where} and length(${key}) >= 6
      group by ${key}${having}
      order by ${SORT_SQL[opts.sort]}
      limit ${MAX_CUSTOMERS}`,
    params as never[],
  );
  return rows.map((r) => ({ ...r.record, phone: r.phone, name: r.name, from: r.from ?? [] }));
}

/** Who made an order that no one on the team made. */
export const CUSTOMER_MADE = "Customer (shop or Order button)";

/**
 * The sales numbers for a range of days (YYYY-MM-DD, both included, Bangladesh
 * days), one Page and one source if picked.
 */
export async function salesReport(
  workspaceId: string,
  scope: Scope,
  filter: SalesFilter,
): Promise<SalesReport> {
  const { where, params } = filterWhere(workspaceId, scope, filter);
  const sold = `o.status = any(${SOLD_SQL})`;
  const p = params as never[];
  const num = (v: unknown) => Number(v ?? 0);

  const [totals, days, pages, products, people, statuses, sources] = await Promise.all([
    sql<Record<keyof SalesTotals, string>>(
      `select count(*) as orders,
              count(*) filter (where ${sold}) as sold,
              coalesce(sum(o.total) filter (where ${sold}), 0) as sales,
              count(*) filter (where o.status = 'delivered') as delivered,
              coalesce(sum(o.total) filter (where o.status = 'delivered'), 0) as "deliveredAmount",
              count(*) filter (where o.status = 'pending') as pending,
              count(*) filter (where o.status = 'cancelled') as cancelled,
              count(*) filter (where o.status = 'returned') as returned
         from public.orders o where ${where}`,
      p,
    ),
    sql<{ day: string; sales: string; orders: string }>(
      `select to_char((o.created_at at time zone '${ZONE}')::date, 'YYYY-MM-DD') as day,
              coalesce(sum(o.total), 0) as sales, count(*) as orders
         from public.orders o where ${where} and ${sold}
        group by 1 order by 1`,
      p,
    ),
    sql<{ id: string | null; name: string; orders: string; sales: string }>(
      `select o.integration_id as id,
              coalesce(max(i.metadata->>'display_name'), max(i.provider), 'No page') as name,
              count(*) as orders, coalesce(sum(o.total), 0) as sales
         from public.orders o
         left join public.integrations i on i.id = o.integration_id
        where ${where} and ${sold}
        group by o.integration_id order by sales desc`,
      p,
    ),
    sql<{ name: string; qty: string; sales: string }>(
      `select max(it->>'name') as name,
              sum((it->>'qty')::numeric) as qty,
              sum((it->>'qty')::numeric * (it->>'price')::numeric) as sales
         from public.orders o, jsonb_array_elements(o.items) it
        where ${where} and ${sold} and jsonb_typeof(it) = 'object'
          and coalesce(it->>'name', '') <> ''
        group by coalesce(it->>'catalog_item_id', lower(it->>'name'))
        order by sales desc nulls last limit 10`,
      p,
    ),
    sql<{ id: string | null; name: string | null; orders: string; sales: string }>(
      `select o.created_by as id, max(pr.full_name) as name,
              count(*) as orders, coalesce(sum(o.total), 0) as sales
         from public.orders o
         left join public.profiles pr on pr.id = o.created_by
        where ${where} and ${sold}
        group by o.created_by order by sales desc`,
      p,
    ),
    sql<{ status: string; orders: string }>(
      `select o.status, count(*) as orders
         from public.orders o where ${where}
        group by o.status order by orders desc`,
      p,
    ),
    sql<{ source: SalesSourceCount["source"]; orders: string; sales: string }>(
      `select ${SOURCE_CASE} as source, count(*) as orders,
              coalesce(sum(o.total) filter (where ${sold}), 0) as sales
         from public.orders o where ${where}
        group by 1 order by orders desc`,
      p,
    ),
  ]);

  const t = totals.rows[0];
  const group = (r: { id: string | null; name: string | null; orders: string; sales: string }) => ({
    id: r.id,
    name: r.name ?? "",
    orders: num(r.orders),
    sales: num(r.sales),
  });
  return {
    totals: {
      orders: num(t?.orders),
      sold: num(t?.sold),
      sales: num(t?.sales),
      delivered: num(t?.delivered),
      deliveredAmount: num(t?.deliveredAmount),
      pending: num(t?.pending),
      cancelled: num(t?.cancelled),
      returned: num(t?.returned),
    },
    days: days.rows.map((r): SalesDay => ({
      day: r.day,
      sales: num(r.sales),
      orders: num(r.orders),
    })),
    pages: pages.rows.map(group),
    products: products.rows.map((r): SalesProduct => ({
      name: r.name,
      qty: num(r.qty),
      sales: num(r.sales),
    })),
    people: people.rows.map((r): SalesGroup => ({
      ...group(r),
      name: r.id ? r.name || "Team member" : CUSTOMER_MADE,
    })),
    statuses: statuses.rows.map((r) => ({ status: r.status, orders: num(r.orders) })),
    sources: sources.rows.map((r) => ({
      source: r.source,
      orders: num(r.orders),
      sales: num(r.sales),
    })),
  };
}

const PRODUCT_SORT_SQL: Record<ProductSort, string> = {
  sales: "sales desc nulls last, qty desc",
  qty: "qty desc nulls last, sales desc",
  orders: "orders desc, sales desc",
  recent: "last_sold_at desc",
};

/**
 * Every product sold in the filter's orders: how many, for how much, in how
 * many orders and when last. Items typed in by hand count by their name.
 */
export async function listSoldProducts(
  workspaceId: string,
  scope: Scope,
  opts: SalesFilter & { search?: string; sort: ProductSort },
): Promise<SoldProduct[]> {
  const { where, params } = filterWhere(workspaceId, scope, opts);
  let having = "";
  const search = opts.search?.trim();
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    having = ` having max(it->>'name') ilike ${p} or max(c.sku) ilike ${p}`;
  }
  const { rows } = await sql<{
    key: string;
    id: string | null;
    name: string;
    sku: string | null;
    qty: string;
    sales: string | null;
    orders: string;
    last_sold_at: Date | string | null;
  }>(
    `select ${ITEM_KEY_SQL} as key,
            max(it->>'catalog_item_id') as id, max(it->>'name') as name, max(c.sku) as sku,
            sum((it->>'qty')::numeric) as qty,
            sum((it->>'qty')::numeric * (it->>'price')::numeric) as sales,
            count(distinct o.id) as orders, max(o.created_at) as last_sold_at
       from public.orders o
       cross join jsonb_array_elements(o.items) it
       left join public.catalog_items c on c.id::text = it->>'catalog_item_id'
      where ${where} and o.status = any(${SOLD_SQL}) and jsonb_typeof(it) = 'object'
        and coalesce(it->>'name', '') <> ''
      group by ${ITEM_KEY_SQL}${having}
      order by ${PRODUCT_SORT_SQL[opts.sort]}
      limit 1000`,
    params as never[],
  );
  return rows.map((r) => ({
    key: r.key,
    id: r.id,
    name: r.name,
    sku: r.sku,
    qty: Number(r.qty ?? 0),
    sales: Number(r.sales ?? 0),
    orders: Number(r.orders ?? 0),
    last_sold_at:
      r.last_sold_at instanceof Date ? r.last_sold_at.toISOString() : (r.last_sold_at ?? null),
  }));
}

/**
 * Every order the filter picks (any status), newest first, at most
 * MAX_SALES_ORDERS: optionally one status, one product (its key), one
 * customer (their phone), or a search by order number, name or phone.
 */
export async function listSalesOrders(
  workspaceId: string,
  scope: Scope,
  opts: SalesFilter & { status?: string; product?: string; phone?: string; search?: string },
): Promise<SalesOrder[]> {
  const { where: base, params } = filterWhere(workspaceId, scope, opts);
  let where = base;
  if (opts.status) {
    params.push(opts.status);
    where += ` and o.status = $${params.length}`;
  }
  if (opts.product) {
    params.push(opts.product);
    where += ` and exists (select 1 from jsonb_array_elements(o.items) it
                where jsonb_typeof(it) = 'object' and ${ITEM_KEY_SQL} = $${params.length})`;
  }
  if (opts.phone) {
    const key = phoneKey(opts.phone);
    if (!key) return [];
    params.push(key);
    where += ` and ${phoneKeySql("o.phone")} = $${params.length}`;
  }
  const search = opts.search?.trim();
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where += ` and (o.order_number ilike ${p} or o.customer_name ilike ${p} or o.phone ilike ${p})`;
  }
  const { rows } = await sql<
    Omit<SalesOrder, "created_at" | "total" | "delivery_charge"> & {
      created_at: Date | string;
      total: string;
      delivery_charge: string;
    }
  >(
    `select o.id, o.order_number, o.created_at, o.status, o.items, o.total, o.delivery_charge,
            o.customer_name, o.phone, o.address,
            ${PAGE_NAME_SQL} as page,
            ${SOURCE_CASE} as source,
            pr.full_name as made_by
       from public.orders o
       left join public.integrations i on i.id = o.integration_id
       left join public.profiles pr on pr.id = o.created_by
      where ${where}
      order by o.created_at desc
      limit ${MAX_SALES_ORDERS}`,
    params as never[],
  );
  return rows.map((r) => ({
    ...r,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    total: Number(r.total),
    delivery_charge: Number(r.delivery_charge),
    items: (Array.isArray(r.items) ? r.items : [])
      .filter((it) => it && typeof it === "object" && it.name)
      .map((it) => ({ ...it, price: Number(it.price), qty: Number(it.qty) })),
  }));
}

/**
 * Each Page's numbers over some days (the Shops tab): orders, sales, pending,
 * customers, shop website orders, last order, sales by day and top 3 products.
 * Pages with no order in those days aren't listed.
 */
export async function shopStats(
  workspaceId: string,
  scope: Scope,
  range: { from: string; to: string },
): Promise<ShopStats[]> {
  const { where, params } = filterWhere(workspaceId, scope, { ...range, source: "all" });
  const sold = `o.status = any(${SOLD_SQL})`;
  const key = phoneKeySql("o.phone");
  const p = params as never[];
  const num = (v: unknown) => Number(v ?? 0);
  const [totals, days, top] = await Promise.all([
    sql<{
      id: string;
      orders: string;
      sold: string;
      sales: string;
      pending: string;
      customers: string;
      shop_orders: string;
      last_order_at: Date | string | null;
    }>(
      `select o.integration_id as id, count(*) as orders,
              count(*) filter (where ${sold}) as sold,
              coalesce(sum(o.total) filter (where ${sold}), 0) as sales,
              count(*) filter (where o.status = 'pending') as pending,
              count(distinct ${key}) filter (where length(${key}) >= 6) as customers,
              count(*) filter (where ${SOURCE_SQL.shop}) as shop_orders,
              max(o.created_at) as last_order_at
         from public.orders o
        where ${where} and o.integration_id is not null
        group by o.integration_id`,
      p,
    ),
    sql<{ id: string; day: string; sales: string; orders: string }>(
      `select o.integration_id as id,
              to_char((o.created_at at time zone '${ZONE}')::date, 'YYYY-MM-DD') as day,
              coalesce(sum(o.total), 0) as sales, count(*) as orders
         from public.orders o
        where ${where} and o.integration_id is not null and ${sold}
        group by 1, 2 order by 2`,
      p,
    ),
    sql<{ id: string; name: string; qty: string; sales: string }>(
      `select id, name, qty, sales from (
         select o.integration_id as id, max(it->>'name') as name,
                sum((it->>'qty')::numeric) as qty,
                sum((it->>'qty')::numeric * (it->>'price')::numeric) as sales,
                row_number() over (
                  partition by o.integration_id
                  order by sum((it->>'qty')::numeric * (it->>'price')::numeric) desc nulls last
                ) as rank
           from public.orders o, jsonb_array_elements(o.items) it
          where ${where} and o.integration_id is not null and ${sold}
            and jsonb_typeof(it) = 'object' and coalesce(it->>'name', '') <> ''
          group by o.integration_id, ${ITEM_KEY_SQL}
       ) t where rank <= 3 order by id, rank`,
      p,
    ),
  ]);
  return totals.rows.map((r) => ({
    integrationId: r.id,
    orders: num(r.orders),
    sold: num(r.sold),
    sales: num(r.sales),
    pending: num(r.pending),
    customers: num(r.customers),
    shopOrders: num(r.shop_orders),
    last_order_at:
      r.last_order_at instanceof Date ? r.last_order_at.toISOString() : (r.last_order_at ?? null),
    days: days.rows
      .filter((d) => d.id === r.id)
      .map((d) => ({ day: d.day, sales: num(d.sales), orders: num(d.orders) })),
    top: top.rows
      .filter((t) => t.id === r.id)
      .map((t) => ({ name: t.name, qty: num(t.qty), sales: num(t.sales) })),
  }));
}

/** Orders waiting for the team to confirm. */
export async function countPending(workspaceId: string, scope: Scope): Promise<number> {
  const params: unknown[] = [workspaceId];
  if (scope) params.push(scope);
  const { rows } = await sql<{ n: string }>(
    `select count(*) as n from public.orders o
      where o.workspace_id = $1 and o.status = 'pending'${scopeOn("o", scope ? 2 : null)}`,
    params as never[],
  );
  return Number(rows[0]?.n ?? 0);
}
