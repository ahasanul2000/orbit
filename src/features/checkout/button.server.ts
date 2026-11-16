// [CHECKOUT · Ahasanul] Sends the "Order Now / Cancel" message into a Messenger
// chat. Meta's rules, kept here on purpose:
// - Messenger only, and only within 24 hours of the customer's last message
//   (a standard RESPONSE). Never with a message tag.
// - A button template: one web_url button (the checkout page, tall webview)
//   and one postback button (Cancel). No messenger_extensions, so the page's
//   domain doesn't have to be whitelisted.
// The message is saved in the chat like any reply, so the agent sees it.

import { sql } from "@/lib/db.server";
import { loadChat } from "@/features/orders/send.server";
import type { OrderLanguage, OrderProduct } from "@/features/orders/types";

import { checkoutUrl, makeCheckoutToken } from "./token.server";
import { BUTTON_TITLES, CANCEL_ORDER_PAYLOAD, buttonText } from "./types";

export type ButtonResult = { sent: true } | { sent: false; reason: string };

/** The chat's language for automatic messages: its latest order's, else Bangla. */
export async function chatLanguage(conversationId: string): Promise<OrderLanguage> {
  const { rows } = await sql<{ language: OrderLanguage }>(
    `select language from public.orders where conversation_id = $1
      order by created_at desc limit 1`,
    [conversationId],
  );
  return rows[0]?.language === "en" ? "en" : "bn";
}

export async function sendOrderButton(
  workspaceId: string,
  conversationId: string,
  opts: { productId: string | null; actorId: string | null },
): Promise<ButtonResult> {
  const found = await loadChat(workspaceId, conversationId);
  if (!found.ok) return { sent: false, reason: found.detail };
  const { chat } = found;
  if (chat.channel !== "messenger") {
    return { sent: false, reason: "The order button works in Messenger chats only." };
  }
  if (chat.outsideWindow) {
    return {
      sent: false,
      reason: `The customer's last message was more than ${chat.windowHours} hours ago, so Meta doesn't allow it.`,
    };
  }

  let product: OrderProduct | null = null;
  if (opts.productId) {
    const { rows } = await sql<OrderProduct>(
      `select id, name, price, currency, unit from public.catalog_items
        where id = $1 and workspace_id = $2 and status = 'active'`,
      [opts.productId, workspaceId],
    );
    product = rows[0] ?? null;
    if (!product) return { sent: false, reason: "That product isn't active in Inventory." };
  }

  const language = await chatLanguage(conversationId);
  const text = buttonText(language, product);
  const url = checkoutUrl(
    makeCheckoutToken({ workspaceId, conversationId, productId: product?.id ?? null }),
  );
  const creds = (chat.credentials ?? {}) as { access_token?: string; page_id?: string };
  const { graphPost } = await import("@/lib/meta.server");
  const r = await graphPost(`/${creds.page_id}/messages`, creds.access_token ?? "", {
    recipient: { id: chat.threadId },
    messaging_type: "RESPONSE",
    message: {
      attachment: {
        type: "template",
        payload: {
          template_type: "button",
          text,
          buttons: [
            { type: "web_url", url, title: BUTTON_TITLES.order, webview_height_ratio: "tall" },
            { type: "postback", title: BUTTON_TITLES.cancel, payload: CANCEL_ORDER_PAYLOAD },
          ],
        },
      },
    },
  });
  const error: string | null = r.ok ? null : (r.body?.error?.message ?? `HTTP ${r.status}`);

  // In the chat, like any reply (a failed one shows as failed there too).
  await sql(
    `insert into public.messages
       (workspace_id, conversation_id, direction, body, external_message_id, delivery_status, is_ai, sender_id)
     values ($1, $2, 'outbound', $3, $4, $5, $6, $7)`,
    [
      workspaceId,
      conversationId,
      `${text}\n[${BUTTON_TITLES.order}] [${BUTTON_TITLES.cancel}]`,
      r.ok ? (r.body?.message_id ?? null) : null,
      r.ok ? "sent" : "failed",
      opts.actorId === null,
      opts.actorId,
    ],
  );
  await sql(`update public.conversations set last_message_at = now() where id = $1`, [
    conversationId,
  ]);
  try {
    const { inboxEvents } = await import("@/lib/inbox-events.server");
    inboxEvents.emit(`inbox:${workspaceId}`, {
      type: "message",
      conversationId,
      direction: "outbound",
    });
  } catch (e) {
    console.warn("[checkout] inbox event", e);
  }

  return error ? { sent: false, reason: error } : { sent: true };
}
