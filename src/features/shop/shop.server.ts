// [SHOP · Ahasanul] The public shop page's server side, and the owner's
// on/off per Facebook Page. No login on the shop: the link (/shop/<slug>) is
// public, so it shows only that page's active Inventory products and takes
// Cash on Delivery orders.
//
// Placing an order:
// 1. Prices and names come from Inventory, never from the form.
// 2. The Orders feature's createOrder makes it (Confirmed, numbered like any
//    order) with strictStock, so it can't take more than is in stock.
// 3. The team gets a notification. There is no chat, so the customer gets no
//    status messages; the team calls the number.

import { sql } from "@/lib/db.server";
import { createOrder } from "@/features/orders/orders.server";
import type { OrderItem } from "@/features/orders/types";
import { notifyTeam } from "@/features/checkout/notify.server";
import { normalizeBdPhone } from "@/features/checkout/types";

import { OutOfStockError } from "./stock";
import {
  SHOP_ORDERS_PER_HOUR,
  slugify,
  type ShopForm,
  type ShopPage,
  type ShopProduct,
  type ShopResult,
  type ShopView,
} from "./types";

/** What the team sees in the order's notes. */
export const SHOP_ORDER_NOTE = "Placed by the customer from the shop page.";

type Shop = {
  integration_id: string;
  workspace_id: string;
  page_name: string;
  page_id: string | null;
  open: boolean;
};

async function findShop(slug: string): Promise<Shop | null> {
  const { rows } = await sql<Shop>(
    `select s.integration_id, s.workspace_id,
            coalesce(i.metadata->>'display_name', 'Shop') as page_name,
            i.external_account_id as page_id,
            (s.is_enabled and i.status = 'connected' and i.provider = 'messenger') as open
       from public.shops s
       join public.integrations i on i.id = s.integration_id
      where s.slug = $1
      limit 1`,
    [slug],
  );
  return rows[0] ?? null;
}

type ProductRow = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: string;
  compare_at_price: string | null;
  unit: string | null;
  pricing_type: string;
  track_stock: boolean;
  stock_quantity: number;
  media: unknown;
};

/** A picture the browser can show: a web address or a file on this site. */
function firstImage(media: unknown): string | null {
  if (!Array.isArray(media)) return null;
  const found = media.find((m) => typeof m === "string" && /^(https?:\/\/|\/)/i.test(m));
  return (found as string | undefined) ?? null;
}

export function toShopProduct(r: ProductRow): ShopProduct {
  const price = Number(r.price);
  const compareAt = r.compare_at_price === null ? null : Number(r.compare_at_price);
  return {
    id: r.id,
    name: r.name,
    description: r.description?.trim().slice(0, 400) || null,
    category: r.category,
    price,
    compareAt: compareAt !== null && compareAt > price ? compareAt : null,
    unit: r.unit,
    image: firstImage(r.media),
    orderable: r.pricing_type === "fixed" && price > 0,
    inStock: !r.track_stock || r.stock_quantity > 0,
    left: r.track_stock ? Math.max(0, r.stock_quantity) : null,
  };
}

/**
 * The page's products: active Inventory products assigned to this page, and
 * the common ones (assigned to no page).
 */
async function shopProducts(workspaceId: string, integrationId: string): Promise<ShopProduct[]> {
  const { rows } = await sql<ProductRow>(
    `select c.id, c.name, c.description, cat.name as category, c.price, c.compare_at_price,
            c.unit, c.pricing_type, c.track_stock, c.stock_quantity, c.media
       from public.catalog_items c
       left join public.catalog_categories cat on cat.id = c.category_id
      where c.workspace_id = $1 and c.status = 'active' and c.type = 'product'
        and (c.assigned_channels is null or c.assigned_channels in ('[]'::jsonb, '{}'::jsonb)
             or c.assigned_channels ? $2)
      order by cat.name nulls last, c.name
      limit 1000`,
    [workspaceId, integrationId],
  );
  return rows.map(toShopProduct);
}

export async function loadShop(slug: string): Promise<ShopView> {
  const shop = await findShop(slug);
  if (!shop) return { ok: false, problem: "notFound" };
  if (!shop.open) return { ok: false, problem: "closed" };
  return {
    ok: true,
    pageName: shop.page_name,
    messengerUrl:
      shop.page_id && /^\d+$/.test(shop.page_id) ? `https://m.me/${shop.page_id}` : null,
    products: await shopProducts(shop.workspace_id, shop.integration_id),
  };
}

