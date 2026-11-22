// [SHOP · Ahasanul] Database side of "stock follows orders" (rules in stock.ts).
// Runs inside the transaction that changes the order, so the order and the
// stock always change together.

import type { PoolClient } from "pg";

import type { OrderItem } from "@/features/orders/types";

import {
  OutOfStockError,
  planStock,
  wantedStock,
  type StockItem,
  type StockMap,
  type StockProblem,
} from "./stock";

/**
 * Make Inventory's stock match the order as it is now. With `strict` (a
 * customer's own order), not enough stock for its items throws
 * OutOfStockError and the transaction is undone, even while it waits as
 * Pending; the team's own orders may take stock below zero.
 * [SALES · Ahasanul] Returns the products that went short (below zero).
 */
export async function syncStock(
  client: PoolClient,
  orderId: string,
  opts: { strict?: boolean } = {},
): Promise<StockProblem[]> {
  const { rows } = await client.query<{
    status: string;
    items: OrderItem[] | null;
    stock_taken: StockMap | null;
  }>(`select status, items, stock_taken from public.orders where id = $1 for update`, [orderId]);
  const order = rows[0];
  // NULL = made before stock followed orders; leave its stock alone.
  if (!order || order.stock_taken === null) return [];

  const taken = order.stock_taken ?? {};
  const wanted = wantedStock(order.status, order.items ?? []);
  // [SALES · Ahasanul] What the order takes once confirmed: a customer's order must fit.
  const asked = opts.strict ? wantedStock("confirmed", order.items ?? []) : wanted;
  const ids = [...new Set([...Object.keys(taken), ...Object.keys(wanted), ...Object.keys(asked)])];
  if (!ids.length) return [];

  // Locked in id order, so two orders for the same products can't deadlock.
  const { rows: items } = await client.query<StockItem>(
    `select id, name, track_stock, stock_quantity from public.catalog_items
      where id = any($1::uuid[]) and type = 'product'
      order by id
      for update`,
    [ids],
  );
  if (opts.strict) {
    const short = planStock(taken, asked, items).short;
    if (short.length) throw new OutOfStockError(short);
  }
  const plan = planStock(taken, wanted, items);

  for (const move of plan.moves) {
    await client.query(
      `update public.catalog_items
          set stock_quantity = stock_quantity - $2, updated_at = now()
        where id = $1`,
      [move.id, move.take],
    );
  }
  await client.query(`update public.orders set stock_taken = $2::jsonb where id = $1`, [
    orderId,
    JSON.stringify(plan.next),
  ]);
  return plan.short;
}
