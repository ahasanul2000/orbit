import { orbitAdmin } from "@/integrations/orbit/client.server";
import { verifyTikTokSignature, sendTikTokMessage } from "@/lib/tiktok.server";
import { isWithinBusinessHours, matchHandoffKeyword, runAgentTurn } from "@/lib/agent-runtime.server";

type TikTokInboundEvent = {
  externalAccountId: string; // TikTok Business Open ID / Account ID
  externalThreadId: string; // User Open ID
  externalMessageId: string;
  text: string;
  senderName?: string;
  timestampMs?: number;
};

function extractTikTokInbound(payload: any): TikTokInboundEvent[] {
  const events: TikTokInboundEvent[] = [];
  if (!payload || typeof payload !== "object") return events;

  // Format 1: Direct single event payload (e.g. { event: "im.message.receive", content: { text: "...", from_user_id: "..." } })
  if (payload.event === "im.message.receive" || payload.event === "message" || payload.type === "message") {
    const content = payload.content || payload.data || payload.message || payload;
    const text = content?.text || content?.body || payload?.text || "";
    const senderOpenId =
      content?.from_user_id ||
      content?.sender_open_id ||
      payload?.from_user_id ||
      payload?.open_id ||
      content?.open_id ||
      content?.from;
    const bizOpenId = content?.to_user_id || payload?.business_id || payload?.client_key || "";
    const msgId = content?.message_id || payload?.message_id || `tt_msg_${Date.now()}`;

    if (text && senderOpenId) {
      events.push({
        externalAccountId: bizOpenId,
        externalThreadId: String(senderOpenId),
        externalMessageId: String(msgId),
        text: String(text),
        senderName: content?.sender_name || payload?.sender_name || `TikTok User (${String(senderOpenId).slice(-4)})`,
        timestampMs: payload.create_time ? Number(payload.create_time) * 1000 : Date.now(),
      });
      return events;
    }
  }

  // Format 2: Batched entries payload (entry: [...], data: [...], events: [...])
  const entries = Array.isArray(payload.entry)
    ? payload.entry
    : Array.isArray(payload.data?.events)
    ? payload.data.events
    : Array.isArray(payload.events)
    ? payload.events
    : [payload];

  for (const entry of entries) {
    const bizOpenId = entry?.business_id || entry?.open_id || payload?.event?.business_id || payload?.client_key || "";
    const msgList = Array.isArray(entry?.messages)
      ? entry.messages
      : Array.isArray(entry?.events)
      ? entry.events
      : [entry];

    for (const item of msgList) {
      const content = item?.content || item?.message || item?.data || item;
      const text = content?.text || content?.body || item?.text || "";
      const senderOpenId =
        content?.from_user_id ||
        content?.sender_open_id ||
        item?.from_user_id ||
        item?.sender_open_id ||
        item?.from ||
        item?.sender?.id;
      const msgId = content?.message_id || item?.message_id || item?.msg_id || item?.id || `tt_msg_${Date.now()}`;

      if (text && senderOpenId) {
        events.push({
          externalAccountId: bizOpenId,
          externalThreadId: String(senderOpenId),
          externalMessageId: String(msgId),
          text: String(text),
          senderName: item?.sender?.name || item?.sender_name || `TikTok User (${String(senderOpenId).slice(-4)})`,
          timestampMs: item?.timestamp || item?.create_time ? Number(item.timestamp || item.create_time) : Date.now(),
        });
      }
    }
  }

  return events;
}

