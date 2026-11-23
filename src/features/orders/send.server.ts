// [ORDERS · Ahasanul] Sends an order's status message into the customer's chat.
//
// Meta's rules, kept here on purpose:
// - Inside the channel's reply window (24 hours after the customer's last
//   message on Messenger, Instagram and WhatsApp) it goes as a normal message,
//   in the order's language.
// - Outside it, only on Messenger and only with the page's Meta-approved
//   utility template (English) for that status; otherwise nothing is sent.
// - Never with the HUMAN_AGENT tag: this message is automatic, not typed by a
//   person (sent as isAi so meta.server never falls back to that tag).
// The message is saved in the chat like any reply, so the agent sees it.

import { sql } from "@/lib/db.server";

import { REPLY_WINDOW_HOURS, type MessageStatus, type TemplateField } from "./types";

export type SendResult = {
  delivery: "sent" | "failed" | "skipped";
  detail: string | null;
  /** What the customer got, when it isn't the text passed in (a Meta template). */
  text?: string;
};

type Conv = {
  channel: string;
  integration_id: string | null;
  external_thread_id: string | null;
  last_inbound_at: Date | null;
  provider: string | null;
  credentials: Record<string, unknown> | null;
  integ_status: string | null;
  suspended: boolean;
};

/** For messages after 24 hours: which template, and the order's values. */
export type TemplateFallback = { status: MessageStatus; values: Record<TemplateField, string> };

/** The chat an automatic message goes to, or why nothing can be sent there. */
export type ChatTarget = {
  channel: string;
  integrationId: string | null;
  threadId: string | null;
  credentials: Record<string, unknown> | null;
  windowHours: number | null;
  /** The customer's last message is older than the channel's reply window. */
  outsideWindow: boolean;
};

// [CHECKOUT · Ahasanul] Shared with the order button (src/features/checkout).
export async function loadChat(
  workspaceId: string,
  conversationId: string,
): Promise<{ ok: true; chat: ChatTarget } | { ok: false; detail: string }> {
  const { rows } = await sql<Conv>(
    `select c.channel, c.integration_id, c.external_thread_id,
            (select max(m.created_at) from public.messages m
              where m.conversation_id = c.id and m.direction = 'inbound') as last_inbound_at,
            i.provider, i.credentials, i.status as integ_status,
            coalesce((i.metadata->>'suspended_by_admin')::boolean, false) as suspended
       from public.conversations c
       left join public.integrations i on i.id = c.integration_id
      where c.id = $1 and c.workspace_id = $2
      limit 1`,
    [conversationId, workspaceId],
  );
  const conv = rows[0];
  if (!conv) return { ok: false, detail: "The chat no longer exists." };

  const channel = conv.provider ?? conv.channel;
  const windowHours = REPLY_WINDOW_HOURS[channel];
  if (windowHours === undefined) {
    return { ok: false, detail: `Order messages aren't sent on ${channel}.` };
  }
  if (channel !== "webchat") {
    if (!conv.integration_id || !conv.external_thread_id) {
      return { ok: false, detail: "The chat has no channel to send through." };
    }
    if (conv.suspended || conv.integ_status === "suspended") {
      return { ok: false, detail: "This channel is paused by the platform admin." };
    }
    if (conv.integ_status !== "connected") {
      return { ok: false, detail: "This channel is disconnected." };
    }
  }
  const last = conv.last_inbound_at ? new Date(conv.last_inbound_at).getTime() : 0;
  return {
    ok: true,
    chat: {
      channel,
      integrationId: conv.integration_id,
      threadId: conv.external_thread_id,
      credentials: conv.credentials,
      windowHours,
      outsideWindow: windowHours !== null && Date.now() - last > windowHours * 3_600_000,
    },
  };
}

export async function sendOrderMessage(
  workspaceId: string,
  conversationId: string | null,
  text: string,
  actorId: string | null,
  fallback?: TemplateFallback,
): Promise<SendResult> {
  if (!conversationId) {
    return { delivery: "skipped", detail: "This order isn't linked to a chat." };
  }
  const found = await loadChat(workspaceId, conversationId);
  if (!found.ok) return { delivery: "skipped", detail: found.detail };
  const { chat } = found;
  const { channel, windowHours } = chat;

  let delivery: "sent" | "failed" = "sent";
  let detail: string | null = null;
  let externalId: string | null = null;
  let sentText = text;

  if (chat.outsideWindow) {
    const tooOld = `The customer's last message was more than ${windowHours} hours ago`;
    if (channel !== "messenger" || !fallback) {
      return { delivery: "skipped", detail: `${tooOld}; only Messenger can send after that.` };
    }
    const meta = await import("./meta-templates.server");
    const sent = await meta.sendWithTemplate(
      chat.integrationId!,
      fallback.status,
      chat.threadId!,
      fallback.values,
    );
    if (!sent) {
      return {
        delivery: "skipped",
        detail: `${tooOld}. This page has no Meta-approved template for this status yet (Orders → Customer messages → After 24 hours).`,
      };
    }
    sentText = sent.text;
    externalId = sent.externalId;
    if (sent.ok) {
      detail = `${tooOld}, so it went with the Meta-approved template (English).`;
    } else {
      delivery = "failed";
      detail = sent.error;
    }
  } else if (channel !== "webchat") {
    try {
      const send =
        channel === "tiktok"
          ? await (
              await import("@/lib/tiktok.server")
            ).sendTikTokMessage((chat.credentials ?? {}) as never, chat.threadId!, text)
          : await (
              await import("@/lib/meta.server")
            ).sendProviderMessage(
              channel as "messenger" | "instagram" | "whatsapp",
              (chat.credentials ?? {}) as never,
              chat.threadId!,
              text,
              { isAi: true },
            );
      externalId = send.externalMessageId ?? null;
      if (!send.ok) {
        delivery = "failed";
        detail = send.error ?? "The channel refused the message.";
      }
    } catch (err) {
      delivery = "failed";
      detail = err instanceof Error ? err.message : String(err);
    }
  }

  // In the chat, like an agent's reply (a failed one shows as failed there too).
  await sql(
    `insert into public.messages
       (workspace_id, conversation_id, direction, body, external_message_id, delivery_status, is_ai, sender_id)
     values ($1, $2, 'outbound', $3, $4, $5, false, $6)`,
    [workspaceId, conversationId, sentText, externalId, delivery, actorId],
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
    console.warn("[orders] inbox event", e);
  }

  return { delivery, detail, text: sentText };
}
