import { sendProviderMessage, type Provider } from "@/lib/meta.server";
import { isWithinBusinessHours, matchHandoffKeyword, runAgentTurn } from "@/lib/agent-runtime.server";
import { PHOTO_HANDOVER_REASON } from "@/features/knowledge-images/types"; // [KNOWLEDGE-IMAGES · Ahasanul]
import { VOICE_HANDOVER_REASON } from "@/features/voice-messages/types"; // [VOICE · Ahasanul]
// [HUMAN-TOUCH · Ahasanul]
import {
  deliverWithHumanTouch,
  humanTouchPrompt,
  prepareHumanTouch,
} from "@/features/human-touch/human-touch.server";
import { hearsAboutChannel } from "@/features/users/channel-access"; // [ROLE-FIX · Ahasanul]
import {
  describeAttachments,
  ingestAttachment,
  modelForMediaTurn,
  type MediaAttachment,
} from "@/lib/media.server";

const GRAPH = "https://graph.facebook.com/v21.0";

type MetaCredentials = {
  access_token?: string;
  page_id?: string;
  ig_business_id?: string;
};

type IntegrationRow = {
  id: string;
  workspace_id: string;
  provider: Provider;
  external_account_id: string | null;
  credentials: MetaCredentials | null;
  metadata: Record<string, unknown> | null;
  connected_at: string | null;
};

type MsgAttachment = { type: string; url: string; name?: string; mime?: string };

type SyncedInbound = {
  provider: "messenger" | "instagram";
  externalThreadId: string;
  externalMessageId: string;
  text: string;
  senderName?: string;
  timestampMs: number;
  attachments: MsgAttachment[];
  direction: "inbound" | "outbound";
};


type ProviderSyncResult = {
  provider: "messenger" | "instagram";
  displayName: string | null;
  externalAccountId: string | null;
  ok: boolean;
  fetchedThreads: number;
  fetchedMessages: number;
  insertedMessages: number;
  error?: string;
};

function selectedMetaAccountId(integration: IntegrationRow): string | null {
  const credentials = integration.credentials ?? {};
  const credentialAccountId = integration.provider === "messenger"
    ? credentials.page_id
    : integration.provider === "instagram"
      ? credentials.ig_business_id
      : undefined;
  return credentialAccountId ?? integration.external_account_id ?? null;
}

function accountScopedFields(
  integration: IntegrationRow,
  provider: "messenger" | "instagram",
  externalThreadId: string,
) {
  const contactKey = provider === "messenger" ? "psid" : "ig_user_id";
  const accountId = selectedMetaAccountId(integration);
  return {
    source: `${provider}_inbox_sync`,
    [contactKey]: externalThreadId,
    meta_account_id: accountId,
    page_id: provider === "messenger" ? accountId : integration.credentials?.page_id ?? null,
    ig_business_id: provider === "instagram" ? accountId : null,
  };
}

export type MetaInboxSyncResult = {
  ok: boolean;
  checkedProviders: number;
  insertedMessages: number;
  providers: ProviderSyncResult[];
};

function metaError(body: any, fallback = "Meta request failed") {
  const err = body?.error;
  return [
    err?.message ?? body?.raw ?? fallback,
    err?.code ? `code ${err.code}` : null,
    err?.error_subcode ? `subcode ${err.error_subcode}` : null,
  ].filter(Boolean).join(" · ");
}

