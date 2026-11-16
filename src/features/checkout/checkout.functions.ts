// [CHECKOUT · Ahasanul] Server functions: the inbox's "Send order button"
// (signed in, Orders permission, own channels only) and the public checkout
// page (no login; the signed link is checked on every call). Server modules
// are imported inside each handler so none of them reach the browser bundle.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { MAX_ITEMS } from "@/features/orders/types";

import {
  MAX_QTY,
  isEmail,
  normalizeBdPhone,
  type CheckoutResult,
  type CheckoutView,
} from "./types";

export const sendOrderButtonFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        conversationId: z.string().uuid(),
        productId: z.string().uuid().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("conversations", data.conversationId);
    if (owner.workspaceId !== data.workspaceId) throw new Error("Chat not found.");
    await access.requireChannel(context.userId, owner.integrationId, data.workspaceId, "orders");
    const { sendOrderButton } = await import("./button.server");
    return sendOrderButton(data.workspaceId, data.conversationId, {
      productId: data.productId,
      actorId: context.userId,
    });
  });

const token = z.string().min(10).max(1000);

export const getCheckoutFn = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ token }).parse(i))
  .handler(async ({ data }): Promise<CheckoutView> => {
    const { loadCheckout } = await import("./checkout.server");
    return loadCheckout(data.token);
  });

export const placeCheckoutOrderFn = createServerFn({ method: "POST" })
  .inputValidator((i) =>
    z
      .object({
        token,
        customer_name: z.string().trim().min(1).max(200),
        phone: z
          .string()
          .trim()
          .max(40)
          .refine((v) => normalizeBdPhone(v) !== null, "Invalid phone number."),
        address: z.string().trim().min(5).max(1000),
        email: z
          .string()
          .trim()
          .max(200)
          .refine((v) => v === "" || isEmail(v), "Invalid email."),
        items: z
          .array(
            z.object({
              catalog_item_id: z.string().uuid(),
              qty: z.number().int().min(1).max(MAX_QTY),
            }),
          )
          .min(1)
          .max(MAX_ITEMS),
      })
      .parse(i),
  )
  .handler(async ({ data }): Promise<CheckoutResult> => {
    const { placeCheckoutOrder } = await import("./checkout.server");
    return placeCheckoutOrder(data);
  });

/** Messenger pages and whether the AI sends the order button there (anyone with Orders). */
export const listAiButtonPagesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "orders");
    const ai = await import("./ai.server");
    return ai.listAiButtonPages(data.workspaceId);
  });

/** Only the owner switches it. */
export const setAiButtonFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({ workspaceId: z.string().uuid(), integrationId: z.string().uuid(), on: z.boolean() })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const ai = await import("./ai.server");
    await ai.setAiButton(data.workspaceId, data.integrationId, data.on);
    return { ok: true };
  });
