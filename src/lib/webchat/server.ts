import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  isWithinBusinessHours,
  matchHandoffKeyword,
  runAgentTurn,
} from "@/lib/agent-runtime.server";
import {
  isAllowedWebChatOrigin,
  readWebChatConfig,
  type WebChatConfig,
  WEBCHAT_PROVIDER,
} from "@/lib/webchat/config";

const visitorIdSchema = z.string().uuid();
const startSchema = z.object({
  action: z.literal("start"),
  visitorId: visitorIdSchema,
  pageUrl: z.string().url().max(2048).optional(),
});
const messageSchema = z.object({
  action: z.literal("message"),
  visitorId: visitorIdSchema,
  token: z.string().min(32).max(200),
  message: z.string().trim().min(1).max(2000),
  pageUrl: z.string().url().max(2048).optional(),
});
const postSchema = z.discriminatedUnion("action", [startSchema, messageSchema]);

type Integration = {
  id: string;
  workspace_id: string;
  status: string;
  credentials: unknown;
  metadata: unknown;
};

type WebChatMessage = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  created_at: string;
  is_ai: boolean;
};

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

function corsHeaders(origin: string | null) {
  return {
    "access-control-allow-origin": origin ?? "null",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

async function loadIntegration(siteKey: string): Promise<Integration | null> {
  const { data } = await supabaseAdmin
    .from("integrations")
    .select("id, workspace_id, status, credentials, metadata")
    .eq("provider", WEBCHAT_PROVIDER)
    .eq("external_account_id", siteKey)
    .eq("status", "connected")
    .maybeSingle();
  return (data as Integration | null) ?? null;
}

function signingSecret(integration: Integration): string {
  const value = integration.credentials as { signing_secret?: unknown } | null;
  return typeof value?.signing_secret === "string" ? value.signing_secret : "";
}

function sessionToken(integration: Integration, visitorId: string): string {
  return createHmac("sha256", signingSecret(integration)).update(visitorId).digest("base64url");
}

function validSessionToken(integration: Integration, visitorId: string, token: string): boolean {
  if (!signingSecret(integration)) return false;
  const expected = sessionToken(integration, visitorId);
  const receivedBuffer = Buffer.from(token);
  const expectedBuffer = Buffer.from(expected);
  return (
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

function publicConfig(config: WebChatConfig) {
  return {
    displayName: config.display_name,
    welcomeMessage: config.welcome_message,
    primaryColor: config.primary_color,
    position: config.position,
  };
}

function messageDto(row: {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  created_at: string;
  is_ai: boolean;
}): WebChatMessage {
  return {
    id: row.id,
    direction: row.direction,
    body: String(row.body ?? ""),
    created_at: row.created_at,
    is_ai: !!row.is_ai,
  };
}

async function findConversation(integration: Integration, visitorId: string) {
  const { data } = await supabaseAdmin
    .from("conversations")
    .select("id, contact_id, unread_count, status")
    .eq("workspace_id", integration.workspace_id)
    .eq("integration_id", integration.id)
    .eq("channel", "webchat")
    .eq("external_thread_id", visitorId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

async function ensureConversation(integration: Integration, visitorId: string, pageUrl?: string) {
  const existingConversation = await findConversation(integration, visitorId);
  if (existingConversation) return existingConversation;

  const { data: contacts } = await supabaseAdmin
    .from("contacts")
    .select("id")
    .eq("workspace_id", integration.workspace_id)
    .contains("custom_fields", { webchat_visitor_id: visitorId })
    .limit(1);

  let contactId = contacts?.[0]?.id ?? null;
  if (!contactId) {
    const { data: contact, error: contactError } = await supabaseAdmin
      .from("contacts")
      .insert({
        workspace_id: integration.workspace_id,
        full_name: `Website visitor ${visitorId.slice(0, 6).toUpperCase()}`,
        tags: ["webchat", "inbox"],
        custom_fields: {
          source: "webchat",
          webchat_visitor_id: visitorId,
          first_page_url: pageUrl ?? null,
        },
      })
      .select("id")
      .single();
    if (contactError) throw new Error(contactError.message);
    contactId = contact.id;
  }

  const { data: conversation, error } = await supabaseAdmin
    .from("conversations")
    .insert({
      workspace_id: integration.workspace_id,
      integration_id: integration.id,
      contact_id: contactId,
      channel: "webchat",
      external_thread_id: visitorId,
      subject: "Website chat",
      tags: ["webchat"],
      status: "open",
      unread_count: 0,
    })
    .select("id, contact_id, unread_count, status")
    .single();
  if (error) throw new Error(error.message);
  return conversation;
}

async function conversationMessages(conversationId: string): Promise<WebChatMessage[]> {
  const { data, error } = await supabaseAdmin
    .from("messages")
    .select("id, direction, body, created_at, is_ai")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map(messageDto);
}

async function insertOutbound(
  integration: Integration,
  conversationId: string,
  body: string,
  isAi: boolean,
) {
  const { data, error } = await supabaseAdmin
    .from("messages")
    .insert({
      workspace_id: integration.workspace_id,
      conversation_id: conversationId,
      direction: "outbound",
      body,
      delivery_status: "sent",
      is_ai: isAi,
    })
    .select("id, direction, body, created_at, is_ai")
    .single();
  if (error) throw new Error(error.message);
  await supabaseAdmin
    .from("conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conversationId);
  return messageDto(data);
}

async function handoff(
  integration: Integration,
  conversationId: string,
  messageText: string,
  handoffMessage: string,
  reason: string,
) {
  const { resolveAssignment } = await import("@/lib/assignment-rules.server");
  const { data: conversation } = await supabaseAdmin
    .from("conversations")
    .select("contact_id")
    .eq("id", conversationId)
    .maybeSingle();
  const assignment = await resolveAssignment(supabaseAdmin, {
    workspaceId: integration.workspace_id,
    channel: "webchat",
    messageText,
    contactId: conversation?.contact_id ?? null,
  });
  const tags = ["webchat", "ai_handoff"];
  if (assignment?.queue_tag) tags.push(assignment.queue_tag);
  await supabaseAdmin
    .from("conversations")
    .update({
      status: "pending",
      tags,
      assignee_id: assignment?.assignee_id ?? null,
    })
    .eq("id", conversationId);
  await supabaseAdmin.from("activities").insert({
    workspace_id: integration.workspace_id,
    action: "ai_handoff",
    entity_type: "conversation",
    entity_id: conversationId,
    metadata: { reason, channel: "webchat", rule_id: assignment?.rule_id ?? null },
  });
  return insertOutbound(integration, conversationId, handoffMessage, true);
}

async function autoReply(
  integration: Integration,
  config: WebChatConfig,
  conversationId: string,
  userText: string,
): Promise<WebChatMessage | null> {
  const { data: deployment } = await supabaseAdmin
    .from("agent_deployments")
    .select("*")
    .eq("integration_id", integration.id)
    .eq("is_enabled", true)
    .maybeSingle();

  if (!deployment) {
    const { count } = await supabaseAdmin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", conversationId)
      .eq("direction", "inbound");
    return count === 1
      ? insertOutbound(integration, conversationId, config.offline_message, true)
      : null;
  }

  const keyword = matchHandoffKeyword(userText, deployment.handoff_keywords ?? []);
  if (keyword) {
    return handoff(
      integration,
      conversationId,
      userText,
      deployment.handoff_message,
      `keyword:${keyword}`,
    );
  }
  if (!isWithinBusinessHours(deployment.business_hours)) {
    return insertOutbound(integration, conversationId, deployment.out_of_hours_message, true);
  }

  const { data: agent } = await supabaseAdmin
    .from("ai_agents")
    .select("id, model, temperature, system_prompt, tools, is_active")
    .eq("id", deployment.agent_id)
    .maybeSingle();
  if (!agent?.is_active) return null;

  const { data: recent } = await supabaseAdmin
    .from("messages")
    .select("direction, body")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(9);
  const history = (recent ?? [])
    .reverse()
    .slice(0, -1)
    .filter((message) => message.body)
    .map((message) => ({
      role: message.direction === "inbound" ? ("user" as const) : ("assistant" as const),
      content: String(message.body),
    }));

  const publicTools = new Set([
    "get_current_time",
    "search_knowledge",
    "escalate_to_human",
    "web_search",
  ]);
  const toolIds = Array.isArray(agent.tools)
    ? agent.tools.filter(
        (tool): tool is string => typeof tool === "string" && publicTools.has(tool),
      )
    : [];
  const result = await runAgentTurn({
    model: agent.model,
    temperature: Number(agent.temperature),
    systemPrompt: agent.system_prompt,
    userText,
    history,
    toolIds,
    workspaceId: integration.workspace_id,
    agentId: agent.id,
    supabase: supabaseAdmin as unknown as Parameters<typeof runAgentTurn>[0]["supabase"],
  });
  if (result.escalate) {
    return handoff(
      integration,
      conversationId,
      userText,
      deployment.handoff_message,
      `agent:${result.escalate_reason ?? "requested"}`,
    );
  }
  const reply = result.content.trim();
  return reply ? insertOutbound(integration, conversationId, reply, true) : null;
}

async function authorize(siteKey: string, request: Request) {
  const integration = await loadIntegration(siteKey);
  if (!integration) return { error: json({ error: "Web Chat is not available" }, 404) } as const;
  const config = readWebChatConfig(integration.metadata);
  const origin = request.headers.get("origin");
  if (!isAllowedWebChatOrigin(origin, config)) {
    return { error: json({ error: "This website is not allowed" }, 403) } as const;
  }
  return { integration, config, origin } as const;
}

export async function handleWebChatOptions(siteKey: string, request: Request) {
  const auth = await authorize(siteKey, request);
  if ("error" in auth) return auth.error;
  return new Response(null, { status: 204, headers: corsHeaders(auth.origin) });
}

export async function handleWebChatGet(siteKey: string, request: Request) {
  const auth = await authorize(siteKey, request);
  if ("error" in auth) return auth.error;
  const url = new URL(request.url);
  const visitorId = url.searchParams.get("visitorId");
  const token = url.searchParams.get("token");
  if (!visitorId && !token) {
    return json({ config: publicConfig(auth.config) }, 200, corsHeaders(auth.origin));
  }
  if (!visitorId || !token || !visitorIdSchema.safeParse(visitorId).success) {
    return json({ error: "Invalid session" }, 401, corsHeaders(auth.origin));
  }
  if (!validSessionToken(auth.integration, visitorId, token)) {
    return json({ error: "Invalid session" }, 401, corsHeaders(auth.origin));
  }
  const conversation = await findConversation(auth.integration, visitorId);
  const messages = conversation ? await conversationMessages(conversation.id) : [];
  return json({ messages }, 200, corsHeaders(auth.origin));
}

export async function handleWebChatPost(siteKey: string, request: Request) {
  const auth = await authorize(siteKey, request);
  if ("error" in auth) return auth.error;
  let input: z.infer<typeof postSchema>;
  try {
    input = postSchema.parse(await request.json());
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Invalid request" },
      400,
      corsHeaders(auth.origin),
    );
  }

  if (input.action === "start") {
    // Opening the bubble must not create empty Inbox threads. A contact and
    // conversation are created only after the visitor sends their first message.
    const conversation = await findConversation(auth.integration, input.visitorId);
    const messages = conversation ? await conversationMessages(conversation.id) : [];
    return json(
      {
        token: sessionToken(auth.integration, input.visitorId),
        config: publicConfig(auth.config),
        messages,
      },
      200,
      corsHeaders(auth.origin),
    );
  }

  if (!validSessionToken(auth.integration, input.visitorId, input.token)) {
    return json({ error: "Invalid session" }, 401, corsHeaders(auth.origin));
  }
  const conversation = await ensureConversation(auth.integration, input.visitorId, input.pageUrl);
  const { data: latestInbound } = await supabaseAdmin
    .from("messages")
    .select("created_at")
    .eq("conversation_id", conversation.id)
    .eq("direction", "inbound")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestInbound && Date.now() - Date.parse(latestInbound.created_at) < 900) {
    return json({ error: "Please wait a moment" }, 429, corsHeaders(auth.origin));
  }

  const now = new Date().toISOString();
  const { data: inbound, error: inboundError } = await supabaseAdmin
    .from("messages")
    .insert({
      workspace_id: auth.integration.workspace_id,
      conversation_id: conversation.id,
      direction: "inbound",
      body: input.message,
      delivery_status: "delivered",
      is_ai: false,
    })
    .select("id, direction, body, created_at, is_ai")
    .single();
  if (inboundError) {
    return json({ error: "Message could not be sent" }, 500, corsHeaders(auth.origin));
  }
  await supabaseAdmin
    .from("conversations")
    .update({
      status: "open",
      unread_count: (conversation.unread_count ?? 0) + 1,
      last_message_at: now,
    })
    .eq("id", conversation.id);

  try {
    const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
    await dispatchTrigger({
      workspaceId: auth.integration.workspace_id,
      triggerType: "message_received",
      source: "webchat.widget",
      context: {
        conversation_id: conversation.id,
        integration_id: auth.integration.id,
        channel: "webchat",
        message_text: input.message,
        external_thread_id: input.visitorId,
        page_url: input.pageUrl ?? null,
      },
    });
  } catch (error) {
    console.error("[webchat automation] failed", error);
  }

  let reply: WebChatMessage | null = null;
  try {
    reply = await autoReply(auth.integration, auth.config, conversation.id, input.message);
  } catch (error) {
    console.error("[webchat auto-reply] failed", error);
  }
  return json({ message: messageDto(inbound), reply }, 200, corsHeaders(auth.origin));
}
