// Server-only inbound webhook processor for TikTok Business Messaging.
// Uses supabaseAdmin (service role) to bypass RLS for incoming webhook processing.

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
  
  // TikTok Webhook v2 payload structure for Direct Messages
  const entries = payload?.entry ?? payload?.data?.events ?? [payload];
  for (const entry of entries) {
    const bizOpenId = entry?.business_id ?? entry?.open_id ?? payload?.event?.business_id;
    const msgList = entry?.messages ?? entry?.events ?? (payload?.event ? [payload.event] : []);
    
    for (const item of msgList) {
      if (item?.type === "message" || item?.event === "im.message.receive" || item?.text || item?.message?.text) {
        const text = item?.message?.text ?? item?.text?.body ?? item?.text ?? "";
        const senderOpenId = item?.from_user_id ?? item?.sender_open_id ?? item?.from ?? item?.sender?.id;
        const msgId = item?.message_id ?? item?.msg_id ?? item?.id ?? `tt_msg_${Date.now()}`;
        
        if (text && senderOpenId) {
          events.push({
            externalAccountId: bizOpenId ?? "",
            externalThreadId: senderOpenId,
            externalMessageId: msgId,
            text,
            senderName: item?.sender?.name ?? item?.sender_name ?? `TikTok User`,
            timestampMs: item?.timestamp ? Number(item.timestamp) : Date.now(),
          });
        }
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
  const signatureHeader = request.headers.get("x-tiktok-signature") ?? request.headers.get("X-TikTok-Signature");
  
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const payload = JSON.parse(raw || "{}");
  
  // TikTok verification challenge during webhook setup
  if (payload?.challenge) {
    return new Response(JSON.stringify({ challenge: payload.challenge }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const events = extractTikTokInbound(payload);

  for (const ev of events) {
    // Find the TikTok integration record in Supabase
    let query = supabaseAdmin.from("integrations").select("id, workspace_id, credentials, status").eq("provider", "tiktok");
    if (ev.externalAccountId) {
      query = query.eq("external_account_id", ev.externalAccountId);
    }
    
    const { data: integList } = await query;
    const integ = integList?.[0];
    if (!integ) continue;

    const clientSecret = (integ.credentials as any)?.client_secret ?? "";
    if (signatureHeader && clientSecret && !verifyTikTokSignature(raw, signatureHeader, clientSecret)) {
      // Signature mismatch - skip event safely
      continue;
    }

    // Deduplicate by external_message_id
    if (ev.externalMessageId) {
      const { data: existing } = await supabaseAdmin
        .from("messages")
        .select("id")
        .eq("external_message_id", ev.externalMessageId)
        .maybeSingle();
      if (existing) continue;
    }

    // Upsert contact for TikTok user
    let contactId: string | null = null;
    let contactCreated = false;
    
    const { data: matches } = await supabaseAdmin
      .from("contacts")
      .select("id, full_name, email, phone, tags, lead_score, custom_fields")
      .eq("workspace_id", integ.workspace_id);
      
    const match = (matches ?? []).find((m) => (m.custom_fields as any)?.tiktok_open_id === ev.externalThreadId);
    if (match) {
      contactId = match.id;
    } else {
      const { data: created } = await supabaseAdmin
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
    const { data: convExisting } = await supabaseAdmin
      .from("conversations")
      .select("id")
      .eq("workspace_id", integ.workspace_id)
      .eq("channel", "tiktok" as any)
      .eq("external_thread_id", ev.externalThreadId)
      .maybeSingle();

    let conversationId = convExisting?.id ?? null;
    if (!conversationId) {
      const { data: created } = await supabaseAdmin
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
        })
        .select("id")
        .single();
      conversationId = created?.id ?? null;
    } else {
      await supabaseAdmin
        .from("conversations")
        .update({
          last_message_at: ev.timestampMs ? new Date(ev.timestampMs).toISOString() : new Date().toISOString(),
        })
        .eq("id", conversationId);
    }

    if (!conversationId) continue;

    // Insert incoming message
    await supabaseAdmin.from("messages").insert({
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
      const { data: dep } = await supabaseAdmin
        .from("agent_deployments")
        .select("*")
        .eq("integration_id", integ.id)
        .eq("is_enabled", true)
        .maybeSingle();
      if (!dep) continue;

      const kwHit = matchHandoffKeyword(ev.text, dep.handoff_keywords ?? []);
      if (kwHit) {
        await tiktokHandoff(integ, dep, ev, conversationId, `keyword:${kwHit}`);
        continue;
      }

      if (!isWithinBusinessHours(dep.business_hours)) {
        await sendTikTokAndLog(integ, ev, conversationId, dep.out_of_hours_message);
        continue;
      }

      const { data: agent } = await supabaseAdmin
        .from("ai_agents")
        .select("id, model, temperature, system_prompt, tools, is_active")
        .eq("id", dep.agent_id)
        .maybeSingle();
      if (!agent || !agent.is_active) continue;

      const toolIds = Array.isArray(agent.tools)
        ? (agent.tools as unknown[]).filter((v): v is string => typeof v === "string")
        : [];

      const { data: recent } = await supabaseAdmin
        .from("messages")
        .select("direction, body")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(7);

      const history = (recent ?? [])
        .reverse()
        .slice(0, -1)
        .filter((m) => m.body)
        .map((m) => ({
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
        supabase: supabaseAdmin as unknown as Parameters<typeof runAgentTurn>[0]["supabase"],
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const creds = (integ.credentials ?? {}) as any;
  const send = await sendTikTokMessage(creds, ev.externalThreadId, text);
  await supabaseAdmin.from("messages").insert({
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { resolveAssignment } = await import("@/lib/assignment-rules.server");

  const { data: convRow } = await supabaseAdmin
    .from("conversations")
    .select("contact_id")
    .eq("id", conversationId)
    .maybeSingle();

  const match = await resolveAssignment(supabaseAdmin as any, {
    workspaceId: integ.workspace_id,
    channel: "tiktok",
    messageText: ev.text,
    contactId: convRow?.contact_id ?? null,
  });

  const tags = ["ai_handoff"];
  if (match?.queue_tag) tags.push(match.queue_tag);

  const patch: Record<string, unknown> = { status: "pending", tags };
  if (match?.assignee_id) patch.assignee_id = match.assignee_id;

  await supabaseAdmin.from("conversations").update(patch as never).eq("id", conversationId);
  await sendTikTokAndLog(integ, ev, conversationId, dep.handoff_message);

  await supabaseAdmin.from("activities").insert({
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
