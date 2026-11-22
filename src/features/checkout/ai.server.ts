// [CHECKOUT · Ahasanul] The AI sends the order button. On by default; the
// owner can switch it off per Facebook Page (Orders → Customer messages), saved
// in that page's integrations.metadata as ai_order_button.
//
// When on, a Messenger customer who clearly asks to order (see intent.ts)
// gets the AI's answer and then the Order Now / Cancel message: not again
// while the last one (24 hours) is still open, again once it's ordered from
// or cancelled. The product the chat was about (pick-product.ts) comes
// picked in the checkout; when it isn't clear, the customer picks.

import { sql } from "@/lib/db.server";

import { sendOrderButton } from "./button.server";
import { ORDER_BUTTON_PROMPT, wantsToOrder } from "./intent";
import { pickProduct, type PickableProduct } from "./pick-product";
import { BUTTON_TITLES, CANCEL_TAP_TEXT } from "./types";

/** The metadata key for the per-page switch. */
export const AI_BUTTON_KEY = "ai_order_button";

/** Per-page switch helper: defaults to ON if unset. */
export function isAiButtonOn(raw: string | boolean | null | undefined): boolean {
  if (raw === false || raw === "false") return false;
  return true;
}

/** Should the order button follow this AI reply? */
export async function orderButtonDue(
  provider: string,
  integrationId: string,
  conversationId: string,
  text: string,
): Promise<boolean> {
  if (provider !== "messenger" || !wantsToOrder(text)) return false;
  try {
    return await buttonAllowed(integrationId, conversationId);
  } catch (err) {
    // Never in the way of the AI's answer.
    console.warn("[checkout] order button check", err);
    return false;
  }
}

/**
 * On for the page, and no open button in this chat: none in the last 24
 * hours, or the last one is done (the customer ordered from it or tapped
 * Cancel), so a second order or a change of mind gets a new one.
 */
async function buttonAllowed(integrationId: string, conversationId: string): Promise<boolean> {
  const { rows } = await sql<{ on: boolean; open: boolean }>(
    `with last as (
       select max(m.created_at) as at from public.messages m
        where m.conversation_id = $2 and m.direction = 'outbound'
          and m.body like '%' || $3 || '%'
          and m.created_at > now() - interval '24 hours')
     select coalesce((i.metadata->>'${AI_BUTTON_KEY}')::boolean, true) as on,
            (select at from last) is not null
              and not exists (select 1 from public.orders o
                               where o.conversation_id = $2 and o.created_by is null
                                 and o.created_at >= (select at from last))
              and not exists (select 1 from public.messages m
                               where m.conversation_id = $2 and m.direction = 'inbound'
                                 and m.body = $4 and m.created_at >= (select at from last))
              as open
       from public.integrations i where i.id = $1`,
    [integrationId, conversationId, `[${BUTTON_TITLES.order}]`, CANCEL_TAP_TEXT],
  );
  return !!rows[0]?.on && !rows[0].open;
}

/** The AI's instructions with the order-button note added. */
export function withOrderButtonNote(systemPrompt: string): string {
  return `${systemPrompt}\n\n${ORDER_BUTTON_PROMPT}`;
}

/** How many of the chat's latest messages are read to find the product. */
const PRODUCT_LOOKBACK = 6;

/**
 * The Inventory product the chat's latest messages name (the AI's answer
 * first), or null when none or several do: then the customer picks.
 */
export async function productFromChat(
  workspaceId: string,
  conversationId: string,
): Promise<string | null> {
  const [{ rows: messages }, { rows: products }] = await Promise.all([
    sql<{ body: string }>(
      `select body from public.messages
        where conversation_id = $1 and workspace_id = $2
        order by created_at desc
        limit ${PRODUCT_LOOKBACK}`,
      [conversationId, workspaceId],
    ),
    sql<PickableProduct>(
      `select id, name, sku from public.catalog_items
        where workspace_id = $1 and status = 'active'
        limit 2000`,
      [workspaceId],
    ),
  ]);
  return pickProduct(
    messages.map((m) => m.body ?? ""),
    products,
  );
}

export async function sendOrderButtonForAi(
  workspaceId: string,
  conversationId: string,
): Promise<void> {
  try {
    // The product the chat was about, so the checkout opens with it picked.
    const productId = await productFromChat(workspaceId, conversationId).catch((err) => {
      console.warn("[checkout] AI order button product", err);
      return null;
    });
    const r = await sendOrderButton(workspaceId, conversationId, {
      productId,
      actorId: null,
    });
    if (!r.sent) console.warn("[checkout] AI order button not sent:", r.reason);
  } catch (err) {
    console.warn("[checkout] AI order button", err);
  }
}

/** Messenger pages and whether the AI sends the button on each. */
export async function listAiButtonPages(
  workspaceId: string,
): Promise<{ id: string; name: string; on: boolean }[]> {
  const { rows } = await sql<{ id: string; name: string; on: boolean }>(
    `select id, coalesce(metadata->>'display_name', 'Facebook Page') as name,
            coalesce((metadata->>'${AI_BUTTON_KEY}')::boolean, true) as on
       from public.integrations
      where workspace_id = $1 and provider = 'messenger'
      order by name`,
    [workspaceId],
  );
  return rows;
}

export async function setAiButton(
  workspaceId: string,
  integrationId: string,
  on: boolean,
): Promise<void> {
  const { rowCount } = await sql(
    `update public.integrations
        set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('${AI_BUTTON_KEY}', $3::boolean)
      where id = $2 and workspace_id = $1 and provider = 'messenger'`,
    [workspaceId, integrationId, on],
  );
  if (!rowCount) throw new Error("Page not found.");
}
