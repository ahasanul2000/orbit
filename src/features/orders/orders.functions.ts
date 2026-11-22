// [ORDERS · Ahasanul] Server functions behind the Orders page and the inbox's
// Create order. Server modules are imported inside each handler so none of
// them reach the browser bundle.
//
// Who may do what: the owner (and the Super Admin inside the account)
// everything; a helper with the Orders permission sees, creates and updates
// orders of their own channels; only the owner edits the message templates.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import {
  MAX_ITEMS,
  MAX_TEMPLATE_LENGTH,
  MESSAGE_STATUSES,
  ORDER_LANGUAGES,
  STATUS_TARGETS,
  type MetaPage,
  type Order,
  type OrderDraft,
  type OrderEvent,
  type OrderProduct,
  type OrderTemplate,
} from "./types";

const ws = z.string().uuid();

const item = z.object({
  catalog_item_id: z.string().uuid().nullable(),
  name: z.string().trim().min(1).max(200),
  price: z.number().min(0).max(1e10),
  qty: z.number().int().min(1).max(100000),
});

const orderFields = z.object({
  customer_name: z.string().trim().max(200),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(1000),
  notes: z.string().trim().max(2000),
  items: z.array(item).min(1, "Add at least one item.").max(MAX_ITEMS),
  delivery_charge: z.number().min(0).max(1e9),
  language: z.enum(ORDER_LANGUAGES),
  notify_customer: z.boolean(),
});

/** Checks the Orders permission; returns the helper's channels, or null for no limit. */
async function orderScope(userId: string, workspaceId: string): Promise<string[] | null> {
  const access = await import("@/features/users/access.server");
  const member = await access.requireAccess(userId, workspaceId, "orders");
  return member ? access.assignedChannels(member) : null;
}

export const listOrdersFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: ws,
        search: z.string().max(100).optional(),
        status: z.string().max(20).optional(),
        integrationId: z.string().uuid().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<Order[]> => {
    const scope = await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    const { workspaceId, ...filters } = data;
    return db.listOrders(workspaceId, scope, filters);
  });

export const listOrderChannelsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    return db.listOrderChannels(data.workspaceId, scope);
  });

export const getOrderFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws, orderId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }): Promise<{ order: Order; events: OrderEvent[] }> => {
    const scope = await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    return db.getOrder(data.workspaceId, data.orderId, scope);
  });

export const getOrderDraftFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws, conversationId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }): Promise<OrderDraft> => {
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("conversations", data.conversationId);
    if (owner.workspaceId !== data.workspaceId) throw new Error("Chat not found.");
    await access.requireChannel(context.userId, owner.integrationId, data.workspaceId, "orders");
    const db = await import("./orders.server");
    return db.draftFromConversation(data.workspaceId, data.conversationId);
  });

export const listOrderProductsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws }).parse(i))
  .handler(async ({ data, context }): Promise<OrderProduct[]> => {
    await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    return db.listProducts(data.workspaceId);
  });

export const createOrderFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    orderFields.extend({ workspaceId: ws, conversation_id: z.string().uuid().nullable() }).parse(i),
  )
  .handler(async ({ data, context }): Promise<Order> => {
    const access = await import("@/features/users/access.server");
    const db = await import("./orders.server");
    const { workspaceId, ...input } = data;
    let link = { contact_id: null as string | null, integration_id: null as string | null };
    if (input.conversation_id) {
      const owner = await access.rowOwner("conversations", input.conversation_id);
      if (owner.workspaceId !== workspaceId) throw new Error("Chat not found.");
      await access.requireChannel(context.userId, owner.integrationId, workspaceId, "orders");
      const draft = await db.draftFromConversation(workspaceId, input.conversation_id);
      link = { contact_id: draft.contact_id, integration_id: draft.integration_id };
    } else {
      await access.requireAccess(context.userId, workspaceId, "orders");
    }
    return db.createOrder(workspaceId, context.userId, input, link);
  });

export const setOrderStatusFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({ workspaceId: ws, orderId: z.string().uuid(), status: z.enum(STATUS_TARGETS) })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const scope = await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    // [SALES · Ahasanul] short: products that went below zero stock.
    const { short } = await db.setStatus(
      data.workspaceId,
      data.orderId,
      data.status,
      context.userId,
      scope,
    );
    return { ok: true, short };
  });

export const editOrderFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    orderFields.extend({ workspaceId: ws, orderId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const scope = await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    const { workspaceId, orderId, ...input } = data;
    await db.editOrder(workspaceId, orderId, input, context.userId, scope);
    return { ok: true };
  });

export const listOrderTemplatesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws }).parse(i))
  .handler(async ({ data, context }): Promise<OrderTemplate[]> => {
    await orderScope(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    return db.listTemplates(data.workspaceId);
  });

export const saveOrderTemplateFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: ws,
        status: z.enum(MESSAGE_STATUSES),
        body_bn: z.string().trim().min(1, "Write the Bangla message.").max(MAX_TEMPLATE_LENGTH),
        body_en: z.string().trim().min(1, "Write the English message.").max(MAX_TEMPLATE_LENGTH),
        is_enabled: z.boolean(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const db = await import("./orders.server");
    const { workspaceId, ...template } = data;
    await db.saveTemplate(workspaceId, template);
    return { ok: true };
  });

// Messages after 24 hours: each Facebook Page's copy of the templates at Meta.

export const listMetaPagesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: ws }).parse(i))
  .handler(async ({ data, context }): Promise<MetaPage[]> => {
    await orderScope(context.userId, data.workspaceId);
    const meta = await import("./meta-templates.server");
    return meta.listMetaPages(data.workspaceId);
  });

const metaPageInput = z.object({ workspaceId: ws, integrationId: z.string().uuid() });

export const submitMetaTemplatesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => metaPageInput.parse(i))
  .handler(async ({ data, context }): Promise<MetaPage> => {
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const meta = await import("./meta-templates.server");
    return meta.submitToMeta(data.workspaceId, data.integrationId);
  });

export const refreshMetaTemplatesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => metaPageInput.parse(i))
  .handler(async ({ data, context }): Promise<MetaPage> => {
    await orderScope(context.userId, data.workspaceId);
    const meta = await import("./meta-templates.server");
    return meta.refreshFromMeta(data.workspaceId, data.integrationId);
  });