export async function handleTikTokWebhookVerify(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const challenge = url.searchParams.get("challenge") ?? url.searchParams.get("hub.challenge");
  if (challenge) {
    return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("ok", { status: 200 });
}

export async function handleTikTokWebhookPost(request: Request): Promise<Response> {
  const raw = await request.text();
  console.log("[tiktok-webhook] incoming POST:", raw);

  const signatureHeader =
    request.headers.get("x-tiktok-signature") ||
    request.headers.get("X-TikTok-Signature") ||
    request.headers.get("x-signature") ||
    request.headers.get("tiktok-signature");

  let payload: any = {};
  try {
    payload = JSON.parse(raw || "{}");
  } catch {
    payload = {};
  }

  // TikTok verification challenge during webhook setup / test
  if (payload?.challenge || payload?.event === "verify") {
    const ch = payload.challenge || payload.data?.challenge || "ok";
    return new Response(typeof ch === "string" ? ch : JSON.stringify({ challenge: ch }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const events = extractTikTokInbound(payload);

  for (const ev of events) {
    // Find the TikTok integration record in database
    let query = orbitAdmin.from("integrations").select("id, workspace_id, credentials, status").eq("provider", "tiktok");
    if (ev.externalAccountId) {
      query = query.eq("external_account_id", ev.externalAccountId);
    }
    
    const { data: integList } = await query;
    let integ = integList?.[0];
    if (!integ) {
      const { data: fallbackList } = await orbitAdmin
        .from("integrations")
        .select("id, workspace_id, credentials, status")
        .eq("provider", "tiktok")
        .eq("status", "connected");
      integ = fallbackList?.[0];
    }
    if (!integ) continue;

    const clientSecret = (integ.credentials as any)?.client_secret ?? "";
    if (signatureHeader && clientSecret && !verifyTikTokSignature(raw, signatureHeader, clientSecret)) {
      // Signature mismatch - skip event safely
      continue;
    }

    // Deduplicate by external_message_id
    if (ev.externalMessageId) {
      const { data: existing } = await orbitAdmin
        .from("messages")
        .select("id")
        .eq("workspace_id", integ.workspace_id)
        .eq("external_message_id", ev.externalMessageId)
        .maybeSingle();
      if (existing) continue;
    }

    // Upsert contact for TikTok user
    let contactId: string | null = null;
    let contactCreated = false;
    
    const { data: matches } = await orbitAdmin
      .from("contacts")
      .select("id, full_name, email, phone, tags, lead_score, custom_fields")
      .eq("workspace_id", integ.workspace_id);
      
    const match = (matches ?? []).find((m: any) => (m.custom_fields as any)?.tiktok_open_id === ev.externalThreadId);
    if (match) {
      contactId = match.id;
    } else {
      const { data: created } = await orbitAdmin
        .from("contacts")
        .insert({
          workspace_id: integ.workspace_id,
          full_name: ev.senderName ?? `TikTok ${ev.externalThreadId.slice(-4)}`,
          tags: ["tiktok", "inbox"],
          custom_fields: { source: "tiktok_inbox", tiktok_open_id: ev.externalThreadId } as any,
        })
        .select("id")
        .single();
      contactId = created?.id ?? null;
      contactCreated = !!created;
    }

    // Fire contact_created trigger for new contact
    if (contactCreated && contactId) {
      try {
        const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
        await dispatchTrigger({
          workspaceId: integ.workspace_id,
          triggerType: "contact_created",
          source: "tiktok.inbox",
          context: {
            contact_id: contactId,
            contact_name: ev.senderName ?? `TikTok ${ev.externalThreadId.slice(-4)}`,
            channel: "tiktok",
          },
        });
      } catch (e) {
        console.error("[dispatch contact_created tiktok]", e);
      }
    }

    // Find or create conversation
    const { data: convExisting } = await orbitAdmin
      .from("conversations")
      .select("id")
      .eq("workspace_id", integ.workspace_id)
      .eq("channel", "tiktok" as any)
      .eq("external_thread_id", ev.externalThreadId)
      .maybeSingle();

    let conversationId = convExisting?.id ?? null;
    if (!conversationId) {
      const { data: created } = await orbitAdmin
        .from("conversations")
        .insert({
          workspace_id: integ.workspace_id,
          contact_id: contactId,
          channel: "tiktok" as any,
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
      await orbitAdmin
        .from("conversations")
        .update({
          last_message_at: ev.timestampMs ? new Date(ev.timestampMs).toISOString() : new Date().toISOString(),
        })
        .eq("id", conversationId);
    }

    if (!conversationId) continue;

    // Insert incoming message
    await orbitAdmin.from("messages").insert({
      workspace_id: integ.workspace_id,
      conversation_id: conversationId,
      direction: "inbound",
      body: ev.text,
      external_message_id: ev.externalMessageId,
      delivery_status: "delivered",
    });

    // Fire message_received trigger
    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId: integ.workspace_id,
        triggerType: "message_received",
        source: "tiktok",
        context: {
          conversation_id: conversationId,
          integration_id: integ.id,
          channel: "tiktok",
          message_text: ev.text ?? "",
          external_thread_id: ev.externalThreadId,
          external_message_id: ev.externalMessageId,
        },
      });
    } catch (e) {
      console.error("[dispatch message_received tiktok]", e);
    }

    // AI Auto-reply pipeline
    try {
      let { data: dep } = await orbitAdmin
        .from("agent_deployments")
        .select("*")
        .eq("integration_id", integ.id)
        .eq("is_enabled", true)
        .maybeSingle();

      if (!dep) {
        const { data: wsDeps } = await orbitAdmin
          .from("agent_deployments")
          .select("*")
          .eq("workspace_id", integ.workspace_id)
          .eq("is_enabled", true)
          .limit(1);
        dep = wsDeps?.[0] ?? null;
      }
      if (!dep) continue;

      // Check conversation-level AI toggle (ai_reply_enabled)
      const { data: convAiRow } = await orbitAdmin
        .from("conversations")
        .select("ai_reply_enabled")
        .eq("id", conversationId)
        .maybeSingle();
      if (convAiRow && convAiRow.ai_reply_enabled === false) {
        console.log(`[tiktok-webhook] AI auto-reply paused for conversation ${conversationId}`);
        continue;
      }

      const kwHit = matchHandoffKeyword(ev.text, dep.handoff_keywords ?? []);
      if (kwHit) {
        await tiktokHandoff(integ, dep, ev, conversationId, `keyword:${kwHit}`);
        continue;
      }

      if (!isWithinBusinessHours(dep.business_hours)) {
        await sendTikTokAndLog(integ, ev, conversationId, dep.out_of_hours_message);
        continue;
      }

      const { data: agent } = await orbitAdmin
        .from("ai_agents")
        .select("id, model, temperature, system_prompt, tools, is_active")
        .eq("id", dep.agent_id)
        .maybeSingle();
      if (!agent || !agent.is_active) continue;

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

      const result = await runAgentTurn({
        model: agent.model,
        temperature: Number(agent.temperature),
        systemPrompt: agent.system_prompt,
        userText: ev.text,
        history,
        toolIds,
        workspaceId: integ.workspace_id,
        agentId: agent.id,
        // [ACCOUNTING · Ahasanul] Billed to this Page or channel's owner.
        usage: { workspaceId: integ.workspace_id, integrationId: integ.id, feature: "agent_reply" },
        orbit: orbitAdmin as unknown as Parameters<typeof runAgentTurn>[0]["orbit"],
      });

      if (result.escalate) {
        await tiktokHandoff(integ, dep, ev, conversationId, `agent:${result.escalate_reason ?? "requested"}`);
        continue;
      }

      const reply = result.content?.trim();
      if (reply) {
        await sendTikTokAndLog(integ, ev, conversationId, reply);
      }
    } catch (err) {
      console.error("[tiktok auto-reply] failed", err);
    }
  }

  return new Response("ok", { status: 200 });
}

async function sendTikTokAndLog(
  integ: { id: string; workspace_id: string; credentials: unknown },
  ev: TikTokInboundEvent,
  conversationId: string,
  text: string,
) {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const creds = (integ.credentials ?? {}) as any;
  const send = await sendTikTokMessage(creds, ev.externalThreadId, text);
  await orbitAdmin.from("messages").insert({
    workspace_id: integ.workspace_id,
    conversation_id: conversationId,
    direction: "outbound",
    body: text,
    external_message_id: send.externalMessageId ?? null,
    delivery_status: send.ok ? "sent" : "failed",
    is_ai: true,
  });
}

async function tiktokHandoff(
  integ: { id: string; workspace_id: string; credentials: unknown },
  dep: { handoff_message: string },
  ev: TikTokInboundEvent,
  conversationId: string,
  reason: string,
) {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { resolveAssignment } = await import("@/lib/assignment-rules.server");

  const { data: convRow } = await orbitAdmin
    .from("conversations")
    .select("contact_id")
    .eq("id", conversationId)
    .maybeSingle();

  const match = await resolveAssignment(orbitAdmin as any, {
    workspaceId: integ.workspace_id,
    channel: "tiktok",
    messageText: ev.text,
    contactId: convRow?.contact_id ?? null,
  });

  const tags = ["ai_handoff"];
  if (match?.queue_tag) tags.push(match.queue_tag);

  const patch: Record<string, unknown> = { status: "pending", tags };
  if (match?.assignee_id) patch.assignee_id = match.assignee_id;

  await orbitAdmin.from("conversations").update(patch as never).eq("id", conversationId);
  await sendTikTokAndLog(integ, ev, conversationId, dep.handoff_message);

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
