// [SHOP · Ahasanul] Server functions: the public shop page (no login; the
// shop's link is checked on every call) and the Shop page (signed in). Server
// modules are imported inside each handler so none reach the browser bundle.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { normalizeBdPhone } from "@/features/checkout/types";
import { ORDER_LANGUAGES } from "@/features/orders/types";

import {
  SHOP_MAX_LINES,
  SHOP_MAX_QTY,
  SLUG_PATTERN,
  type ShopPage,
  type ShopResult,
  type ShopView,
} from "./types";

const slug = z.string().regex(SLUG_PATTERN);

export const getShopFn = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ slug }).parse(i))
  .handler(async ({ data }): Promise<ShopView> => {
    const { loadShop } = await import("./shop.server");
    return loadShop(data.slug);
  });

export const placeShopOrderFn = createServerFn({ method: "POST" })
  .inputValidator((i) =>
    z
      .object({
        slug,
        language: z.enum(ORDER_LANGUAGES),
        customer_name: z.string().trim().min(1).max(200),
        phone: z
          .string()
          .trim()
          .max(40)
          .refine((v) => normalizeBdPhone(v) !== null, "Invalid phone number."),
        address: z.string().trim().min(5).max(1000),
        note: z.string().trim().max(500),
        items: z
          .array(
            z.object({
              catalog_item_id: z.string().uuid(),
              qty: z.number().int().min(1).max(SHOP_MAX_QTY),
            }),
          )
          .min(1)
          .max(SHOP_MAX_LINES)
          .refine(
            (items) => new Set(items.map((i) => i.catalog_item_id)).size === items.length,
            "A product is listed twice.",
          ),
      })
      .parse(i),
  )
  .handler(async ({ data }): Promise<ShopResult> => {
    const { placeShopOrder } = await import("./shop.server");
    return placeShopOrder(data);
  });

/** Facebook Pages and their shops: the owner gets every Page, a helper with
 *  Orders only the Pages assigned to them. */
export const listShopPagesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }): Promise<ShopPage[]> => {
    const access = await import("@/features/users/access.server");
    const member = await access.requireAccess(context.userId, data.workspaceId, "orders");
    const { listShopPages } = await import("./shop.server");
    return listShopPages(data.workspaceId, member ? access.assignedChannels(member) : null);
  });

/** Only the owner switches a shop on or off. */
export const setShopFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({ workspaceId: z.string().uuid(), integrationId: z.string().uuid(), on: z.boolean() })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { setShop } = await import("./shop.server");
    await setShop(data.workspaceId, data.integrationId, data.on);
    return { ok: true };
  });

/** Only the owner sets a shop's phone number; empty clears it. */
export const setShopPhoneFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        integrationId: z.string().uuid(),
        phone: z
          .string()
          .trim()
          .max(40)
          .refine(
            (v) => v === "" || normalizeBdPhone(v) !== null,
            "Enter a valid mobile number (01XXXXXXXXX).",
          ),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { setShopPhone } = await import("./shop.server");
    await setShopPhone(
      data.workspaceId,
      data.integrationId,
      data.phone ? normalizeBdPhone(data.phone) : null,
    );
    return { ok: true };
  });