export async function placeShopOrder(form: ShopForm): Promise<ShopResult> {
  const shop = await findShop(form.slug);
  if (!shop) return { ok: false, problem: "notFound" };
  if (!shop.open) return { ok: false, problem: "closed" };

  const phone = normalizeBdPhone(form.phone);
  if (!phone) throw new Error("Invalid phone number.");
  if (await tooManyFrom(shop.integration_id, phone)) return { ok: false, problem: "tooMany" };

  // Prices and names from Inventory; the form only says which and how many.
  const products = await shopProducts(shop.workspace_id, shop.integration_id);
  const items: OrderItem[] = form.items.map((line) => {
    const p = products.find((x) => x.id === line.catalog_item_id);
    if (!p?.orderable) throw new Error("That product isn't available.");
    return { catalog_item_id: p.id, name: p.name, price: p.price, qty: line.qty };
  });

  const note = form.note.trim();
  let order;
  try {
    order = await createOrder(
      shop.workspace_id,
      null,
      {
        conversation_id: null,
        customer_name: form.customer_name,
        phone,
        address: form.address,
        notes: note ? `${SHOP_ORDER_NOTE}\nCustomer's note: ${note}` : SHOP_ORDER_NOTE,
        items,
        delivery_charge: 0,
        language: form.language,
        notify_customer: false,
      },
      { contact_id: null, integration_id: shop.integration_id },
      undefined,
      // [SALES · Ahasanul] Waits as Pending until the team calls and confirms.
      { strictStock: true, pending: true },
    );
  } catch (err) {
    if (err instanceof OutOfStockError) return { ok: false, problem: "stock", short: err.short };
    throw err;
  }

  await notifyTeam(shop.workspace_id, shop.integration_id, {
    title: `New order #${order.order_number} from the shop`,
    body: `${form.customer_name} (${phone}) ordered from ${shop.page_name}'s shop. Cash on Delivery. Call to confirm it.`,
    link: "/orders",
  });
  return { ok: true, orderNumber: order.order_number, total: order.total };
}

/** A phone number that already placed several shop orders on this page in the last hour. */
async function tooManyFrom(integrationId: string, phone: string): Promise<boolean> {
  const { rows } = await sql<{ n: string }>(
    `select count(*) as n from public.orders
      where integration_id = $1 and phone = $2 and created_by is null
        and conversation_id is null and created_at > now() - interval '1 hour'`,
    [integrationId, phone],
  );
  return Number(rows[0]?.n ?? 0) >= SHOP_ORDERS_PER_HOUR;
}

/** Each Facebook Page in the workspace, with its shop (if made) and product
 *  counts. `only`: just these Pages (a helper's assigned ones); null for all. */
export async function listShopPages(
  workspaceId: string,
  only: string[] | null,
): Promise<ShopPage[]> {
  const { rows } = await sql<{
    id: string;
    name: string;
    connected: boolean;
    enabled: boolean | null;
    slug: string | null;
    phone: string | null;
    products: string;
    in_stock: string;
  }>(
    `select i.id, coalesce(i.metadata->>'display_name', 'Facebook Page') as name,
            i.status = 'connected' as connected, s.is_enabled as enabled, s.slug, s.phone,
            count(c.id) as products,
            count(c.id) filter (where not c.track_stock or c.stock_quantity > 0) as in_stock
       from public.integrations i
       left join public.shops s on s.integration_id = i.id
       left join public.catalog_items c
         on c.workspace_id = i.workspace_id and c.status = 'active' and c.type = 'product'
        and (c.assigned_channels is null or c.assigned_channels in ('[]'::jsonb, '{}'::jsonb)
             or c.assigned_channels ? i.id::text)
      where i.workspace_id = $1 and i.provider = 'messenger'
        and ($2::text[] is null or i.id::text = any($2::text[]))
      group by i.id, s.is_enabled, s.slug, s.phone
      order by name`,
    [workspaceId, only],
  );
  return rows.map((r) => ({
    integrationId: r.id,
    name: r.name,
    connected: r.connected,
    enabled: !!r.enabled,
    slug: r.slug,
    phone: r.phone,
    products: Number(r.products),
    inStock: Number(r.in_stock),
  }));
}

/** Set or clear a shop's phone number (already checked and tidied). The shop
 *  must exist: it's made the first time it's switched on. */
export async function setShopPhone(
  workspaceId: string,
  integrationId: string,
  phone: string | null,
): Promise<void> {
  const { rowCount } = await sql(
    `update public.shops set phone = $3, updated_at = now()
      where integration_id = $1 and workspace_id = $2`,
    [integrationId, workspaceId, phone],
  );
  if (!rowCount) throw new Error("Switch this shop on once first, then add its phone number.");
}

/** Switch a page's shop on or off; the first time on gives it its link. */
export async function setShop(
  workspaceId: string,
  integrationId: string,
  on: boolean,
): Promise<void> {
  const { rows } = await sql<{ name: string }>(
    `select coalesce(metadata->>'display_name', 'shop') as name from public.integrations
      where id = $1 and workspace_id = $2 and provider = 'messenger'`,
    [integrationId, workspaceId],
  );
  if (!rows[0]) throw new Error("Page not found.");

  const { rowCount } = await sql(
    `update public.shops set is_enabled = $2, updated_at = now() where integration_id = $1`,
    [integrationId, on],
  );
  if (rowCount || !on) return;

  const base = slugify(rows[0].name);
  for (let n = 1; n <= 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const { rowCount: made } = await sql(
      `insert into public.shops (integration_id, workspace_id, slug, is_enabled)
       values ($1, $2, $3, true)
       on conflict do nothing`,
      [integrationId, workspaceId, slug],
    );
    if (made) return;
    // Made at the same moment by another click: nothing more to do.
    const { rows: mine } = await sql(`select 1 from public.shops where integration_id = $1`, [
      integrationId,
    ]);
    if (mine.length) return;
  }
  throw new Error("Couldn't make a link for this shop. Please try again.");
}
