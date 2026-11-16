// [CHECKOUT · Ahasanul] The public checkout page's server side. No login: the
// signed link is the only key, and it opens one chat's form only.
//
// Placing an order:
// 1. The order is made with the Orders feature's own createOrder (status
//    Confirmed, numbered like any order, one per link), so the Orders page,
//    its history and the customer's Confirmed message all work as usual.
//    Prices come from Inventory, never from the form.
// 2. The customer's contact gets the phone, email and address, and is marked
//    a hot lead (lead score 90, tag "order") for the Leads page.
// 3. The team gets a notification, and an open inbox refreshes.

import { sql } from "@/lib/db.server";
import { ORDER_LINK_USED, createOrder, listProducts } from "@/features/orders/orders.server";
import type { OrderItem, OrderLanguage } from "@/features/orders/types";

import { chatLanguage } from "./button.server";
import { readCheckoutToken, type CheckoutClaims } from "./token.server";
import {
  CANCEL_TAP_TEXT,
  normalizeBdPhone,
  type CheckoutForm,
  type CheckoutResult,
  type CheckoutView,
  type LinkProblem,
} from "./types";

/** Lead score for a customer who ordered (contacts' scores run 0 to 100). */
export const ORDERED_LEAD_SCORE = 90;

type Chat = {
  integration_id: string | null;
  contact_id: string | null;
  provider: string | null;
  integ_status: string | null;
  business_name: string;
  customer_name: string | null;
  phone: string | null;
  email: string | null;
};

type Checked =
  | { ok: true; claims: CheckoutClaims; chat: Chat; language: OrderLanguage }
  | { ok: false; problem: LinkProblem; language: OrderLanguage };

/** The link's chat, or why the link can't take an order. */
async function check(token: string): Promise<Checked> {
  const read = readCheckoutToken(token);
  if (!read.ok) return { ok: false, problem: read.problem, language: "bn" };
  const { claims } = read;
  const { rows } = await sql<Chat>(
    `select c.integration_id, c.contact_id, i.provider, i.status as integ_status,
            coalesce(i.metadata->>'display_name', w.name) as business_name,
            ct.full_name as customer_name, ct.phone, ct.email
       from public.conversations c
       join public.workspaces w on w.id = c.workspace_id
       left join public.integrations i on i.id = c.integration_id
       left join public.contacts ct on ct.id = c.contact_id
      where c.id = $1 and c.workspace_id = $2
      limit 1`,
    [claims.conversationId, claims.workspaceId],
  );
  const chat = rows[0];
  if (!chat) return { ok: false, problem: "invalid", language: "bn" };
  const language = await chatLanguage(claims.conversationId);
  if (chat.provider !== "messenger" || chat.integ_status !== "connected") {
    return { ok: false, problem: "closed", language };
  }
  const issued = new Date(claims.issuedAt * 1000);
  const { rows: after } = await sql<{ cancelled: boolean; ordered: boolean }>(
    `select
       exists (select 1 from public.messages
                where conversation_id = $1 and direction = 'inbound'
                  and body = $3 and created_at >= $2) as cancelled,
       exists (select 1 from public.orders
                where conversation_id = $1 and created_by is null and created_at >= $2) as ordered`,
    [claims.conversationId, issued, CANCEL_TAP_TEXT],
  );
  if (after[0]?.ordered) return { ok: false, problem: "used", language };
  if (after[0]?.cancelled) return { ok: false, problem: "cancelled", language };
  return { ok: true, claims, chat, language };
}

export async function loadCheckout(token: string): Promise<CheckoutView> {
  const c = await check(token);
  if (!c.ok) return c;
  const products = await listProducts(c.claims.workspaceId);
  const productId = products.some((p) => p.id === c.claims.productId) ? c.claims.productId : null;
  // A placeholder like "messenger 4233" isn't the customer's name.
  const { isPlaceholderName } = await import("@/lib/leads-extraction");
  return {
    ok: true,
    language: c.language,
    businessName: c.chat.business_name,
    customerName: isPlaceholderName(c.chat.customer_name) ? "" : (c.chat.customer_name ?? ""),
    phone: normalizeBdPhone(c.chat.phone ?? "") ?? "",
    email: c.chat.email ?? "",
    products,
    productId,
  };
}

