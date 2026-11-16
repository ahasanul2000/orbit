// Server-only inbound webhook processor for Meta providers.
// Loads orbitAdmin (service role) to bypass RLS for legit webhook writes.

import { timingSafeEqual } from "node:crypto";
import { verifyMetaSignature, sendProviderMessage, type Provider } from "@/lib/meta.server";
import { isWithinBusinessHours, matchHandoffKeyword, runAgentTurn } from "@/lib/agent-runtime.server";
// [HUMAN-TOUCH · Ahasanul]
import {
  deliverWithHumanTouch,
  humanTouchPrompt,
  prepareHumanTouch,
  type ReplyChannel,
} from "@/features/human-touch/human-touch.server";
import { stickerText } from "@/features/human-touch/sticker"; // [HUMAN-TOUCH · Ahasanul]
import { PHOTO_HANDOVER_REASON } from "@/features/knowledge-images/types"; // [KNOWLEDGE-IMAGES · Ahasanul]
import { VOICE_HANDOVER_REASON } from "@/features/voice-messages/types"; // [VOICE · Ahasanul]
import { getMetaWebhookVerifyToken } from "@/lib/meta-oauth.server";
import { hearsAboutChannel } from "@/features/users/channel-access"; // [ROLE-FIX · Ahasanul]
import {
  describeAttachments,
  ingestAttachment,
  modelForMediaTurn,
  type MediaAttachment,
} from "@/lib/media.server";

/** What the provider told us about a media item, before we fetch it.
 *  WhatsApp gives an id to exchange for bytes; the others give a URL. */
type RawMedia = {
  whatsappMediaId?: string;
  sourceUrl?: string;
  mime?: string;
  name?: string;
};

type Inbound = {
  provider: Provider;
  externalAccountId: string; // phone_number_id / page_id / ig_business_id
  externalThreadId: string; // sender wa id / psid / ig user id
  externalMessageId: string;
  text: string;
  media: RawMedia[];
  senderName?: string;
  timestampMs?: number;
  /** [HUMAN-TOUCH · Ahasanul] A sticker or like, as text ("👍"); never a photo for the AI. */
  sticker?: string | null;
};

// WhatsApp puts the payload under a key named after the type.
const WHATSAPP_MEDIA_TYPES = ["image", "video", "audio", "voice", "document", "sticker"] as const;

function extractWhatsAppMedia(msg: any): RawMedia[] {
  const out: RawMedia[] = [];
  for (const type of WHATSAPP_MEDIA_TYPES) {
    const node = msg?.[type];
    if (!node?.id) continue;
    out.push({
      whatsappMediaId: node.id,
      mime: node.mime_type,
      name: node.filename,
    });
  }
  return out;
}

function extractMetaMedia(message: any): RawMedia[] {
  const out: RawMedia[] = [];
  const seenUrls = new Set<string>();
  for (const a of message?.attachments ?? []) {
    const url = a?.payload?.url ?? a?.url;
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    // Messenger reports a kind ("image"/"video"/"audio"/"file") rather than a
    // mime type; map it so the model and the inbox agree on what this is.
    const kind = typeof a?.type === "string" ? a.type : "file";
    const mime =
      a?.payload?.mime_type ??
      (kind === "image" ? "image/jpeg" : kind === "video" ? "video/mp4" : kind === "audio" ? "audio/mpeg" : undefined);
    out.push({ sourceUrl: url, mime, name: a?.payload?.name });
  }
  return out;
}

function extractInbound(provider: Provider, payload: any): Inbound[] {
  const out: Inbound[] = [];
  if (provider === "whatsapp") {
    for (const entry of payload?.entry ?? []) {
      for (const change of entry?.changes ?? []) {
        const value = change?.value;
        const externalAccountId = value?.metadata?.phone_number_id;
        const contacts = value?.contacts ?? [];
        for (const msg of value?.messages ?? []) {
          const media = extractWhatsAppMedia(msg);
          // Previously anything that was not plain text was dropped here, so a
          // customer's photo never reached the inbox at all.
          if (msg.type !== "text" && media.length === 0) continue;
          const contact = contacts.find((c: any) => c.wa_id === msg.from);
          out.push({
            provider,
            externalAccountId,
            externalThreadId: msg.from,
            externalMessageId: msg.id,
            // Media messages carry their caption here.
            text: msg.text?.body ?? msg.image?.caption ?? msg.video?.caption ?? msg.document?.caption ?? "",
            media,
            senderName: contact?.profile?.name,
            timestampMs: Number(msg.timestamp) * 1000,
          });
        }
      }
    }
  } else {
    // messenger + instagram share the same shape
    for (const entry of payload?.entry ?? []) {
      const externalAccountId = entry?.id;
      for (const ev of entry?.messaging ?? []) {
        if (ev?.message?.is_echo) continue;
        const text = ev?.message?.text ?? "";
        const media = extractMetaMedia(ev?.message);
        const sticker = stickerText(ev?.message); // [HUMAN-TOUCH · Ahasanul]
        // A photo-only message has no text, which used to fail this check.
        if (!text && media.length === 0 && !sticker) continue;
        // Ignore Meta's automated comment referral text in Messenger webhook
        if (typeof text === "string" && text.startsWith("You are responding to a user comment to a post on your Page")) continue;
        out.push({
          provider,
          externalAccountId,
          externalThreadId: ev.sender?.id,
          externalMessageId: ev.message?.mid,
          text,
          media,
          sticker,
          timestampMs: ev.timestamp,
        });
      }
    }
  }
  return out;
}

