// Server-only inbound webhook processor for Meta providers.
// Loads supabaseAdmin (service role) to bypass RLS for legit webhook writes.

import { timingSafeEqual } from "node:crypto";
import { verifyMetaSignature, sendProviderMessage, type Provider } from "@/lib/meta.server";
import { isWithinBusinessHours, matchHandoffKeyword, runAgentTurn } from "@/lib/agent-runtime.server";
import { getMetaWebhookVerifyToken, loadMetaAppConfig } from "@/lib/meta-oauth.server";

type Inbound = {
  provider: Provider;
  externalAccountId: string; // phone_number_id / page_id / ig_business_id
  externalThreadId: string; // sender wa id / psid / ig user id
  externalMessageId: string;
  text: string;
  senderName?: string;
  timestampMs?: number;
};

function selectedMetaAccountId(provider: Provider, credentials: any, externalAccountId?: string | null): string | null {
  if (provider === "messenger") return credentials?.page_id ?? externalAccountId ?? null;
  if (provider === "instagram") return credentials?.ig_business_id ?? externalAccountId ?? null;
  if (provider === "whatsapp") return credentials?.phone_number_id ?? externalAccountId ?? null;
  return externalAccountId ?? null;
}

function accountScopedFields(provider: Provider, credentials: any, externalAccountId: string, externalThreadId: string) {
  if (provider === "whatsapp") return { source: "whatsapp_inbox", wa_id: externalThreadId, meta_account_id: externalAccountId };
  const accountId = selectedMetaAccountId(provider, credentials, externalAccountId);
  const key = provider === "messenger" ? "psid" : "ig_user_id";
  return {
    source: `${provider}_inbox`,
    [key]: externalThreadId,
    meta_account_id: accountId,
    page_id: provider === "messenger" ? accountId : credentials?.page_id ?? null,
    ig_business_id: provider === "instagram" ? accountId : null,
  };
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
          if (msg.type !== "text") continue;
          const contact = contacts.find((c: any) => c.wa_id === msg.from);
          out.push({
            provider,
            externalAccountId,
            externalThreadId: msg.from,
            externalMessageId: msg.id,
            text: msg.text?.body ?? "",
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
        const text = ev?.message?.text;
        if (!text || ev?.message?.is_echo) continue;
        out.push({
          provider,
          externalAccountId,
          externalThreadId: ev.sender?.id,
          externalMessageId: ev.message?.mid,
          text,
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

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let payload: any = {};
  let parseError: string | null = null;
  try {
    payload = JSON.parse(raw || "{}");
  } catch (error) {
    parseError = String(error);
    console.error(`[meta webhook:${provider}] invalid JSON payload`, error);
  }
  const events = parseError ? [] : extractInbound(provider, payload);

  // Persistent debug log — one row per POST so we can prove Meta is (or isn't) delivering
  const firstExternalId = events[0]?.externalAccountId
    ?? payload?.entry?.[0]?.id
    ?? payload?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id
    ?? null;
  const debugRow = {
    provider,
    has_signature: !!signatureHeader,
    signature_ok: null as boolean | null,
    integration_found: null as boolean | null,
    external_account_id: firstExternalId,
    event_count: events.length,
    processed_count: 0,
    raw_body: raw.slice(0, 8000),
    note: parseError ? "invalid_json" : (events.length ? null : "no_inbound_text_events"),
    error: parseError,
  };

  let processed = 0;
  for (const ev of events) {
    // find the integration row this belongs to
    const { data: integ } = await supabaseAdmin
      .from("integrations")
      .select("id, workspace_id, credentials, status, external_account_id")
      .eq("provider", provider)
      .eq("external_account_id", ev.externalAccountId)
      .maybeSingle();
    if (!integ) {
      debugRow.integration_found = false;
      console.warn(`[meta webhook:${provider}] no integration for account ${ev.externalAccountId}`);
      continue;
    }
    debugRow.integration_found = true;
    if (integ.status !== "connected") {
      debugRow.note = "integration_not_connected";
      continue;
    }
    const selectedAccountId = selectedMetaAccountId(provider, integ.credentials, integ.external_account_id);
    if (selectedAccountId !== ev.externalAccountId) {
      debugRow.note = "event_not_for_selected_account";
      continue;
    }

    const appSecret = (integ.credentials as any)?.app_secret ?? "";
    const platformSecret = (await loadMetaAppConfig()).app_secret ?? "";
    const sigOk =
      verifyMetaSignature(raw, signatureHeader, appSecret) ||
      (platformSecret !== appSecret && verifyMetaSignature(raw, signatureHeader, platformSecret));
    debugRow.signature_ok = sigOk;
    if (!sigOk) {
      // Bad signature — skip this event but keep returning 200 so Meta doesn't retry storm
      console.warn(`[meta webhook:${provider}] signature failed for integration ${integ.id}`);
      continue;
    }


    // dedupe by external_message_id
    if (ev.externalMessageId) {
      const { data: existing } = await supabaseAdmin
        .from("messages")
        .select("id")
        .eq("external_message_id", ev.externalMessageId)
        .maybeSingle();
      if (existing) continue;
    }

    // upsert contact (phone for WhatsApp, external id for FB/IG stored in custom_fields)
    type ContactRow = { id: string; full_name: string; email: string | null; phone: string | null; tags: string[] | null; lead_score: number | null };
    let contactId: string | null = null;
    let contactCreated = false;
    let contactRow: ContactRow | null = null;

    if (provider === "whatsapp") {
      const { data: existing } = await supabaseAdmin
        .from("contacts")
        .select("id, full_name, email, phone, tags, lead_score")
        .eq("workspace_id", integ.workspace_id)
        .eq("phone", ev.externalThreadId)
        .maybeSingle();
      if (existing) {
        contactId = existing.id;
        contactRow = existing as ContactRow;
      } else {
        const { data: created, error: createContactError } = await supabaseAdmin
          .from("contacts")
          .insert({
            workspace_id: integ.workspace_id,
            full_name: ev.senderName ?? `WhatsApp ${ev.externalThreadId.slice(-4)}`,
            phone: ev.externalThreadId,
            tags: ["whatsapp", "inbox"],
            custom_fields: accountScopedFields(provider, integ.credentials, ev.externalAccountId, ev.externalThreadId) as any,
          })
          .select("id, full_name, email, phone, tags, lead_score")
          .single();
        if (createContactError) console.error(`[meta webhook:${provider}] contact insert failed`, createContactError);
        contactId = created?.id ?? null;
        contactRow = (created as ContactRow) ?? null;
        contactCreated = !!created;
      }
    } else {
      const key = provider === "messenger" ? "psid" : "ig_user_id";
      const { data: matches } = await supabaseAdmin
        .from("contacts")
        .select("id, full_name, email, phone, tags, lead_score, custom_fields")
        .eq("workspace_id", integ.workspace_id);
      const match = (matches ?? []).find((m) => {
        const fields = (m.custom_fields as any) ?? {};
        return fields?.[key] === ev.externalThreadId && fields?.meta_account_id === selectedAccountId;
      });
      if (match) {
        contactId = match.id;
        contactRow = match as ContactRow;
      } else {
        const { data: created, error: createContactError } = await supabaseAdmin
          .from("contacts")
          .insert({
            workspace_id: integ.workspace_id,
            full_name: ev.senderName ?? `${provider} ${ev.externalThreadId.slice(-4)}`,
            tags: [provider, "inbox"],
            custom_fields: accountScopedFields(provider, integ.credentials, ev.externalAccountId, ev.externalThreadId) as any,
          })
          .select("id, full_name, email, phone, tags, lead_score")
          .single();
        if (createContactError) console.error(`[meta webhook:${provider}] contact insert failed`, createContactError);
        contactId = created?.id ?? null;
        contactRow = (created as ContactRow) ?? null;
        contactCreated = !!created;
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


    const messageAt = ev.timestampMs ? new Date(ev.timestampMs).toISOString() : new Date().toISOString();

    // find or create conversation
    const { data: convExisting } = await supabaseAdmin
      .from("conversations")
      .select("id")
      .eq("workspace_id", integ.workspace_id)
      .eq("channel", provider)
      .eq("integration_id", integ.id)
      .eq("external_thread_id", ev.externalThreadId)
      .maybeSingle();

    let conversationId = convExisting?.id ?? null;
    if (!conversationId) {
      const { data: created, error: createConversationError } = await supabaseAdmin
        .from("conversations")
        .insert({
          workspace_id: integ.workspace_id,
          contact_id: contactId,
          channel: provider,
          status: "open",
          integration_id: integ.id,
          external_thread_id: ev.externalThreadId,
          last_message_at: messageAt,
          unread_count: 0,
        })
        .select("id")
        .single();
      if (createConversationError) {
        if (createConversationError.code === "23505") {
          const { data: racedConversation } = await supabaseAdmin
            .from("conversations")
            .select("id")
            .eq("workspace_id", integ.workspace_id)
            .eq("channel", provider)
            .eq("integration_id", integ.id)
            .eq("external_thread_id", ev.externalThreadId)
            .maybeSingle();
          conversationId = racedConversation?.id ?? null;
        }
        if (!conversationId) console.error(`[meta webhook:${provider}] conversation insert failed`, createConversationError);
      }
      conversationId = created?.id ?? conversationId;
    } else {
      await supabaseAdmin.rpc; // noop for type
      await supabaseAdmin
        .from("conversations")
        .update({
          last_message_at: messageAt,
        })
        .eq("id", conversationId);
    }

    if (!conversationId) {
      console.warn(`[meta webhook:${provider}] skipped message because no conversation could be created`);
      continue;
    }

    const { error: messageInsertError } = await supabaseAdmin.from("messages").insert({
      workspace_id: integ.workspace_id,
      conversation_id: conversationId,
      direction: "inbound",
      body: ev.text,
      external_message_id: ev.externalMessageId,
      delivery_status: "delivered",
      created_at: messageAt,
    });
    if (messageInsertError) {
      debugRow.error = (debugRow.error ? debugRow.error + "; " : "") + `msg_insert:${messageInsertError.message}`;
      console.error(`[meta webhook:${provider}] message insert failed`, messageInsertError);
      continue;
    }
    processed++;


    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId: integ.workspace_id,
        triggerType: "message_received",
        source: `meta.${provider}`,
        context: {
          conversation_id: conversationId,
          integration_id: integ.id,
          contact_id: contactId ?? undefined,
          contact_name: contactRow?.full_name ?? undefined,
          contact_email: contactRow?.email ?? "",
          contact_phone: contactRow?.phone ?? "",
          contact_tags: contactRow?.tags ?? [],
          contact_score: contactRow?.lead_score ?? 0,
          channel: provider,
          message: ev.text ?? "",
          message_text: ev.text ?? "",
          external_thread_id: ev.externalThreadId,
          external_message_id: ev.externalMessageId,
        },
      });
    } catch (e) { console.error("[dispatch message_received]", e); }


    // ---- Auto-reply pipeline (channel deployment + handoff) ----
    try {
      const { data: dep } = await supabaseAdmin
        .from("agent_deployments")
        .select("*")
        .eq("integration_id", integ.id)
        .eq("is_enabled", true)
        .maybeSingle();
      if (!dep) continue;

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
      const { data: agent } = await supabaseAdmin
        .from("ai_agents")
        .select("id, model, temperature, system_prompt, tools, is_active")
        .eq("id", dep.agent_id)
        .maybeSingle();
      if (!agent || !agent.is_active) continue;

      const toolIds = Array.isArray(agent.tools)
        ? (agent.tools as unknown[]).filter((v): v is string => typeof v === "string")
        : [];

      // Recent history for context (last 6 turns)
      const { data: recent } = await supabaseAdmin
        .from("messages")
        .select("direction, body")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(7);
      const history = (recent ?? [])
        .reverse()
        .slice(0, -1) // drop the message we just inserted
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
        await handoff(integ, dep, ev, conversationId, `agent:${result.escalate_reason ?? "requested"}`);
        continue;
      }

      const reply = result.content?.trim();
      if (reply) {
        await sendAndLog(integ, ev, conversationId, reply);
      }
    } catch (err) {
      console.error("[auto-reply] failed", err);
    }
  }

  debugRow.processed_count = processed;
  try {
    await supabaseAdmin.from("meta_webhook_debug_log").insert(debugRow as never);
  } catch (e) {
    console.error("[meta webhook] debug log insert failed", e);
  }

  return new Response("ok", { status: 200 });
}


async function sendAndLog(
  integ: { id: string; workspace_id: string; credentials: unknown },
  ev: Inbound,
  conversationId: string,
  text: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const creds = (integ.credentials ?? {}) as Parameters<typeof sendProviderMessage>[1];
  const send = await sendProviderMessage(ev.provider, creds, ev.externalThreadId, text);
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

async function handoff(
  integ: { id: string; workspace_id: string; credentials: unknown },
  dep: { handoff_message: string },
  ev: Inbound,
  conversationId: string,
  reason: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { resolveAssignment } = await import("@/lib/assignment-rules.server");

  // Look up contact for this conversation so tag/business-unit rules can match
  const { data: convRow } = await supabaseAdmin
    .from("conversations")
    .select("contact_id")
    .eq("id", conversationId)
    .maybeSingle();

  const match = await resolveAssignment(supabaseAdmin as any, {
    workspaceId: integ.workspace_id,
    channel: ev.provider,
    messageText: ev.text,
    contactId: convRow?.contact_id ?? null,
  });

  const tags = ["ai_handoff"];
  if (match?.queue_tag) tags.push(match.queue_tag);

  const patch: Record<string, unknown> = { status: "pending", tags };
  if (match?.assignee_id) patch.assignee_id = match.assignee_id;

  await supabaseAdmin.from("conversations").update(patch as never).eq("id", conversationId);

  await sendAndLog(integ, ev, conversationId, dep.handoff_message);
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
