// [ORDERS · Ahasanul] Database side of order management. Access is checked in
// orders.functions.ts before anything here runs; `scope` is the channels a
// helper may see (null = everything, for the owner and the Super Admin).

import type { QueryResultRow } from "pg";

import { sql, transaction } from "@/lib/db.server";

// [SHOP · Ahasanul] Stock follows orders.
import { syncStock } from "@/features/shop/stock.server";
import type { StockProblem } from "@/features/shop/stock";
// [SALES · Ahasanul] Each order's customer record (their other orders by phone).
import { customerRecordColumn } from "@/features/sales/sales.server";

import { sendOrderMessage } from "./send.server";
import {
  canMoveTo,
  fieldValues,
  hasMessage,
  itemsTotal,
  OPT_OUT_PATTERN,
  renderTemplate,
  withDefaults,
  type Order,
  type OrderDraft,
  type OrderEvent,
  type OrderItem,
  type OrderLanguage,
  type OrderProduct,
  type MessageStatus,
  type OrderTemplate,
  type StatusTarget,
  STATUS_LABEL,
} from "./types";

/** [CHECKOUT · Ahasanul] The error when a checkout link already made its order. */
export const ORDER_LINK_USED = "This order link was already used.";

/** Channels a helper is assigned; null = no limit. */
export type Scope = string[] | null;

const NUMERIC = new Set(["total", "delivery_charge", "price"]);

/** pg hands back Dates and numeric strings; the page needs strings and numbers. */
async function rows<T extends QueryResultRow>(text: string, params?: unknown[]): Promise<T[]> {
  const result = await sql<T>(text, params as never[]);
  for (const row of result.rows as Record<string, unknown>[]) {
    for (const key of Object.keys(row)) {
      if (row[key] instanceof Date) row[key] = (row[key] as Date).toISOString();
      else if (NUMERIC.has(key) && row[key] !== null) row[key] = Number(row[key]);
    }
  }
  return result.rows;
}

/** [SALES · Ahasanul] `scopeParam`: the parameter holding a helper's channels,
 *  so the customer record counts only orders they may see. */
const orderSelect = (scopeParam: number | null) => `
  select o.id, o.workspace_id, o.order_number, o.status, o.items, o.total, o.delivery_charge,
         o.currency, o.customer_name, o.phone, o.address, o.notes, o.language, o.notify_customer,
         o.contact_id, o.conversation_id, o.integration_id,
         coalesce(i.metadata->>'display_name', i.provider) as channel_name,
         i.provider as channel_provider,
         p.full_name as created_by_name, o.created_at, o.updated_at,
         ${customerRecordColumn("o", scopeParam)}
    from public.orders o
    left join public.integrations i on i.id = o.integration_id
    left join public.profiles p on p.id = o.created_by`;

/** A helper sees orders of their channels, and orders not tied to any channel. */
function scopeClause(scope: Scope, param: number): string {
  return scope
    ? ` and (o.integration_id is null or o.integration_id = any($${param}::uuid[]))`
    : "";
}

export type OrderFilters = {
  search?: string;
  status?: string;
  integrationId?: string;
  from?: string;
  to?: string;
};

export async function listOrders(
  workspaceId: string,
  scope: Scope,
  f: OrderFilters,
): Promise<Order[]> {
  const params: unknown[] = [workspaceId];
  let where = "o.workspace_id = $1";
  if (scope) {
    params.push(scope);
    where += scopeClause(scope, params.length);
  }
  if (f.status) {
    params.push(f.status);
    where += ` and o.status = $${params.length}`;
  }
  if (f.integrationId) {
    params.push(f.integrationId);
    where += ` and o.integration_id = $${params.length}`;
  }
  if (f.from) {
    params.push(f.from);
    where += ` and o.created_at >= $${params.length}::timestamptz`;
  }
  if (f.to) {
    params.push(f.to);
    where += ` and o.created_at < $${params.length}::timestamptz`;
  }
  if (f.search?.trim()) {
    params.push(`%${f.search.trim()}%`);
    const p = `$${params.length}`;
    where += ` and (o.order_number ilike ${p} or o.customer_name ilike ${p} or o.phone ilike ${p})`;
  }
  return rows<Order>(
    `${orderSelect(scope ? 2 : null)} where ${where} order by o.created_at desc limit 500`,
    params,
  );
}