async function graphGet(path: string, token: string, params: Record<string, string>) {
  const url = new URL(`${GRAPH}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("access_token", token);
  const res = await fetch(url);
  const body: any = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

function messageText(message: any): string {
  if (typeof message?.message === "string" && message.message.trim()) return message.message.trim();
  if (Array.isArray(message?.attachments?.data) && message.attachments.data.length > 0) return "[Attachment]";
  return "";
}

function extractAttachments(message: any): MsgAttachment[] {
  const data = message?.attachments?.data;
  if (!Array.isArray(data)) return [];
  const out: MsgAttachment[] = [];
  const seenUrls = new Set<string>();
  for (const a of data) {
    const url: string | undefined =
      a?.image_data?.url ||
      a?.image_data?.preview_url ||
      a?.video_data?.url ||
      a?.file_url ||
      a?.url ||
      a?.payload?.url;
    if (!url || typeof url !== "string" || seenUrls.has(url)) continue;
    seenUrls.add(url);
    out.push({
      type: a?.mime_type?.split("/")?.[0] || a?.type || "file",
      url,
      name: a?.name || a?.file_name,
      mime: a?.mime_type,
    });
  }
  return out;
}

async function fetchMetaConversations(integration: IntegrationRow): Promise<{
  ok: boolean;
  threads: any[];
  events: SyncedInbound[];
  threadUpdatedByThreadId?: Map<string, number>;
  error?: string;
}> {

  const credentials = integration.credentials ?? {};
  const token = credentials.access_token;
  if (!token) return { ok: false, threads: [], events: [], error: "Missing access token; reconnect this channel" };

  const provider = integration.provider;
  if (provider !== "messenger" && provider !== "instagram") {
    return { ok: true, threads: [], events: [] };
  }

  const minMessageMs = 0;

  const accountId = selectedMetaAccountId(integration);
  if (!accountId) {
    return { ok: false, threads: [], events: [], error: `Missing ${provider === "messenger" ? "Page ID" : "Instagram Business ID"}; reconnect this channel` };
  }
  if (integration.external_account_id && accountId !== integration.external_account_id) {
    return {
      ok: false,
      threads: [],
      events: [],
      error: `Selected ${provider === "messenger" ? "Page" : "Instagram account"} changed; reconnect this channel`,
    };
  }

  const path = `/${accountId}/conversations`;
  const fields = "id,updated_time,participants,messages.limit(50){id,message,from,to,created_time,attachments}";
  const threads: any[] = [];
  let after: string | undefined;

  for (let page = 0; page < 4; page += 1) {
    const params: Record<string, string> = { fields, limit: "50" };
    if (provider === "instagram") params.platform = "instagram";
    if (after) params.after = after;

    const res = await graphGet(path, token, params);
    if (!res.ok) return { ok: false, threads: [], events: [], error: metaError(res.body, `HTTP ${res.status}`) };

    const pageThreads = Array.isArray(res.body?.data) ? res.body.data : [];
    threads.push(...pageThreads);
    after = typeof res.body?.paging?.cursors?.after === "string" ? res.body.paging.cursors.after : undefined;
    if (!after || pageThreads.length === 0) break;
  }

  const events: SyncedInbound[] = [];
  const threadUpdatedByThreadId = new Map<string, number>();
  for (const thread of threads) {
    const participants = Array.isArray(thread?.participants?.data) ? thread.participants.data : [];
    const messages = Array.isArray(thread?.messages?.data) ? thread.messages.data : [];
    const threadUpdatedMs = typeof thread?.updated_time === "string" ? Date.parse(thread.updated_time) : Number.NaN;
    const otherIds = new Set<string>();
    const nonAccountParticipants = participants
      .map((p: any) => String(p?.id ?? ""))
      .filter((id: string) => id && id !== accountId);
    for (const msg of messages) {
      const senderId = msg?.from?.id ? String(msg.from.id) : "";
      if (!senderId) continue;
      const isOutbound = senderId === accountId;
      const text = messageText(msg);
      const attachments = extractAttachments(msg);
      const timestampMs = typeof msg?.created_time === "string" ? Date.parse(msg.created_time) : Number.NaN;
      if (
        (!text && attachments.length === 0) ||
        !msg?.id ||
        !Number.isFinite(timestampMs) ||
        timestampMs < minMessageMs ||
        (typeof text === "string" && text.startsWith("You are responding to a user comment to a post on your Page"))
      ) continue;

      let externalThreadId: string;
      let senderName: string | undefined;
      if (isOutbound) {
        const toList = Array.isArray(msg?.to?.data) ? msg.to.data : [];
        const toId = toList.map((t: any) => String(t?.id ?? "")).find((id: string) => id && id !== accountId);
        externalThreadId = toId || nonAccountParticipants[0] || "";
        if (!externalThreadId) continue;
        const participant = participants.find((p: any) => String(p?.id ?? "") === externalThreadId);
        senderName = participant?.name;
      } else {
        externalThreadId = senderId;
        const participant = participants.find((p: any) => String(p?.id ?? "") === senderId);
        senderName = msg?.from?.name ?? participant?.name;
      }
      otherIds.add(externalThreadId);
      events.push({
        provider,
        externalThreadId,
        externalMessageId: String(msg.id),
        text,
        senderName,
        timestampMs,
        attachments,
        direction: isOutbound ? "outbound" : "inbound",
      });
    }

    if (Number.isFinite(threadUpdatedMs)) {
      for (const p of participants) {
        const pid = String(p?.id ?? "");
        if (pid && pid !== accountId) otherIds.add(pid);
      }
      for (const id of otherIds) {
        const prev = threadUpdatedByThreadId.get(id) ?? 0;
        if (threadUpdatedMs > prev) threadUpdatedByThreadId.set(id, threadUpdatedMs);
      }
    }
  }

  events.sort((a, b) => a.timestampMs - b.timestampMs);
  return { ok: true, threads, events, threadUpdatedByThreadId };
}


async function persistSyncedInbound(orbitAdmin: any, integration: IntegrationRow, ev: SyncedInbound) {
  const { data: currentIntegration } = await orbitAdmin
    .from("integrations")
    .select("status, external_account_id")
    .eq("id", integration.id)
    .maybeSingle();
  if (
    !currentIntegration ||
    currentIntegration.status !== "connected" ||
    currentIntegration.external_account_id !== integration.external_account_id
  ) {
    return false;
  }

  if (ev.externalMessageId) {
    const { data: existing } = await orbitAdmin
      .from("messages")
      .select("id")
      .eq("workspace_id", integration.workspace_id)
      .eq("external_message_id", ev.externalMessageId)
      .limit(1);
    if (existing && existing.length > 0) return false;
  }


  const contactKey = ev.provider === "messenger" ? "psid" : "ig_user_id";
  const selectedAccountId = selectedMetaAccountId(integration);
  let contactId: string | null = null;
  let contactRow: any = null;
  let contactCreated = false;

  const { data: contacts } = await orbitAdmin
    .from("contacts")
    .select("id, full_name, email, phone, tags, lead_score, custom_fields")
    .eq("workspace_id", integration.workspace_id)
    .limit(1000);
  const matched = (contacts ?? []).find((c: any) => {
    const fields = (c.custom_fields as any) ?? {};
    return fields?.[contactKey] === ev.externalThreadId && fields?.meta_account_id === selectedAccountId;
  });

  if (matched) {
    contactId = matched.id;
    contactRow = matched;
  } else {
    const { data: created, error } = await orbitAdmin
      .from("contacts")
      .insert({
        workspace_id: integration.workspace_id,
        full_name: ev.senderName ?? `${ev.provider} ${ev.externalThreadId.slice(-4)}`,
        tags: [ev.provider, "inbox"],
        custom_fields: accountScopedFields(integration, ev.provider, ev.externalThreadId),
      })
      .select("id, full_name, email, phone, tags, lead_score")
      .single();
    if (error) throw new Error(`Contact sync failed: ${error.message}`);
    contactId = created?.id ?? null;
    contactRow = created;
    contactCreated = !!created;
  }

  // [CONTACT-NAMES · Ahasanul] A contact the webhook started as "messenger 4233".
  if (contactRow) {
    const { withRealName } = await import("@/features/contact-names/names.server");
    contactRow = await withRealName(contactRow, {
      workspaceId: integration.workspace_id,
      provider: ev.provider,
      threadId: ev.externalThreadId,
      token: (integration.credentials as { access_token?: string } | null)?.access_token,
      known: ev.senderName,
    });
  }

  if (contactCreated && contactRow) {
    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId: integration.workspace_id,
        triggerType: "contact_created",
        source: `meta.${ev.provider}.sync`,
        context: {
          contact_id: contactRow.id,
          contact_email: contactRow.email ?? "",
          contact_name: contactRow.full_name,
          contact_phone: contactRow.phone ?? "",
          contact_tags: contactRow.tags ?? [],
          contact_score: contactRow.lead_score ?? 0,
          channel: ev.provider,
        },
      });
    } catch (error) {
      console.error("[meta inbox sync] contact_created trigger failed", error);
    }
  }

  const messageAt = Number.isFinite(ev.timestampMs) ? new Date(ev.timestampMs).toISOString() : new Date().toISOString();
  const { data: existingConversations } = await orbitAdmin
    .from("conversations")
    .select("id, integration_id, unread_count")
    .eq("workspace_id", integration.workspace_id)
    .eq("channel", ev.provider)
    .eq("external_thread_id", ev.externalThreadId)
    .order("created_at", { ascending: true })
    .limit(1);

  let conversationId = existingConversations?.[0]?.id ?? null;

  if (conversationId) {
    if (existingConversations[0].integration_id !== integration.id) {
      await orbitAdmin
        .from("conversations")
        .update({ integration_id: integration.id })
        .eq("id", conversationId);
    }
  } else {
    const { data: created, error } = await orbitAdmin
      .from("conversations")
      .insert({
        workspace_id: integration.workspace_id,
        contact_id: contactId,
        channel: ev.provider,
        status: "open",
        integration_id: integration.id,
        external_thread_id: ev.externalThreadId,
        last_message_at: messageAt,
        unread_count: 0,
        ai_reply_enabled: true,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") {
        const { data: racedConversation } = await orbitAdmin
          .from("conversations")
          .select("id")
          .eq("workspace_id", integration.workspace_id)
          .eq("channel", ev.provider)
          .eq("external_thread_id", ev.externalThreadId)
          .maybeSingle();
        conversationId = racedConversation?.id ?? null;
      }
      if (!conversationId) throw new Error(`Conversation sync failed: ${error.message}`);
    }
    conversationId = created?.id ?? conversationId;
  }

  if (!conversationId) throw new Error("Conversation sync failed");

  // Messages that arrive by polling carry the same media as webhook ones, so
  // they get the same treatment: keep our own copy, because the URLs Meta
  // hands back expire and an archived conversation would break.
  const attachments: MediaAttachment[] = [];
  if (ev.attachments && ev.attachments.length > 0) {
    for (let i = 0; i < ev.attachments.length; i++) {
      const raw = ev.attachments[i];
      const stored = await ingestAttachment(orbitAdmin, {
        workspaceId: integration.workspace_id,
        messageExternalId: ev.externalMessageId ?? String(Date.now()),
        index: i,
        sourceUrl: raw.url,
        mime: raw.mime,
        name: raw.name,
      });
      attachments.push(stored ?? (raw as MediaAttachment));
    }
    ev.attachments = attachments;
    // [VOICE · Ahasanul] Only recent messages: a sync mustn't pay to read old conversations.
    if (
      ev.direction === "inbound" &&
      attachments.some((a) => a.type === "audio") &&
      Date.now() - ev.timestampMs < 15 * 60_000
    ) {
      const { readVoices } = await import("@/features/voice-messages/transcribe.server");
      const said = await readVoices(attachments, {
        workspaceId: integration.workspace_id,
        integrationId: integration.id,
      });
      if (said) ev.text = [ev.text, said].filter(Boolean).join("\n");
    }
  }

  const { error: messageError } = await orbitAdmin.from("messages").insert({
    workspace_id: integration.workspace_id,
    conversation_id: conversationId,
    direction: ev.direction,
    body: ev.text || describeAttachments(attachments),
    external_message_id: ev.externalMessageId,
    delivery_status: ev.direction === "outbound" ? "sent" : "delivered",
    created_at: messageAt,
    attachments: attachments as unknown as never,
  });
  if (messageError) throw new Error(`Message sync failed: ${messageError.message}`);


  if (ev.direction === "inbound") {
    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId: integration.workspace_id,
        triggerType: "message_received",
        source: `meta.${ev.provider}.sync`,
        context: {
          conversation_id: conversationId,
          integration_id: integration.id,
          contact_id: contactId ?? undefined,
          contact_name: contactRow?.full_name ?? undefined,
          contact_email: contactRow?.email ?? "",
          contact_phone: contactRow?.phone ?? "",
          contact_tags: contactRow?.tags ?? [],
          contact_score: contactRow?.lead_score ?? 0,
          channel: ev.provider,
          message: ev.text,
          message_text: ev.text,
          external_thread_id: ev.externalThreadId,
          external_message_id: ev.externalMessageId,
        },
      });
    } catch (error) {
      console.error("[meta inbox sync] message_received trigger failed", error);
    }

    try {
      const ageMs = Date.now() - ev.timestampMs;
      // Only notify for messages received in the last 15 minutes to avoid flood on initial sync
      if (!Number.isFinite(ev.timestampMs) || ageMs < 15 * 60_000) {
        const { data: members } = await orbitAdmin
          .from("workspace_members")
          .select("user_id, role, permissions, assigned_channels") // [ROLE-FIX · Ahasanul]
          .eq("workspace_id", integration.workspace_id);

        const senderTitle = ev.senderName || "Customer";
        const bodyPreview = (ev.text || "Sent an attachment").slice(0, 150);

        for (const m of (members ?? []).filter((x: any) => hearsAboutChannel(x, integration.id))) {
          await orbitAdmin.from("notifications").insert({
            workspace_id: integration.workspace_id,
            user_id: m.user_id,
            type: "message",
            title: `New ${ev.provider} message from ${senderTitle}`,
            body: bodyPreview,
            link: `/inbox`,
          });
        }
      }
    } catch (notifErr) {
      console.warn("[meta inbox sync] notification insert failed", notifErr);
    }

    await runAutoReplyForSyncedInbound(orbitAdmin, integration, ev, conversationId);
  }


  return true;
}

async function runAutoReplyForSyncedInbound(
  orbitAdmin: any,
  integration: IntegrationRow,
  ev: SyncedInbound,
  conversationId: string,
) {
  try {
    const ageMs = Date.now() - ev.timestampMs;
    if (!Number.isFinite(ev.timestampMs) || ageMs > 2 * 60_000) return;

    const { data: newerOutbound } = await orbitAdmin
      .from("messages")
      .select("id")
      .eq("conversation_id", conversationId)
      .eq("direction", "outbound")
      .gt("created_at", new Date(ev.timestampMs).toISOString())
      .limit(1);
    if (newerOutbound && newerOutbound.length > 0) return;

    const { data: dep } = await orbitAdmin
      .from("agent_deployments")
      .select("*")
      .eq("integration_id", integration.id)
      .eq("is_enabled", true)
      .maybeSingle();
    if (!dep) return;

    // Check conversation-level AI toggle (ai_reply_enabled)
    const { data: convAiRow } = await orbitAdmin
      .from("conversations")
      .select("ai_reply_enabled")
      .eq("id", conversationId)
      .maybeSingle();
    if (convAiRow && convAiRow.ai_reply_enabled === false) {
      console.log(`[meta-inbox-sync] AI auto-reply paused for conversation ${conversationId}`);
      return;
    }


    const kwHit = matchHandoffKeyword(ev.text, dep.handoff_keywords ?? []);
    if (kwHit) {
      await sendSyncedHandoff(orbitAdmin, integration, ev, conversationId, dep, `keyword:${kwHit}`);
      return;
    }

    if (!isWithinBusinessHours(dep.business_hours)) {
      await sendSyncedReply(orbitAdmin, integration, ev, conversationId, dep.out_of_hours_message);
      return;
    }

    const { data: agent } = await orbitAdmin
      .from("ai_agents")
      .select("id, model, temperature, system_prompt, tools, is_active")
      .eq("id", dep.agent_id)
      .maybeSingle();
    if (!agent || !agent.is_active) return;

    // [HUMAN-TOUCH · Ahasanul] Seen + "typing…" now, and the customer's name.
    const credentials = integration.credentials ?? {};
    const touch = await prepareHumanTouch(agent.id, {
      provider: ev.provider,
      creds: {
        access_token: credentials.access_token,
        page_id: credentials.page_id ?? integration.external_account_id ?? undefined,
        ig_business_id: credentials.ig_business_id,
      },
      recipient: ev.externalThreadId,
      knownName: ev.senderName,
    });

    const toolIds = Array.isArray(agent.tools)
      ? (agent.tools as unknown[]).filter((v): v is string => typeof v === "string")
      : [];

    const { data: recent } = await orbitAdmin
      .from("messages")
      .select("direction, body")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(7);
    const history = (recent ?? [])
      .reverse()
      .slice(0, -1)
      .filter((m: any) => m.body)
      .map((m: any) => ({
        role: m.direction === "inbound" ? ("user" as const) : ("assistant" as const),
        content: String(m.body),
      }));

    // Same rule as the webhook path: only an agent running on our own server
    // is handed over to a vision model, because it cannot see the attachment.
    // [VOICE · Ahasanul] A voice nobody could read goes to the team, unanswered by the AI.
    const voices = await import("@/features/voice-messages/transcribe.server");
    const allMedia = (ev.attachments ?? []) as MediaAttachment[];
    if (voices.voiceNeedsTeam(allMedia)) {
      await sendSyncedHandoff(orbitAdmin, integration, ev, conversationId, dep, `agent:${VOICE_HANDOVER_REASON}`);
      return;
    }
    const media = voices.withoutReadVoices(allMedia);
    const turn = await modelForMediaTurn(agent.model, media);

    const result = await runAgentTurn({
      model: turn.model,
      canReadMedia: turn.canReadMedia,
      temperature: Number(agent.temperature),
      systemPrompt: humanTouchPrompt(agent.system_prompt, touch), // [HUMAN-TOUCH · Ahasanul]
      userText: ev.text || describeAttachments(media),
      attachments: media.length > 0 ? media : undefined,
      history,
      toolIds,
      workspaceId: integration.workspace_id,
      agentId: agent.id,
      // [ACCOUNTING · Ahasanul] Billed to this Page or channel's owner.
      usage: { workspaceId: integration.workspace_id, integrationId: integration.id, feature: "agent_reply" },
      orbit: orbitAdmin,
      sendsPhotos: true, // [KNOWLEDGE-IMAGES · Ahasanul]
    });

    if (result.escalate) {
      // [KNOWLEDGE-IMAGES · Ahasanul] What the customer's photo shows, before the team's message.
      if (result.escalate_reason === PHOTO_HANDOVER_REASON && result.content.trim()) {
        await sendSyncedReply(orbitAdmin, integration, ev, conversationId, result.content.trim());
      }
      await sendSyncedHandoff(orbitAdmin, integration, ev, conversationId, dep, `agent:${result.escalate_reason ?? "requested"}`);
      return;
    }

    const reply = result.content?.trim();
    // [HUMAN-TOUCH · Ahasanul] Short messages with natural pauses, if switched on.
    if (reply) {
      await deliverWithHumanTouch(touch, reply, (part) =>
        sendSyncedReply(orbitAdmin, integration, ev, conversationId, part),
      );
    }
    // [KNOWLEDGE-IMAGES · Ahasanul] Knowledge base photos the reply asked for, after the text.
    if (credentials.access_token) {
      const { sendKnowledgePhotos } = await import("@/features/knowledge-images/send.server");
      await sendKnowledgePhotos({
        photos: result.photos,
        provider: ev.provider,
        creds: {
          access_token: credentials.access_token,
          page_id: credentials.page_id ?? integration.external_account_id ?? undefined,
          ig_business_id: credentials.ig_business_id,
        },
        recipient: ev.externalThreadId,
        workspaceId: integration.workspace_id,
        conversationId,
      });
    }
  } catch (error) {
    console.error("[meta inbox sync] auto-reply failed", error);
  }
}

async function sendSyncedReply(
  orbitAdmin: any,
  integration: IntegrationRow,
  ev: SyncedInbound,
  conversationId: string,
  text: string,
) {
  if (!text?.trim()) return;
  const credentials = integration.credentials ?? {};
  if (!credentials.access_token) return;
  const send = await sendProviderMessage(
    ev.provider,
    {
      access_token: credentials.access_token,
      page_id: credentials.page_id ?? integration.external_account_id ?? undefined,
      ig_business_id: credentials.ig_business_id,
    },
    ev.externalThreadId,
    text,
    { isAi: true },
  );
  // [SEND-ERRORS · Ahasanul] Keep the provider's reason, so a failed reply can be explained.
  if (!send.ok) console.error("[meta inbox sync] send failed", { provider: ev.provider, integrationId: integration.id, error: send.error });
  await orbitAdmin.from("messages").insert({
    workspace_id: integration.workspace_id,
    conversation_id: conversationId,
    direction: "outbound",
    body: text,
    external_message_id: send.externalMessageId ?? null,
    delivery_status: send.ok ? "sent" : "failed",
    is_ai: true,
  });
}

async function sendSyncedHandoff(
  orbitAdmin: any,
  integration: IntegrationRow,
  ev: SyncedInbound,
  conversationId: string,
  dep: { handoff_message: string },
  reason: string,
) {
  await orbitAdmin
    .from("conversations")
    .update({ status: "pending", tags: ["ai_handoff"] })
    .eq("id", conversationId);
  await sendSyncedReply(orbitAdmin, integration, ev, conversationId, dep.handoff_message);
  await orbitAdmin.from("activities").insert({
    workspace_id: integration.workspace_id,
    action: "ai_handoff",
    entity_type: "conversation",
    entity_id: conversationId,
    metadata: { reason, source: `meta.${ev.provider}.sync` },
  });
}

export async function syncMetaInboxForWorkspace(workspaceId: string): Promise<MetaInboxSyncResult> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data: rows, error } = await orbitAdmin
    .from("integrations")
    .select("id, workspace_id, provider, external_account_id, credentials, metadata, connected_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "connected")
    .in("provider", ["messenger", "instagram"]);
  if (error) throw new Error(error.message);

  const integrations = ((rows ?? []) as IntegrationRow[]).filter(
    (row) => row.provider === "messenger" || row.provider === "instagram",
  );

  const providers: ProviderSyncResult[] = [];
  let insertedMessages = 0;

  for (const integration of integrations) {
    const displayName = typeof integration.metadata?.display_name === "string" ? integration.metadata.display_name : null;
    const base: ProviderSyncResult = {
      provider: integration.provider as "messenger" | "instagram",
      displayName,
      externalAccountId: integration.external_account_id,
      ok: false,
      fetchedThreads: 0,
      fetchedMessages: 0,
      insertedMessages: 0,
    };

    try {
      const fetched = await fetchMetaConversations(integration);
      base.ok = fetched.ok;
      base.fetchedThreads = fetched.threads.length;
      base.fetchedMessages = fetched.events.length;
      if (!fetched.ok) {
        base.error = fetched.error;
        providers.push(base);
        continue;
      }

      for (const ev of fetched.events) {
        const { data: currentIntegration } = await orbitAdmin
          .from("integrations")
          .select("status, external_account_id")
          .eq("id", integration.id)
          .maybeSingle();
        if (
          !currentIntegration ||
          currentIntegration.status !== "connected" ||
          currentIntegration.external_account_id !== integration.external_account_id
        ) {
          break;
        }
        const inserted = await persistSyncedInbound(orbitAdmin, integration, ev);
        if (inserted) {
          base.insertedMessages += 1;
          insertedMessages += 1;
        }
      }

      // [CONTACT-NAMES · Ahasanul] Messages the webhook saved are skipped above, with their names.
      const { fillNamesFromSync } = await import("@/features/contact-names/names.server");
      await fillNamesFromSync(
        integration.workspace_id,
        integration.provider as "messenger" | "instagram",
        fetched.events.map((ev) => ({ threadId: ev.externalThreadId, name: ev.senderName })),
      );

      const updatedMap = fetched.threadUpdatedByThreadId;
      if (updatedMap && updatedMap.size > 0) {
        const { data: convs } = await orbitAdmin
          .from("conversations")
          .select("id, external_thread_id, last_message_at")
          .eq("workspace_id", integration.workspace_id)
          .eq("integration_id", integration.id)
          .in("external_thread_id", Array.from(updatedMap.keys()));
        for (const conv of convs ?? []) {
          const metaMs = updatedMap.get(conv.external_thread_id as string) ?? 0;
          const currentMs = conv.last_message_at ? Date.parse(conv.last_message_at as string) : 0;
          if (metaMs > currentMs) {
            await orbitAdmin
              .from("conversations")
              .update({ last_message_at: new Date(metaMs).toISOString() })
              .eq("id", conv.id);
          }
        }
      }

    } catch (error) {
      base.ok = false;
      base.error = error instanceof Error ? error.message : String(error);
    }

    providers.push(base);
  }

  if (insertedMessages > 0) {
    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${workspaceId}`, { type: "sync", insertedMessages });
    } catch (e) {
      console.warn("[inboxEvents sync emit]", e);
    }
  }

  return {
    ok: providers.length > 0 && providers.every((p) => p.ok),
    checkedProviders: providers.length,
    insertedMessages,
    providers,
  };
}
