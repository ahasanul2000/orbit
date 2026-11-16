// [CHECKOUT · Ahasanul] The customer tapped Cancel on the order button.
// Called from the Messenger webhook (src/lib/meta-webhook.server.ts) for each
// delivery; every other postback is still ignored, as before.
//
// The tap is saved in the chat (so the agent sees it, and the checkout link
// stops working), then one polite reply goes back. The AI doesn't run on it.
// If the customer already ordered from that button, the order is NOT
// cancelled: they're told it's placed and to write if they want it cancelled,
// and the team gets a notification to decide.

import { sql } from "@/lib/db.server";
import { sendProviderMessage, verifyMetaSignature } from "@/lib/meta.server";

import { chatLanguage } from "./button.server";
import { notifyTeam } from "./notify.server";
import {
  BUTTON_TITLES,
  CANCEL_ORDER_PAYLOAD,
  CANCEL_REPLY,
  CANCEL_TAP_TEXT,
  alreadyOrderedReply,
} from "./types";

type Tap = { pageId: string; psid: string; mid: string };

type MessengerPayload = {
  entry?: {
    id?: string;
    messaging?: { sender?: { id?: string }; postback?: { payload?: string; mid?: string } }[];
  }[];
};

/** Cancel taps in a Messenger webhook delivery. */
export function cancelTaps(payload: MessengerPayload): Tap[] {
  const taps: Tap[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const ev of entry?.messaging ?? []) {
      if (ev?.postback?.payload !== CANCEL_ORDER_PAYLOAD) continue;
      const pageId = entry.id;
      const psid = ev.sender?.id;
      const mid = ev.postback.mid;
      if (pageId && psid && mid) taps.push({ pageId, psid, mid });
    }
  }
  return taps;
}

/** The order the customer placed since the chat's latest order button, if any. */
async function orderSinceLastButton(
  conversationId: string,
): Promise<{ order_number: string; customer_name: string | null } | null> {
  const { rows } = await sql<{ order_number: string; customer_name: string | null }>(
    `select o.order_number, o.customer_name from public.orders o
      where o.conversation_id = $1 and o.created_by is null
        and o.created_at >= coalesce(
              (select max(m.created_at) from public.messages m
                where m.conversation_id = $1 and m.direction = 'outbound'
                  and m.body like '%' || $2 || '%'), '-infinity'::timestamptz)
      order by o.created_at desc limit 1`,
    [conversationId, `[${BUTTON_TITLES.order}]`],
  );
  return rows[0] ?? null;
}

export async function handleCancelTaps(
  payload: MessengerPayload,
  raw: string,
  signature: string | null,
): Promise<void> {
  for (const tap of cancelTaps(payload)) {
    const { rows: integs } = await sql<{
      id: string;
      workspace_id: string;
      credentials: Record<string, unknown> | null;
    }>(
      `select id, workspace_id, credentials from public.integrations
        where provider = 'messenger' and external_account_id = $1 limit 1`,
      [tap.pageId],
    );
    const integ = integs[0];
    if (!integ) continue;
    const appSecret = String(integ.credentials?.app_secret ?? "");
    if (!verifyMetaSignature(raw, signature, appSecret)) continue;

    const { rows: convs } = await sql<{ id: string }>(
      `select id from public.conversations
        where workspace_id = $1 and integration_id = $2 and external_thread_id = $3
        order by created_at limit 1`,
      [integ.workspace_id, integ.id, tap.psid],
    );
    const conversationId = convs[0]?.id;
    if (!conversationId) continue;

    // Meta may deliver the same tap twice.
    const { rows: seen } = await sql(
      `select 1 from public.messages where workspace_id = $1 and external_message_id = $2 limit 1`,
      [integ.workspace_id, tap.mid],
    );
    if (seen.length) continue;

    await sql(
      `insert into public.messages
         (workspace_id, conversation_id, direction, body, external_message_id, delivery_status)
       values ($1, $2, 'inbound', $3, $4, 'delivered')`,
      [integ.workspace_id, conversationId, CANCEL_TAP_TEXT, tap.mid],
    );

    // Already ordered from the latest button? The order stays; the team decides.
    const language = await chatLanguage(conversationId);
    const ordered = await orderSinceLastButton(conversationId);
    const reply = ordered
      ? alreadyOrderedReply(language, ordered.order_number)
      : CANCEL_REPLY[language];
    if (ordered) {
      await notifyTeam(integ.workspace_id, integ.id, {
        title: `Order #${ordered.order_number}: customer tapped Cancel`,
        body: `${ordered.customer_name ?? "The customer"} tapped Cancel after ordering. The order is unchanged; check the chat and cancel it on the Orders page if they want.`,
        link: "/orders",
      });
    }
    const send = await sendProviderMessage(
      "messenger",
      (integ.credentials ?? {}) as Parameters<typeof sendProviderMessage>[1],
      tap.psid,
      reply,
      { isAi: true },
    );
    if (!send.ok)
      console.error("[checkout] cancel reply failed", {
        integrationId: integ.id,
        error: send.error,
      });
    await sql(
      `insert into public.messages
         (workspace_id, conversation_id, direction, body, external_message_id, delivery_status, is_ai)
       values ($1, $2, 'outbound', $3, $4, $5, true)`,
      [
        integ.workspace_id,
        conversationId,
        reply,
        send.externalMessageId ?? null,
        send.ok ? "sent" : "failed",
      ],
    );
    await sql(`update public.conversations set last_message_at = now() where id = $1`, [
      conversationId,
    ]);

    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${integ.workspace_id}`, {
        type: "message",
        integrationId: integ.id,
        conversationId,
        provider: "messenger",
        direction: "inbound",
        senderName: "Customer",
        body: CANCEL_TAP_TEXT,
      });
    } catch (e) {
      console.warn("[checkout] inbox event", e);
    }
  }
}