export async function getOrder(
  workspaceId: string,
  orderId: string,
  scope: Scope,
): Promise<{ order: Order; events: OrderEvent[] }> {
  const params: unknown[] = [workspaceId, orderId];
  if (scope) params.push(scope);
  const found = await rows<Order>(
    `${orderSelect(scope ? 3 : null)} where o.workspace_id = $1 and o.id = $2${scopeClause(scope, 3)} limit 1`,
    params,
  );
  if (!found[0]) throw new Error("Order not found.");
  const events = await rows<OrderEvent>(
    `select e.id, e.kind, e.status, e.body, e.delivery, e.detail,
            p.full_name as actor_name, e.created_at
       from public.order_events e
       left join public.profiles p on p.id = e.actor_id
      where e.order_id = $1
      order by e.created_at, e.id`,
    [orderId],
  );
  return { order: found[0], events };
}

async function addEvent(
  workspaceId: string,
  orderId: string,
  actorId: string | null,
  e: Partial<Pick<OrderEvent, "status" | "body" | "delivery" | "detail">> & {
    kind: OrderEvent["kind"];
  },
): Promise<void> {
  await sql(
    `insert into public.order_events
       (workspace_id, order_id, kind, status, body, delivery, detail, actor_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      workspaceId,
      orderId,
      e.kind,
      e.status ?? null,
      e.body ?? null,
      e.delivery ?? null,
      e.detail ?? null,
      actorId,
    ],
  );
}

export async function listTemplates(workspaceId: string): Promise<OrderTemplate[]> {
  const saved = await rows<OrderTemplate>(
    `select status, body_bn, body_en, is_enabled from public.order_message_templates
      where workspace_id = $1`,
    [workspaceId],
  );
  return withDefaults(saved);
}

export async function saveTemplate(workspaceId: string, t: OrderTemplate): Promise<void> {
  await sql(
    `insert into public.order_message_templates (workspace_id, status, body_bn, body_en, is_enabled)
     values ($1, $2, $3, $4, $5)
     on conflict (workspace_id, status) do update
       set body_bn = excluded.body_bn, body_en = excluded.body_en,
           is_enabled = excluded.is_enabled, updated_at = now()`,
    [workspaceId, t.status, t.body_bn, t.body_en, t.is_enabled],
  );
}

/** The customer's message for this status, sent and written in the history. */
async function notify(order: Order, status: MessageStatus, actorId: string | null): Promise<void> {
  const template = (await listTemplates(order.workspace_id)).find((t) => t.status === status);
  const record = (delivery: "sent" | "failed" | "skipped", detail: string | null, body?: string) =>
    addEvent(order.workspace_id, order.id, actorId, {
      kind: "message",
      status,
      body: body ?? null,
      delivery,
      detail,
    });
  if (!order.notify_customer) return record("skipped", "Customer messages are off for this order.");
  if (await customerOptedOut(order)) {
    await sql(
      `update public.orders set notify_customer = false, updated_at = now() where id = $1`,
      [order.id],
    );
    return record(
      "skipped",
      "The customer asked to stop these messages, so they're now off for this order.",
    );
  }
  if (!template?.is_enabled) return record("skipped", "This status message is switched off.");
  const text = renderTemplate(order.language === "en" ? template.body_en : template.body_bn, order);
  try {
    const sent = await sendOrderMessage(order.workspace_id, order.conversation_id, text, actorId, {
      status,
      values: fieldValues(order),
    });
    await record(sent.delivery, sent.detail, sent.text ?? text);
  } catch (err) {
    // The order is already saved; a message problem must not undo it.
    console.error("[orders] message", err);
    await record("failed", err instanceof Error ? err.message : String(err), text);
  }
}

/**
 * The customer wrote only "stop" (or বন্ধ, unsubscribe, ...) in this chat since
 * the order was made, or since the team last edited it (which can switch
 * messages back on).
 */
async function customerOptedOut(order: Order): Promise<boolean> {
  if (!order.conversation_id) return false;
  const { rows } = await sql(
    `select 1 from public.messages m
      where m.conversation_id = $1 and m.direction = 'inbound'
        and m.created_at > greatest($2::timestamptz, coalesce(
              (select max(e.created_at) from public.order_events e
                where e.order_id = $3 and e.kind = 'edited'), $2::timestamptz))
        and m.body ~* $4
      limit 1`,
    [order.conversation_id, order.created_at, order.id, OPT_OUT_PATTERN],
  );
  return rows.length > 0;
}

export type OrderInput = {
  conversation_id: string | null;
  customer_name: string;
  phone: string;
  address: string;
  notes: string;
  items: OrderItem[];
  delivery_charge: number;
  language: OrderLanguage;
  notify_customer: boolean;
};

/** [CHECKOUT · Ahasanul] An order the customer placed: no agent, one per checkout link. */
export type CustomerOrder = {
  /** When the link was made; a chat order made by the customer since then means it was used. */
  linkIssuedAt: Date;
};

export async function createOrder(
  workspaceId: string,
  actorId: string | null,
  input: OrderInput,
  link: { contact_id: string | null; integration_id: string | null },
  customer?: CustomerOrder,
  // [SHOP · Ahasanul] strictStock: refuse (OutOfStockError) instead of taking stock below zero.
  // [SALES · Ahasanul] pending: waits for the team to confirm (no stock, no message).
  options: { strictStock?: boolean; pending?: boolean } = {},
): Promise<Order> {
  const status = options.pending ? "pending" : "confirmed";
  const total = itemsTotal(input.items) + input.delivery_charge;
  const id = await transaction(async (client) => {
    // One number at a time per workspace: 1001, 1002, ...
    await client.query(`select pg_advisory_xact_lock(hashtext('orders:' || $1))`, [workspaceId]);
    // [CHECKOUT · Ahasanul] Inside the lock, so a double tap can't make two orders.
    if (customer) {
      const used = await client.query(
        `select 1 from public.orders
          where workspace_id = $1 and conversation_id = $2 and created_by is null
            and created_at >= $3
          limit 1`,
        [workspaceId, input.conversation_id, customer.linkIssuedAt],
      );
      if (used.rows.length) throw new Error(ORDER_LINK_USED);
    }
    const next = await client.query<{ n: string }>(
      `select coalesce(max(order_number::bigint) filter (where order_number ~ '^[0-9]{1,15}$'), 1000) + 1 as n
         from public.orders where workspace_id = $1`,
      [workspaceId],
    );
    const inserted = await client.query<{ id: string }>(
      `insert into public.orders
         (workspace_id, order_number, status, items, total, delivery_charge, currency,
          customer_name, phone, address, notes, language, notify_customer,
          contact_id, conversation_id, integration_id, created_by)
       values ($1, $2, $16, $3::jsonb, $4, $5, 'BDT', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       returning id`,
      [
        workspaceId,
        String(next.rows[0].n),
        JSON.stringify(input.items),
        total,
        input.delivery_charge,
        input.customer_name || null,
        input.phone || null,
        input.address || null,
        input.notes || null,
        input.language,
        input.notify_customer,
        link.contact_id,
        input.conversation_id,
        link.integration_id,
        actorId,
        status,
      ],
    );
    // [SHOP · Ahasanul] The new order takes its products out of stock.
    await syncStock(client, inserted.rows[0].id, { strict: options.strictStock });
    return inserted.rows[0].id;
  });
  await addEvent(workspaceId, id, actorId, { kind: "created", status });
  const { order } = await getOrder(workspaceId, id, null);
  if (hasMessage(status)) await notify(order, status, actorId);
  return order;
}

/** [SALES · Ahasanul] Returns the products that went below zero stock (the
 *  team may still confirm; the page tells them). */
export async function setStatus(
  workspaceId: string,
  orderId: string,
  status: StatusTarget,
  actorId: string,
  scope: Scope,
): Promise<{ short: StockProblem[] }> {
  const { order } = await getOrder(workspaceId, orderId, scope);
  if (order.status === status) return { short: [] };
  if (!canMoveTo(order.status, status)) {
    throw new Error(
      `A ${STATUS_LABEL[order.status] ?? order.status} order can't be marked ${STATUS_LABEL[status]}.`,
    );
  }
  // [SHOP · Ahasanul] Cancelling puts the stock back; un-cancelling takes it again.
  // [SALES · Ahasanul] Confirming a Pending order takes it; a return puts it back.
  const short = await transaction(async (client) => {
    await client.query(
      `update public.orders set status = $3, updated_at = now() where workspace_id = $1 and id = $2`,
      [workspaceId, orderId, status],
    );
    return syncStock(client, orderId);
  });
  await addEvent(workspaceId, orderId, actorId, { kind: "status", status });
  if (hasMessage(status)) await notify({ ...order, status }, status, actorId);
  return { short };
}

