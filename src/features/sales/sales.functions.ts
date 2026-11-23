// [SALES · Ahasanul] Server functions behind the Shop page (Overview and
// Customers), the customer record in a new order, and the Pending count on the
// Orders page. Server modules are imported inside each handler so none of them
// reach the browser bundle.
//
// Who sees what: the owner (and the Super Admin inside the account) every
// order; a helper with the Orders permission the orders of their own channels
// (and orders not tied to a channel), the same as the Orders page.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import {
  CUSTOMER_SORTS,
  ORDER_SOURCES,
  PRODUCT_SORTS,
  type CustomerRecord,
  type CustomerRow,
  type SalesOrder,
  type SalesReport,
  type ShopStats,
  type SoldProduct,
} from "./types";

const ws = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

/** The Shop page's filter: days, one Page, where the orders came from. */
const filter = z.object({
  workspaceId: ws,
  from: day,
  to: day,
  integrationId: z.string().uuid().optional(),
  source: z.enum(ORDER_SOURCES),
});
const dayOrder = (v: { from: string; to: string }) => v.from <= v.to;
const DAY_ORDER = "The start date is after the end date.";

/** Checks the Orders permission; returns the helper's channels, or null for no limit. */
async function salesScope(userId: string, workspaceId: string): Promise<string[] | null> {
  const access = await import("@/features/users/access.server");
  const member = await access.requireAccess(userId, workspaceId, "orders");
  return member ? access.assignedChannels(member) : null;
}

export const salesReportFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => filter.refine(dayOrder, DAY_ORDER).parse(i))
  .handler(async ({ data, context }): Promise<SalesReport> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    const { workspaceId, ...f } = data;
    return db.salesReport(workspaceId, scope, f);
  });

export const listSoldProductsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    filter
      .extend({ search: z.string().max(100).optional(), sort: z.enum(PRODUCT_SORTS) })
      .refine(dayOrder, DAY_ORDER)
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<SoldProduct[]> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    const { workspaceId, ...opts } = data;
    return db.listSoldProducts(workspaceId, scope, opts);
  });

export const listCustomersFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    filter
      .extend({ search: z.string().max(100).optional(), sort: z.enum(CUSTOMER_SORTS) })
      .refine(dayOrder, DAY_ORDER)
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<CustomerRow[]> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    const { workspaceId, ...opts } = data;
    return db.listCustomers(workspaceId, scope, opts);
  });

export const listSalesOrdersFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    filter
      .extend({
        status: z.string().max(20).optional(),
        product: z.string().max(300).optional(),
        phone: z.string().max(40).optional(),
        search: z.string().max(100).optional(),
      })
      .refine(dayOrder, DAY_ORDER)
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<SalesOrder[]> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    const { workspaceId, ...opts } = data;
    return db.listSalesOrders(workspaceId, scope, opts);
  });

/** Each Page's numbers over some days, for the Shops tab. */
export const shopStatsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: ws, from: day, to: day }).refine(dayOrder, DAY_ORDER).parse(i),
  )
  .handler(async ({ data, context }): Promise<ShopStats[]> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    return db.shopStats(data.workspaceId, scope, { from: data.from, to: data.to });
  });

/** A phone number's orders, for the order form while it's being filled in. */
export const customerByPhoneFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws, phone: z.string().max(40) }).parse(i))
  .handler(async ({ data, context }): Promise<CustomerRecord | null> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    return db.customerByPhone(data.workspaceId, scope, data.phone);
  });

export const pendingCountFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws }).parse(i))
  .handler(async ({ data, context }): Promise<number> => {
    const scope = await salesScope(context.userId, data.workspaceId);
    const db = await import("./sales.server");
    return db.countPending(data.workspaceId, scope);
  });