export async function handleWebhookPost(provider: Provider, request: Request): Promise<Response> {
  const raw = await request.text();
  const signatureHeader = request.headers.get("x-hub-signature-256");

  const { orbitAdmin } = await import("@/integrations/orbit/client.server");

  const payload = JSON.parse(raw || "{}");
  const events = extractInbound(provider, payload);

  for (const ev of events) {
    // find the integration row this belongs to
    const { data: integ } = await orbitAdmin
      .from("integrations")
      .select("id, workspace_id, credentials, status")
      .eq("provider", provider)
      .eq("external_account_id", ev.externalAccountId)
      .maybeSingle();
    if (!integ) continue;

    const appSecret = (integ.credentials as any)?.app_secret ?? "";
    if (!verifyMetaSignature(raw, signatureHeader, appSecret)) {
      // Bad signature — skip this event but keep returning 200 so Meta doesn't retry storm
      continue;
    }

    // dedupe by external_message_id
    if (ev.externalMessageId) {
      const { data: existing } = await orbitAdmin
        .from("messages")
        .select("id")
        .eq("workspace_id", integ.workspace_id)
        .eq("external_message_id", ev.externalMessageId)
        .limit(1);
      if (existing && existing.length > 0) continue;
    }


    // upsert contact (phone for WhatsApp, external id for FB/IG stored in custom_fields)
    type ContactRow = { id: string; full_name: string; email: string | null; phone: string | null; tags: string[] | null; lead_score: number | null };
    let contactId: string | null = null;
    let contactCreated = false;
    let contactRow: ContactRow | null = null;

    if (provider === "whatsapp") {
      const { data: existing } = await orbitAdmin
        .from("contacts")
        .select("id, full_name, email, phone, tags, lead_score")
        .eq("workspace_id", integ.workspace_id)
        .eq("phone", ev.externalThreadId)
        .maybeSingle();
      if (existing) {
        contactId = existing.id;
        contactRow = existing as ContactRow;
      } else {
        const { data: created } = await orbitAdmin
          .from("contacts")
          .insert({
            workspace_id: integ.workspace_id,
            full_name: ev.senderName ?? `WhatsApp ${ev.externalThreadId.slice(-4)}`,
            phone: ev.externalThreadId,
            tags: ["whatsapp", "inbox"],
            custom_fields: { source: "whatsapp_inbox", wa_id: ev.externalThreadId } as any,
          })
          .select("id, full_name, email, phone, tags, lead_score")
          .single();
        contactId = created?.id ?? null;
        contactRow = (created as ContactRow) ?? null;
        contactCreated = !!created;
      }
    } else {
      const key = provider === "messenger" ? "psid" : "ig_user_id";
      const { data: matches } = await orbitAdmin
        .from("contacts")
        .select("id, full_name, email, phone, tags, lead_score, custom_fields")
        .eq("workspace_id", integ.workspace_id);
      const match = (matches ?? []).find((m: any) => (m.custom_fields as any)?.[key] === ev.externalThreadId);
      if (match) {
        contactId = match.id;
        contactRow = match as ContactRow;
      } else {
        const { data: created } = await orbitAdmin
          .from("contacts")
          .insert({
            workspace_id: integ.workspace_id,
            full_name: ev.senderName ?? `${provider} ${ev.externalThreadId.slice(-4)}`,
            tags: [provider, "inbox"],
            custom_fields: {
              source: `${provider}_inbox`,
              [key]: ev.externalThreadId,
              page_id: integ.external_account_id,
              meta_account_id: integ.external_account_id,
            } as any,
          })
          .select("id, full_name, email, phone, tags, lead_score")
          .single();
        contactId = created?.id ?? null;
        contactRow = (created as ContactRow) ?? null;
        contactCreated = !!created;
      }
    }

    // [CONTACT-NAMES · Ahasanul] "messenger 4233" until we know better.
    if (contactRow) {
      const { withRealName } = await import("@/features/contact-names/names.server");
      contactRow = await withRealName(contactRow, {
        workspaceId: integ.workspace_id,
        provider,
        threadId: ev.externalThreadId,
        token: (integ.credentials as { access_token?: string } | null)?.access_token,
        known: ev.senderName,
      });

      // Auto-extract customer phone and explicit name from incoming message if available
      if (ev.text) {
        try {
          const { extractPhoneNumber, extractCustomerName, isPlaceholderName } = await import("@/lib/leads-extraction");
          const foundPhone = extractPhoneNumber(ev.text);
          if (foundPhone && !contactRow.phone) {
            await orbitAdmin
              .from("contacts")
              .update({ phone: foundPhone, updated_at: new Date().toISOString() } as any)
              .eq("id", contactRow.id);
            contactRow.phone = foundPhone;
          }
          if (isPlaceholderName(contactRow.full_name)) {
            const foundName = extractCustomerName(ev.text);
            if (foundName) {
              await orbitAdmin
                .from("contacts")
                .update({ full_name: foundName, updated_at: new Date().toISOString() } as any)
                .eq("id", contactRow.id);
              contactRow.full_name = foundName;
            }
          }
        } catch (extractErr) {
          console.warn("[meta-webhook] lead extraction notice:", extractErr);
        }
      }
    }

    // Fire contact_created automation trigger for newly upserted inbox contacts
    if (contactCreated && contactRow) {
      const row = contactRow as ContactRow;
      try {
        const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
        await dispatchTrigger({
          workspaceId: integ.workspace_id,
          triggerType: "contact_created",
          source: `meta.${provider}.inbox`,
          context: {
            contact_id: row.id,
            contact_email: row.email ?? "",
            contact_name: row.full_name,
            contact_phone: row.phone ?? "",
            contact_tags: row.tags ?? [],
            contact_score: row.lead_score ?? 0,
            channel: provider,
          },
        });
      } catch (e) { console.error("[dispatch contact_created inbox]", e); }
    }


    // find or create conversation
    const { data: convExistingList } = await orbitAdmin
      .from("conversations")
      .select("id")
      .eq("workspace_id", integ.workspace_id)
      .eq("channel", provider)
      .eq("integration_id", integ.id)
      .eq("external_thread_id", ev.externalThreadId)
      .order("created_at", { ascending: true })
      .limit(1);

    let conversationId = convExistingList?.[0]?.id ?? null;

    if (!conversationId) {
      const { data: created } = await orbitAdmin
        .from("conversations")
        .insert({
          workspace_id: integ.workspace_id,
          contact_id: contactId,
          channel: provider,
          status: "open",
          integration_id: integ.id,
          external_thread_id: ev.externalThreadId,
          last_message_at: ev.timestampMs ? new Date(ev.timestampMs).toISOString() : new Date().toISOString(),
          unread_count: 1,
          ai_reply_enabled: true,
        })
        .select("id")
        .single();
      conversationId = created?.id ?? null;
    } else {
      await orbitAdmin.rpc; // noop for type
      await orbitAdmin
        .from("conversations")
        .update({
          last_message_at: ev.timestampMs ? new Date(ev.timestampMs).toISOString() : new Date().toISOString(),
        })
        .eq("id", conversationId);
    }

    if (!conversationId) continue;

    // Pull any media into our own storage before recording the message, so the
    // inbox keeps working after the provider's links expire.
    const attachments: MediaAttachment[] = [];
    if (ev.media.length > 0) {
      const accessToken = (integ.credentials as any)?.access_token ?? "";
      for (let i = 0; i < ev.media.length; i++) {
        const raw = ev.media[i];
        const stored = await ingestAttachment(orbitAdmin as never, {
          workspaceId: integ.workspace_id,
          messageExternalId: ev.externalMessageId ?? `${Date.now()}`,
          index: i,
          whatsappMediaId: raw.whatsappMediaId,
          accessToken,
          sourceUrl: raw.sourceUrl,
          mime: raw.mime,
          name: raw.name,
        });
        if (stored) attachments.push(stored);
      }
    }

    // [VOICE · Ahasanul] The words of a voice message become the message, so all
    // that follows treats it as typed.
    const voices = await import("@/features/voice-messages/transcribe.server");
    if (attachments.some((a) => a.type === "audio")) {
      const said = await voices.readVoices(attachments, {
        workspaceId: integ.workspace_id,
        integrationId: integ.id,
      });
      if (said) ev.text = [ev.text, said].filter(Boolean).join("\n");
    }

    // The inbox hides this label when it has the attachment to show, but the
    // agent's history and any list view still need words.
    const messageBody = ev.text || ev.sticker || describeAttachments(attachments); // [HUMAN-TOUCH · Ahasanul] sticker as text

    await orbitAdmin.from("messages").insert({
      workspace_id: integ.workspace_id,
      conversation_id: conversationId,
      direction: "inbound",
      body: messageBody,
      attachments: attachments as unknown as never,
      external_message_id: ev.externalMessageId,
      delivery_status: "delivered",
    });

    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${integ.workspace_id}`, {
        type: "message",
        integrationId: integ.id, // [ROLE-FIX · Ahasanul] a helper's popup: own channels only
        conversationId,
        provider: ev.provider,
        direction: "inbound",
        senderName: ev.senderName || "Customer",
        body: messageBody,
      });
    } catch (e) {
      console.warn("[inboxEvents emit]", e);
    }

    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId: integ.workspace_id,
        triggerType: "message_received",
        source: `meta.${"meta"}`,
        context: {
          conversation_id: conversationId,
          integration_id: integ.id,
          channel: "meta",
          message_text: ev.text ?? "",
          external_thread_id: ev.externalThreadId,
          external_message_id: ev.externalMessageId,
        },
      });
    } catch (e) { console.error("[dispatch message_received]", e); }

    try {
      const { data: members } = await orbitAdmin
        .from("workspace_members")
        .select("user_id, role, permissions, assigned_channels") // [ROLE-FIX · Ahasanul]
        .eq("workspace_id", integ.workspace_id);

      const senderTitle = ev.senderName || "Customer";
      const bodyPreview = (ev.text || "Sent an attachment").slice(0, 150);

      for (const m of (members ?? []).filter((x: any) => hearsAboutChannel(x, integ.id))) {
        await orbitAdmin.from("notifications").insert({
          workspace_id: integ.workspace_id,
          user_id: m.user_id,
          type: "message",
          title: `New ${ev.provider} message from ${senderTitle}`,
          body: bodyPreview,
          link: `/inbox`,
        });
      }
    } catch (notifErr) {
      console.warn("[meta webhook] notification insert failed", notifErr);
    }

    // ---- Auto-reply pipeline (channel deployment + handoff) ----
    try {
      const { data: dep } = await orbitAdmin
        .from("agent_deployments")
        .select("*")
        .eq("integration_id", integ.id)
        .eq("is_enabled", true)
        .maybeSingle();
      if (!dep) continue;

      // Check conversation-level AI toggle (ai_reply_enabled)
      const { data: convAiRow } = await orbitAdmin
        .from("conversations")
        .select("ai_reply_enabled")
        .eq("id", conversationId)
        .maybeSingle();
      if (convAiRow && convAiRow.ai_reply_enabled === false) {
        console.log(`[meta-webhook] AI auto-reply paused for conversation ${conversationId}`);
        continue;
      }

      // 1. Explicit handoff keyword → mark pending, send handoff message, stop.
      const kwHit = matchHandoffKeyword(ev.text, dep.handoff_keywords ?? []);
      if (kwHit) {
        await handoff(integ, dep, ev, conversationId, `keyword:${kwHit}`);
        continue;
      }

      // 2. Outside business hours → send OOH message, no AI.
      if (!isWithinBusinessHours(dep.business_hours)) {
        await sendAndLog(integ, ev, conversationId, dep.out_of_hours_message);
        continue;
      }

      // 3. Run the agent.
      const { data: agent } = await orbitAdmin
        .from("ai_agents")
        .select("id, model, temperature, system_prompt, tools, is_active")
        .eq("id", dep.agent_id)
        .maybeSingle();
      if (!agent || !agent.is_active) continue;

      // [HUMAN-TOUCH · Ahasanul] Seen + "typing…" now, and the customer's name.
      const touch = await prepareHumanTouch(agent.id, {
        provider: ev.provider,
        creds: (integ.credentials ?? {}) as ReplyChannel["creds"],
        recipient: ev.externalThreadId,
        knownName: contactRow?.full_name,
      });

      const toolIds = Array.isArray(agent.tools)
        ? (agent.tools as unknown[]).filter((v): v is string => typeof v === "string")
        : [];

      // Recent history for context (last 6 turns)
      const { data: recent } = await orbitAdmin
        .from("messages")
        .select("direction, body")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(7);
      const history = (recent ?? [])
        .reverse()
        .slice(0, -1) // drop the message we just inserted
        .filter((m: any) => m.body)
        .map((m: any) => ({
          role: m.direction === "inbound" ? ("user" as const) : ("assistant" as const),
          content: String(m.body),
        }));

      // Media only forces a different model when the agent runs on our own
      // server, since that model cannot see an image at all. An agent already
      // set to a cloud model keeps it — see modelForMediaTurn.
      // [HUMAN-TOUCH · Ahasanul] A sticker is its text ("👍"), not a photo to look at.
      // [VOICE · Ahasanul] A voice nobody could read goes to the team, unanswered by the AI.
      if (voices.voiceNeedsTeam(attachments)) {
        await handoff(integ, dep, ev, conversationId, `agent:${VOICE_HANDOVER_REASON}`);
        continue;
      }
      const aiMedia = ev.sticker ? [] : voices.withoutReadVoices(attachments); // [VOICE · Ahasanul]
      const turn = await modelForMediaTurn(agent.model, aiMedia);
      // [CHECKOUT · Ahasanul] A customer asking to order gets the order button after the reply (if switched on).
      const checkoutAi = await import("@/features/checkout/ai.server");
      const orderButton = await checkoutAi.orderButtonDue(ev.provider, integ.id, conversationId, ev.text);
      const basePrompt = humanTouchPrompt(agent.system_prompt, touch); // [HUMAN-TOUCH · Ahasanul]

      const result = await runAgentTurn({
        model: turn.model,
        canReadMedia: turn.canReadMedia,
        temperature: Number(agent.temperature),
        systemPrompt: orderButton ? checkoutAi.withOrderButtonNote(basePrompt) : basePrompt, // [CHECKOUT · Ahasanul]
        userText: messageBody,
        attachments: aiMedia.length > 0 ? aiMedia : undefined, // [HUMAN-TOUCH · Ahasanul]
        history,
        toolIds,
        workspaceId: integ.workspace_id,
        agentId: agent.id,
        // [ACCOUNTING · Ahasanul] Billed to this Page or channel's owner.
        usage: { workspaceId: integ.workspace_id, integrationId: integ.id, feature: "agent_reply" },
        orbit: orbitAdmin as unknown as Parameters<typeof runAgentTurn>[0]["orbit"],
        sendsPhotos: true, // [KNOWLEDGE-IMAGES · Ahasanul]
      });

      if (result.escalate) {
        // [KNOWLEDGE-IMAGES · Ahasanul] What the customer's photo shows, before the team's message.
        if (result.escalate_reason === PHOTO_HANDOVER_REASON && result.content.trim()) {
          await sendAndLog(integ, ev, conversationId, result.content.trim());
        }
        await handoff(integ, dep, ev, conversationId, `agent:${result.escalate_reason ?? "requested"}`);
        continue;
      }

      const reply = result.content?.trim();
      if (reply) {
        // [HUMAN-TOUCH · Ahasanul] Short messages with natural pauses, if switched on.
        await deliverWithHumanTouch(touch, reply, (part) =>
          sendAndLog(integ, ev, conversationId, part),
        );
      }
      // [KNOWLEDGE-IMAGES · Ahasanul] Knowledge base photos the reply asked for, after the text.
      const { sendKnowledgePhotos } = await import("@/features/knowledge-images/send.server");
      await sendKnowledgePhotos({
        photos: result.photos,
        provider: ev.provider,
        creds: (integ.credentials ?? {}) as Parameters<typeof sendProviderMessage>[1],
        recipient: ev.externalThreadId,
        workspaceId: integ.workspace_id,
        conversationId,
      });
      // [CHECKOUT · Ahasanul] The Order Now / Cancel buttons, after the AI's answer.
      if (orderButton) await checkoutAi.sendOrderButtonForAi(integ.workspace_id, conversationId);
    } catch (err) {
      console.error("[auto-reply] failed", err);
    }
  }

  // [CHECKOUT · Ahasanul] "Cancel" on the order button (other button taps are still ignored).
  if (provider === "messenger") {
    try {
      const { handleCancelTaps } = await import("@/features/checkout/postback.server");
      await handleCancelTaps(payload, raw, signatureHeader);
    } catch (err) {
      console.error("[meta-webhook] order button cancel error:", err);
    }
  }

  // Handle Facebook Feed / Instagram Comments webhook changes
  try {
    await processMetaCommentChanges(provider, payload);
  } catch (err) {
    console.error("[meta-webhook] processMetaCommentChanges error:", err);
  }

  return new Response("ok", { status: 200 });
}

async function sendAndLog(
  integ: { id: string; workspace_id: string; credentials: unknown },
  ev: Inbound,
  conversationId: string,
  text: string,
) {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const creds = (integ.credentials ?? {}) as Parameters<typeof sendProviderMessage>[1];
  const send = await sendProviderMessage(ev.provider, creds, ev.externalThreadId, text, { isAi: true });
  // [SEND-ERRORS · Ahasanul] Keep the provider's reason, so a failed reply can be explained.
  if (!send.ok) console.error("[auto-reply] send failed", { provider: ev.provider, integrationId: integ.id, error: send.error });
  await orbitAdmin.from("messages").insert({
    workspace_id: integ.workspace_id,
    conversation_id: conversationId,
    direction: "outbound",
    body: text,
    external_message_id: send.externalMessageId ?? null,
    delivery_status: send.ok ? "sent" : "failed",
    is_ai: true,
  });

  try {
    const { inboxEvents } = await import("@/lib/inbox-events.server");
    inboxEvents.emit(`inbox:${integ.workspace_id}`, {
      type: "message",
      conversationId,
      provider: ev.provider,
      direction: "outbound",
      body: text,
      isAi: true,
    });
  } catch (e) {
    console.warn("[inboxEvents emit ai reply]", e);
  }
}

async function handoff(
  integ: { id: string; workspace_id: string; credentials: unknown },
  dep: { handoff_message: string },
  ev: Inbound,
  conversationId: string,
  reason: string,
) {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { resolveAssignment } = await import("@/lib/assignment-rules.server");

  // Look up contact for this conversation so tag/business-unit rules can match
  const { data: convRow } = await orbitAdmin
    .from("conversations")
    .select("contact_id")
    .eq("id", conversationId)
    .maybeSingle();

  const match = await resolveAssignment(orbitAdmin as any, {
    workspaceId: integ.workspace_id,
    channel: ev.provider,
    messageText: ev.text,
    contactId: convRow?.contact_id ?? null,
  });

  const tags = ["ai_handoff"];
  if (match?.queue_tag) tags.push(match.queue_tag);

  const patch: Record<string, unknown> = { status: "pending", tags };
  if (match?.assignee_id) patch.assignee_id = match.assignee_id;

  await orbitAdmin.from("conversations").update(patch as never).eq("id", conversationId);

  await sendAndLog(integ, ev, conversationId, dep.handoff_message);
  await orbitAdmin.from("activities").insert({
    workspace_id: integ.workspace_id,
    action: "ai_handoff",
    entity_type: "conversation",
    entity_id: conversationId,
    metadata: {
      reason,
      rule_id: match?.rule_id ?? null,
      rule_name: match?.rule_name ?? null,
      assignee_id: match?.assignee_id ?? null,
      queue_tag: match?.queue_tag ?? null,
    },
  });
}

async function processMetaCommentChanges(provider: Provider, payload: any) {
  if (provider !== "messenger" && provider !== "instagram") return;
  const { sql } = await import("@/lib/db.server");
  const { handleNewCommentAutomation } = await import("@/lib/comment-automation.server");

  for (const entry of payload?.entry ?? []) {
    const externalAccountId = entry?.id;
    for (const change of entry?.changes ?? []) {
      const field = change?.field;
      const val = change?.value;
      if (!val) continue;

      // Facebook Feed comment: field === "feed", item === "comment", verb === "add"
      if (provider === "messenger" && field === "feed" && val.item === "comment" && val.verb === "add") {
        const commentId = val.comment_id;
        const postId = val.post_id;
        const parentId = val.parent_id !== postId ? val.parent_id : null;
        const senderId = val.from?.id || "unknown";
        const senderName = val.from?.name || "User";
        const senderAvatar = senderId && senderId !== "unknown" ? `https://graph.facebook.com/${senderId}/picture?type=small` : null;
        const message = val.message || "";
        const createdTime = val.created_time
          ? new Date(val.created_time * 1000).toISOString()
          : new Date().toISOString();

        const integRes = await sql(
          `SELECT id, workspace_id, credentials FROM public.integrations WHERE provider = 'messenger' AND external_account_id = $1 AND status = 'connected';`,
          [externalAccountId],
        );
        const integ = integRes.rows[0];
        if (!integ) continue;

        const pageToken = integ.credentials?.access_token || integ.credentials?.page_access_token;
        let internalPostId: string | null = null;

        const rawPhotoId = postId.includes("_") ? postId.split("_")[1] : postId;

        // 1. Check if post is already tracked in DB (by external_post_id, alt_post_ids, target_id, or permalink)
        const existingPostRes = await sql(
          `SELECT id FROM public.social_posts 
           WHERE integration_id = $1 
             AND (
               external_post_id = $2 
               OR external_post_id = $3
               OR metadata->>'target_id' = $3
               OR metadata->'alt_post_ids' ? $2
               OR metadata->'alt_post_ids' ? $3
               OR permalink LIKE '%' || $3 || '%'
               OR metadata->>'share_url' LIKE '%' || $3 || '%'
             )
           ORDER BY (CASE WHEN external_post_id = $2 THEN 0 ELSE 1 END) ASC
           LIMIT 1;`,
          [integ.id, postId, rawPhotoId],
        );
        if (existingPostRes.rows[0]?.id) {
          internalPostId = existingPostRes.rows[0].id;
        } else if (pageToken) {
          // 2. Resolve post via Graph API (checks cover/photo deduplication and retrieves real caption & posted_at)
          try {
            const { fetchAndUpsertSingleFacebookPost } = await import("@/lib/comments.server");
            internalPostId = await fetchAndUpsertSingleFacebookPost({
              workspaceId: integ.workspace_id,
              integrationId: integ.id,
              postId,
              pageAccessToken: pageToken,
            });
          } catch (err) {
            console.warn("[meta-webhook] Failed to resolve single post on comment webhook:", err);
          }
        }

        // 3. Fallback: if not yet resolved, insert placeholder
        if (!internalPostId) {
          const postRes = await sql(
            `INSERT INTO public.social_posts (workspace_id, integration_id, platform, external_post_id, caption, posted_at, updated_at)
             VALUES ($1, $2, 'facebook', $3, '', $4, NOW())
             ON CONFLICT (integration_id, external_post_id) DO UPDATE SET updated_at = NOW()
             RETURNING id;`,
            [integ.workspace_id, integ.id, postId, createdTime],
          );
          internalPostId = postRes.rows[0]?.id;
        }
        if (!internalPostId) continue;

        const isFromPage = senderId === externalAccountId;
        const commentRowRes = await sql(
          `INSERT INTO public.social_comments (
            workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, sender_avatar, message, is_from_page, created_at, updated_at
          ) VALUES ($1, $2, $3, 'facebook', $4, $5, $6, $7, $8, $9, $10, $11, NOW())
          ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
            sender_name = CASE WHEN EXCLUDED.sender_name != 'User' THEN EXCLUDED.sender_name ELSE social_comments.sender_name END,
            sender_id = CASE WHEN EXCLUDED.sender_id != 'unknown' THEN EXCLUDED.sender_id ELSE social_comments.sender_id END,
            sender_avatar = COALESCE(EXCLUDED.sender_avatar, social_comments.sender_avatar),
            message = EXCLUDED.message,
            updated_at = NOW()
          RETURNING id;`,
          [
            integ.workspace_id,
            integ.id,
            internalPostId,
            commentId,
            parentId,
            senderId,
            senderName,
            senderAvatar,
            message,
            isFromPage,
            createdTime,
          ],
        );

        // If this is a Page reply to a customer comment, resolve and update the parent comment author if parent is currently 'User'
        if (parentId && isFromPage) {
          try {
            const { sanitizeSocialSenderName, extractNameFromReplyText } = await import("@/lib/comments.server");
            let parentName: string | null = null;
            let parentUserId: string | null = null;

            if (Array.isArray(val.message_tags)) {
              const userTag = val.message_tags.find(
                (t: any) => t.type === "user" && t.id !== externalAccountId && sanitizeSocialSenderName(t.name),
              );
              if (userTag) {
                parentName = sanitizeSocialSenderName(userTag.name);
                parentUserId = userTag.id || null;
              }
            }
            if (!parentName && message) {
              parentName = extractNameFromReplyText(message);
            }

            if (parentName) {
              await sql(
                `UPDATE public.social_comments
                 SET sender_name = $1,
                     sender_id = CASE WHEN sender_id = 'unknown' AND $2::text IS NOT NULL THEN $2 ELSE sender_id END,
                     sender_avatar = COALESCE(sender_avatar, CASE WHEN $2::text IS NOT NULL THEN 'https://graph.facebook.com/' || $2 || '/picture?type=small' ELSE NULL END),
                     updated_at = NOW()
                 WHERE integration_id = $3 AND external_comment_id = $4 AND sender_name = 'User';`,
                [parentName, parentUserId, integ.id, parentId],
              );
            }
          } catch (nameErr) {
            console.warn("[meta-webhook] Failed to resolve parent comment name on reply:", nameErr);
          }
        }

        const newCommentId = commentRowRes.rows[0]?.id;

        // Emit real-time SSE event for live comment updates
        if (newCommentId) {
          try {
            const { inboxEvents } = await import("@/lib/inbox-events.server");
            inboxEvents.emit(`inbox:${integ.workspace_id}`, {
              type: "comment",
              integrationId: integ.id, // [ROLE-FIX · Ahasanul]
              postId: internalPostId,
              commentId: newCommentId,
              senderName,
              message,
              platform: "facebook",
              isFromPage,
            });
          } catch (e) {
            console.warn("[meta-webhook] comment event emit error:", e);
          }
        }

        if (newCommentId && !isFromPage) {
          handleNewCommentAutomation(newCommentId).catch((err) =>
            console.error("[meta-webhook] Comment automation error:", err),
          );
        }
      }

      // Instagram Comment: field === "comments"
      if (provider === "instagram" && field === "comments") {
        const commentId = val.id;
        const text = val.text || "";
        const senderId = val.from?.id || "unknown";
        const senderName = val.from?.username || "User";
        const mediaId = val.media?.id;

        const integRes = await sql(
          `SELECT id, workspace_id, credentials FROM public.integrations WHERE provider = 'instagram' AND external_account_id = $1 AND status = 'connected';`,
          [externalAccountId],
        );
        const integ = integRes.rows[0];
        if (!integ) continue;

        const igToken = integ.credentials?.access_token || integ.credentials?.page_access_token;
        const targetMediaId = mediaId || commentId;
        let internalPostId: string | null = null;

        // 1. Check if post is already in DB
        const existingIgPostRes = await sql(
          `SELECT id FROM public.social_posts WHERE integration_id = $1 AND external_post_id = $2;`,
          [integ.id, targetMediaId],
        );
        if (existingIgPostRes.rows[0]?.id) {
          internalPostId = existingIgPostRes.rows[0].id;
        } else if (igToken && mediaId) {
          // 2. Resolve via Instagram Graph API
          try {
            const { fetchAndUpsertSingleInstagramMedia } = await import("@/lib/comments.server");
            internalPostId = await fetchAndUpsertSingleInstagramMedia({
              workspaceId: integ.workspace_id,
              integrationId: integ.id,
              mediaId,
              accessToken: igToken,
            });
          } catch (err) {
            console.warn("[meta-webhook] Failed to resolve Instagram media on comment webhook:", err);
          }
        }

        // 3. Fallback: if not yet resolved, insert placeholder
        if (!internalPostId) {
          const postRes = await sql(
            `INSERT INTO public.social_posts (workspace_id, integration_id, platform, external_post_id, caption, posted_at, updated_at)
             VALUES ($1, $2, 'instagram', $3, '', NOW(), NOW())
             ON CONFLICT (integration_id, external_post_id) DO UPDATE SET updated_at = NOW()
             RETURNING id;`,
            [integ.workspace_id, integ.id, targetMediaId],
          );
          internalPostId = postRes.rows[0]?.id;
        }
        if (!internalPostId) continue;

        const isFromPage = senderId === externalAccountId;
        const commentRowRes = await sql(
          `INSERT INTO public.social_comments (
            workspace_id, integration_id, post_id, platform, external_comment_id, sender_id, sender_name, message, is_from_page, created_at, updated_at
          ) VALUES ($1, $2, $3, 'instagram', $4, $5, $6, $7, $8, NOW(), NOW())
          ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
            message = EXCLUDED.message,
            updated_at = NOW()
          RETURNING id;`,
          [integ.workspace_id, integ.id, internalPostId, commentId, senderId, senderName, text, isFromPage],
        );

        const newCommentId = commentRowRes.rows[0]?.id;

        // Emit real-time SSE event for live comment updates
        if (newCommentId) {
          try {
            const { inboxEvents } = await import("@/lib/inbox-events.server");
            inboxEvents.emit(`inbox:${integ.workspace_id}`, {
              type: "comment",
              integrationId: integ.id, // [ROLE-FIX · Ahasanul]
              postId: internalPostId,
              commentId: newCommentId,
              senderName,
              message: text,
              platform: "instagram",
              isFromPage,
            });
          } catch (e) {
            console.warn("[meta-webhook] IG comment event emit error:", e);
          }
        }

        if (newCommentId && !isFromPage) {
          handleNewCommentAutomation(newCommentId).catch((err) =>
            console.error("[meta-webhook] IG Comment automation error:", err),
          );
        }
      }
    }
  }
}

export async function handleWebhookVerify(provider: Provider, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode !== "subscribe" || !token || !challenge) {
    return new Response("bad request", { status: 400 });
  }
  const expected = await getMetaWebhookVerifyToken();
  if (Buffer.byteLength(token) !== Buffer.byteLength(expected)) {
    return new Response("forbidden", { status: 403 });
  }
  if (!timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
    return new Response("forbidden", { status: 403 });
  }
  return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}
