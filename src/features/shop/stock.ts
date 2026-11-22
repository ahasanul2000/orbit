// [SHOP · Ahasanul] Stock follows orders. A confirmed order (or one further
// on) holds its products out of Inventory's stock; cancelling or a return
// gives them back, and editing the items or the quantities moves only the
// difference. A Pending order holds nothing until the team confirms it.
//
// Each order remembers what it took (orders.stock_taken), so running the sync
// twice never takes twice. Orders made before this feature have NULL there and
// are never touched. Pure rules here; the database side is stock.server.ts.

import type { OrderItem } from "@/features/orders/types";

/** Product id → how many units. */
export type StockMap = Record<string, number>;

/** Statuses that hold no stock. [SALES · Ahasanul] returned: the parcel came back. */
const HOLDS_NOTHING = new Set(["pending", "cancelled", "returned"]);

/** What an order should be holding: nothing while pending, cancelled or returned. */
export function wantedStock(status: string, items: OrderItem[]): StockMap {
  if (HOLDS_NOTHING.has(status)) return {};
  const wanted: StockMap = {};
  for (const item of items) {
    if (!item.catalog_item_id || !(item.qty > 0)) continue;
    wanted[item.catalog_item_id] = (wanted[item.catalog_item_id] ?? 0) + item.qty;
  }
  return wanted;
}

export type StockItem = { id: string; name: string; track_stock: boolean; stock_quantity: number };

export type StockProblem = { name: string; left: number };

export type StockPlan = {
  /** Units to take out of each product (negative = put back). */
  moves: { id: string; take: number }[];
  /** The order's new stock_taken. */
  next: StockMap;
  /** Products without enough stock for what this change takes. */
  short: StockProblem[];
};

/**
 * What to move so the order holds `wanted`. Products that are gone or don't
 * track stock are left alone and dropped from the order's record.
 */
export function planStock(taken: StockMap, wanted: StockMap, items: StockItem[]): StockPlan {
  const plan: StockPlan = { moves: [], next: {}, short: [] };
  for (const item of items) {
    if (!item.track_stock) continue;
    const want = wanted[item.id] ?? 0;
    const take = want - (taken[item.id] ?? 0);
    if (take > 0 && item.stock_quantity < take) {
      plan.short.push({ name: item.name, left: Math.max(0, item.stock_quantity) });
    }
    if (take !== 0) plan.moves.push({ id: item.id, take });
    if (want > 0) plan.next[item.id] = want;
  }
  return plan;
}

/** Thrown when a customer's shop order asks for more than is in stock. */
export class OutOfStockError extends Error {
  constructor(public readonly short: StockProblem[]) {
    super(`Not enough stock: ${short.map((s) => `${s.name} (${s.left} left)`).join(", ")}`);
    this.name = "OutOfStockError";
  }
}