export async function placeCheckoutOrder(form: CheckoutForm): Promise<CheckoutResult> {
  const c = await check(form.token);
  if (!c.ok) return c;
  const { claims, chat, language } = c;

  const phone = normalizeBdPhone(form.phone);
  if (!phone) throw new Error("Invalid phone number.");

  // Prices and names from Inventory; the form only says which and how many.
  const products = await listProducts(claims.workspaceId);
  const items: OrderItem[] = form.items.map((line) => {
    const p = products.find((x) => x.id === line.catalog_item_id);
    if (!p) throw new Error("That product isn't available.");
    return { catalog_item_id: p.id, name: p.name, price: Number(p.price), qty: line.qty };
  });

  let order;
  try {
    order = await createOrder(
      claims.workspaceId,
      null,
      {
        conversation_id: claims.conversationId,
        customer_name: form.customer_name,
        phone,
        address: form.address,
        notes: "Placed by the customer from the Messenger order form.",
        items,
        delivery_charge: 0,
        language,
        notify_customer: true,
      },
      { contact_id: chat.contact_id, integration_id: chat.integration_id },
      { linkIssuedAt: new Date(claims.issuedAt * 1000) },
    );
  } catch (err) {
    if (err instanceof Error && err.message === ORDER_LINK_USED) {
      return { ok: false, problem: "used", language };
    }
    throw err;
  }

  if (chat.contact_id) {
    await updateContact(chat.contact_id, {
      name: form.customer_name,
      phone,
      email: form.email,
      address: form.address,
    });
  }
  await tellTheTeam(claims.workspaceId, chat.integration_id, claims.conversationId, {
    number: order.order_number,
    customer: form.customer_name,
  });

  return { ok: true, orderNumber: order.order_number, total: order.total };
}

/** The customer's details on their contact, and a hot lead for the Leads page. */
async function updateContact(
  contactId: string,
  d: { name: string; phone: string; email: string; address: string },
): Promise<void> {
  const { isPlaceholderName } = await import("@/lib/leads-extraction");
  const { rows } = await sql<{ full_name: string | null }>(
    `select full_name from public.contacts where id = $1`,
    [contactId],
  );
  const keepName = rows[0] && !isPlaceholderName(rows[0].full_name);
  await sql(
    `update public.contacts
        set full_name = case when $2 then full_name else $3 end,
            phone = $4,
            email = coalesce(nullif($5, ''), email),
            custom_fields = coalesce(custom_fields, '{}'::jsonb) || jsonb_build_object('address', $6::text),
            lead_score = greatest(coalesce(lead_score, 0), $7),
            tags = case when 'order' = any(coalesce(tags, '{}')) then tags
                        else array_append(coalesce(tags, '{}'), 'order') end,
            updated_at = now()
      where id = $1`,
    [contactId, keepName, d.name, d.phone, d.email, d.address, ORDERED_LEAD_SCORE],
  );
}

/** A notification for each member who handles this channel, and a live inbox refresh. */
async function tellTheTeam(
  workspaceId: string,
  integrationId: string | null,
  conversationId: string,
  o: { number: string; customer: string },
): Promise<void> {
  try {
    const { hearsAboutChannel } = await import("@/features/users/channel-access");
    const { rows: members } = await sql<{
      user_id: string;
      role: string;
      permissions: { inbox?: boolean } | null;
      assigned_channels: string[] | null;
    }>(
      // The owner too, even without a members row.
      `select user_id, role, permissions, assigned_channels from public.workspace_members
        where workspace_id = $1
       union
       select w.owner_id, 'owner', null, null from public.workspaces w
        where w.id = $1
          and not exists (select 1 from public.workspace_members m
                           where m.workspace_id = w.id and m.user_id = w.owner_id)`,
      [workspaceId],
    );
    for (const m of members.filter((x) => hearsAboutChannel(x, integrationId ?? ""))) {
      await sql(
        `insert into public.notifications (workspace_id, user_id, type, title, body, link)
         values ($1, $2, 'message', $3, $4, '/orders')`,
        [
          workspaceId,
          m.user_id,
          `New order #${o.number} from Messenger`,
          `${o.customer} placed an order with the order form.`,
        ],
      );
    }
  } catch (e) {
    console.warn("[checkout] notification", e);
  }
  try {
    const { inboxEvents } = await import("@/lib/inbox-events.server");
    inboxEvents.emit(`inbox:${workspaceId}`, {
      type: "message",
      integrationId,
      conversationId,
      direction: "outbound",
    });
  } catch (e) {
    console.warn("[checkout] inbox event", e);
  }
}