export type OrderEdit = Omit<OrderInput, "conversation_id">;

/** Changes the details; never sends the customer anything. */
export async function editOrder(
  workspaceId: string,
  orderId: string,
  input: OrderEdit,
  actorId: string,
  scope: Scope,
): Promise<void> {
  await getOrder(workspaceId, orderId, scope);
  // [SHOP · Ahasanul] Changed items or quantities move only the difference in stock.
  await transaction(async (client) => {
    await client.query(
      `update public.orders
          set customer_name = $3, phone = $4, address = $5, notes = $6, items = $7::jsonb,
              delivery_charge = $8, total = $9, language = $10, notify_customer = $11,
              updated_at = now()
        where workspace_id = $1 and id = $2`,
      [
        workspaceId,
        orderId,
        input.customer_name || null,
        input.phone || null,
        input.address || null,
        input.notes || null,
        JSON.stringify(input.items),
        input.delivery_charge,
        itemsTotal(input.items) + input.delivery_charge,
        input.language,
        input.notify_customer,
      ],
    );
    await syncStock(client, orderId);
  });
  await addEvent(workspaceId, orderId, actorId, { kind: "edited" });
}

/** What the Create order form starts with, from the chat. */
export async function draftFromConversation(
  workspaceId: string,
  conversationId: string,
): Promise<OrderDraft> {
  const found = await rows<OrderDraft>(
    `select c.id as conversation_id, c.contact_id, c.integration_id,
            coalesce(i.metadata->>'display_name', i.provider) as channel_name,
            coalesce(i.provider, c.channel::text) as channel_provider,
            coalesce(ct.full_name, '') as customer_name, coalesce(ct.phone, '') as phone
       from public.conversations c
       left join public.contacts ct on ct.id = c.contact_id
       left join public.integrations i on i.id = c.integration_id
      where c.id = $1 and c.workspace_id = $2
      limit 1`,
    [conversationId, workspaceId],
  );
  if (!found[0]) throw new Error("Chat not found.");
  return found[0];
}

/** Active products and services from Inventory, for the order's items. */
export async function listProducts(workspaceId: string): Promise<OrderProduct[]> {
  return rows<OrderProduct>(
    `select id, name, price, currency, unit from public.catalog_items
      where workspace_id = $1 and status = 'active'
      order by name limit 1000`,
    [workspaceId],
  );
}

/** The workspace's chats/pages that orders can come from (for the filter). */
export async function listOrderChannels(
  workspaceId: string,
  scope: Scope,
): Promise<{ id: string; name: string; provider: string }[]> {
  const params: unknown[] = [workspaceId];
  if (scope) params.push(scope);
  return rows(
    `select distinct i.id, coalesce(i.metadata->>'display_name', i.provider) as name, i.provider
       from public.orders o
       join public.integrations i on i.id = o.integration_id
      where o.workspace_id = $1${scopeClause(scope, 2)}
      order by name`,
    params,
  );
}
