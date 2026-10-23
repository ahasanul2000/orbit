import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { orbitAdmin } from "@/integrations/orbit/client.server";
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
import {
  composeWebChatSystemPrompt,
  isWebChatChatAgentKey,
  resolveWebChatChatAgentSelection,
  WEBCHAT_CHAT_AGENT_KEYS,
  type WebChatChatAgentKey,
  type WebChatChatAgentOption,
} from "@/lib/webchat/agent-selection";
import { AiModelUnavailableError, MODEL_NOT_AVAILABLE_MESSAGE } from "@/lib/ai-provider.server";
import { humanPause, prepareHumanTouch } from "@/features/human-touch/human-touch.server"; // [HUMAN-TOUCH · Ahasanul]

const visitorIdSchema = z.string().uuid();
const attachmentSchema = z.object({
  type: z.literal("image"),
  url: z.string().url().max(2048),
  name: z.string().max(255).optional(),
  mime: z.string().max(100).optional(),
});
const startSchema = z.object({
  action: z.literal("start"),
  visitorId: visitorIdSchema,
  pageUrl: z.string().url().max(2048).optional(),
});
const uploadSchema = z.object({
  action: z.literal("upload"),
  visitorId: visitorIdSchema,
  token: z.string().min(32).max(200),
  fileName: z.string().max(255).optional(),
  fileData: z.string(), // base64 data URL
});
const messageSchema = z.object({
  action: z.literal("message"),
  visitorId: visitorIdSchema,
  token: z.string().min(32).max(200),
  message: z.string().trim().max(2000).optional().default(""),
  attachments: z.array(attachmentSchema).max(5).optional(),
  clientMessageId: z.string().uuid().optional(),
  selectedChatAgentKey: z.enum(WEBCHAT_CHAT_AGENT_KEYS).nullable().optional(),
  pageUrl: z.string().url().max(2048).optional(),
});
const endSchema = z.object({
  action: z.literal("end"),
  visitorId: visitorIdSchema,
  token: z.string().min(32).max(200),
});
const postSchema = z.discriminatedUnion("action", [startSchema, uploadSchema, messageSchema, endSchema]);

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
  clientMessageId: string | null;
  attachments?: { type: "image"; url: string; name?: string; mime?: string }[];
};

type WebChatDeployment = {
  agent_id: string;
  business_hours: unknown;
  handoff_keywords: string[];
  handoff_message: string;
  out_of_hours_message: string;
};

type WebChatChatAgentProfile = {
  agent_key: WebChatChatAgentKey;
  instructions: string;
};

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function corsHeaders(origin: string | null) {
  return {
    "access-control-allow-origin": origin && origin !== "null" ? origin : "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization, X-Requested-With, Accept, Origin",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

async function loadIntegration(siteKey: string): Promise<Integration | null> {
  const { data } = await orbitAdmin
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

function publicConfig(config: WebChatConfig, logoUrl?: string | null) {
  return {
    displayName: config.display_name,
    welcomeMessage: config.welcome_message,
    primaryColor: config.primary_color,
    position: config.position,
    logoUrl: logoUrl ?? null,
  };
}

const CHAT_AGENT_DEFINITIONS: Record<WebChatChatAgentKey, Omit<WebChatChatAgentOption, "key">> = {
  support: {
    name: "Support Agent",
    description: "Product help, setup guidance, and troubleshooting.",
  },
  customer: {
    name: "Customer Agent",
    description: "General questions, service guidance, and customer care.",
  },
  billing: {
    name: "Billing Agent",
    description: "Plans, invoices, payments, refunds, and billing policies.",
  },
};

async function loadWebChatAgents(integration: Integration): Promise<{
  chatAgents: WebChatChatAgentOption[];
  profiles: Map<WebChatChatAgentKey, WebChatChatAgentProfile>;
  deployment: WebChatDeployment | null;
  parentAgent: { id: string; name: string } | null;
}> {
  const { data: deployment, error: deploymentError } = await orbitAdmin
    .from("agent_deployments")
    .select("agent_id, business_hours, handoff_keywords, handoff_message, out_of_hours_message")
    .eq("integration_id", integration.id)
    .eq("workspace_id", integration.workspace_id)
    .eq("is_enabled", true)
    .maybeSingle();
  if (deploymentError) throw new Error(deploymentError.message);
  if (!deployment) {
    return { chatAgents: [], profiles: new Map(), deployment: null, parentAgent: null };
  }

  const [{ data: parentAgent }, { data: rows, error: profilesError }] = await Promise.all([
    orbitAdmin
      .from("ai_agents")
      .select("id, name")
      .eq("id", deployment.agent_id)
      .eq("workspace_id", integration.workspace_id)
      .eq("is_active", true)
      .maybeSingle(),
    orbitAdmin
      .from("webchat_chat_agents")
      .select("agent_key, instructions")
      .eq("integration_id", integration.id)
      .eq("workspace_id", integration.workspace_id)
      .eq("agent_id", deployment.agent_id)
      .eq("is_enabled", true),
  ]);
  if (profilesError) throw new Error(profilesError.message);
  if (!parentAgent) {
    return { chatAgents: [], profiles: new Map(), deployment: null, parentAgent: null };
  }

  const profiles = new Map<WebChatChatAgentKey, WebChatChatAgentProfile>();
  for (const row of rows ?? []) {
    if (!isWebChatChatAgentKey(row.agent_key)) continue;
    profiles.set(row.agent_key, {
      agent_key: row.agent_key,
      instructions: row.instructions,
    });
  }

  return {
    chatAgents: WEBCHAT_CHAT_AGENT_KEYS.filter((key) => profiles.has(key)).map((key) => ({
      key,
      ...CHAT_AGENT_DEFINITIONS[key],
    })),
    profiles,
    deployment,
    parentAgent,
  };
}

function messageDto(row: {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  created_at: string;
  is_ai: boolean;
  external_message_id?: string | null;
  attachments?: unknown;
}): WebChatMessage {
  let atts: WebChatMessage["attachments"] = undefined;
  if (Array.isArray(row.attachments)) {
    atts = row.attachments
      .filter((a: any) => a && typeof a.url === "string")
      .map((a: any) => ({
        type: a.type || "image",
        url: a.url,
        name: a.name,
        mime: a.mime,
      }));
  }
  return {
    id: row.id,
    direction: row.direction,
    body: String(row.body ?? ""),
    created_at: row.created_at,
    is_ai: !!row.is_ai,
    clientMessageId: row.external_message_id?.startsWith("webchat:")
      ? row.external_message_id.slice("webchat:".length)
      : null,
    attachments: atts && atts.length > 0 ? atts : undefined,
  };
}

async function findConversation(integration: Integration, visitorId: string) {
  const { data } = await orbitAdmin
    .from("conversations")
    .select(
      "id, contact_id, unread_count, status, ai_reply_enabled, closed_at, selected_agent_id, selected_agent_name, selected_chat_agent_key, selected_chat_agent_name",
    )
    .eq("workspace_id", integration.workspace_id)
    .eq("integration_id", integration.id)
    .eq("channel", "webchat")
    .eq("external_thread_id", visitorId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

async function ensureConversation(
  integration: Integration,
  visitorId: string,
  parentAgent: { id: string; name: string } | null,
  selectedChatAgent: WebChatChatAgentOption | null,
  pageUrl?: string,
) {
  const existingConversation = await findConversation(integration, visitorId);
  if (existingConversation) return existingConversation;

  const { data: contacts } = await orbitAdmin
    .from("contacts")
    .select("id")
    .eq("workspace_id", integration.workspace_id)
    .contains("custom_fields", { webchat_visitor_id: visitorId })
    .limit(1);

  let contactId = contacts?.[0]?.id ?? null;
  if (!contactId) {
    const { data: contact, error: contactError } = await orbitAdmin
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

  const { data: conversation, error } = await orbitAdmin
    .from("conversations")
    .insert({
      workspace_id: integration.workspace_id,
      integration_id: integration.id,
      contact_id: contactId,
      channel: "webchat",
      external_thread_id: visitorId,
      subject: "Website chat",
      tags: selectedChatAgent ? ["webchat", `chat_agent:${selectedChatAgent.key}`] : ["webchat"],
      status: "open",
      ai_reply_enabled: true,
      closed_at: null,
      unread_count: 0,
      selected_agent_id: parentAgent?.id ?? null,
      selected_agent_name: parentAgent?.name ?? null,
      selected_chat_agent_key: selectedChatAgent?.key ?? null,
      selected_chat_agent_name: selectedChatAgent?.name ?? null,
    })
    .select(
      "id, contact_id, unread_count, status, ai_reply_enabled, closed_at, selected_agent_id, selected_agent_name, selected_chat_agent_key, selected_chat_agent_name",
    )
    .single();
  if (error) throw new Error(error.message);
  return conversation;
}

async function conversationMessages(conversationId: string): Promise<WebChatMessage[]> {
  const { data, error } = await orbitAdmin
    .from("messages")
    .select("id, direction, body, created_at, is_ai, external_message_id, attachments")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map(messageDto);
}

function webChatExternalMessageId(clientMessageId: string) {
  return `webchat:${clientMessageId}`;
}

async function findInboundByClientMessageId(
  conversationId: string,
  clientMessageId: string,
): Promise<WebChatMessage | null> {
  const { data, error } = await orbitAdmin
    .from("messages")
    .select("id, direction, body, created_at, is_ai, external_message_id, attachments")
    .eq("conversation_id", conversationId)
    .eq("direction", "inbound")
    .eq("external_message_id", webChatExternalMessageId(clientMessageId))
    .maybeSingle();
  throwIfError(error);
  return data ? messageDto(data) : null;
}

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

async function insertOutbound(
  integration: Integration,
  conversationId: string,
  body: string,
  isAi: boolean,
) {
  if (isAi) {
    const { data: replyId, error: replyError } = await orbitAdmin.rpc(
      "insert_webchat_ai_reply_if_enabled",
      {
        _workspace_id: integration.workspace_id,
        _conversation_id: conversationId,
        _body: body,
      },
    );
    if (replyError) throw new Error(replyError.message);
    if (!replyId) return null;
    const { data, error } = await orbitAdmin
      .from("messages")
      .select("id, direction, body, created_at, is_ai")
      .eq("id", replyId)
      .single();
    if (error) throw new Error(error.message);
    return messageDto(data);
  }

  const { data, error } = await orbitAdmin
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
  await orbitAdmin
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
  const { data: conversation } = await orbitAdmin
    .from("conversations")
    .select("contact_id")
    .eq("id", conversationId)
    .maybeSingle();
  const assignment = await resolveAssignment(orbitAdmin, {
    workspaceId: integration.workspace_id,
    channel: "webchat",
    messageText,
    contactId: conversation?.contact_id ?? null,
  });
  const tags = ["webchat", "ai_handoff"];
  if (assignment?.queue_tag) tags.push(assignment.queue_tag);
  await orbitAdmin
    .from("conversations")
    .update({
      status: "pending",
      tags,
      assignee_id: assignment?.assignee_id ?? null,
    })
    .eq("id", conversationId);
  await orbitAdmin.from("activities").insert({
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
  attachments: { type: "image"; url: string; name?: string; mime?: string }[] | undefined,
  deployment: WebChatDeployment | null,
  chatAgentKey: WebChatChatAgentKey | null,
  chatAgentProfile: WebChatChatAgentProfile | null,
): Promise<WebChatMessage | null> {
  if (!deployment) {
    if (chatAgentKey) {
      return handoff(
        integration,
        conversationId,
        userText,
        config.offline_message,
        "selected_agent_unavailable",
      );
    }
    const { count } = await orbitAdmin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", conversationId)
      .eq("direction", "inbound");
    return count === 1
      ? insertOutbound(integration, conversationId, config.offline_message, true)
      : null;
  }

  if (chatAgentKey && !chatAgentProfile) {
    return handoff(
      integration,
      conversationId,
      userText,
      config.offline_message,
      "selected_agent_unavailable",
    );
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

  const { data: agent } = await orbitAdmin
    .from("ai_agents")
    .select("id, model, temperature, system_prompt, tools, is_active")
    .eq("id", deployment.agent_id)
    .eq("workspace_id", integration.workspace_id)
    .maybeSingle();
  if (!agent?.is_active) {
    return handoff(
      integration,
      conversationId,
      userText,
      config.offline_message,
      "selected_agent_inactive",
    );
  }

  const { data: recent } = await orbitAdmin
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

  // [HUMAN-TOUCH · Ahasanul] The widget shows typing during the request; this
  // only keeps the reply from arriving in a split second.
  const touch = await prepareHumanTouch(agent.id, { provider: "webchat" });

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

  const aiMedia = (attachments ?? []).filter((a) => a.type === "image");
  let turnModel = agent.model;
  let canReadMedia = false;
  if (aiMedia.length > 0) {
    try {
      const { modelForMediaTurn } = await import("@/lib/media.server");
      const turn = await modelForMediaTurn(agent.model, aiMedia as any);
      turnModel = turn.model;
      canReadMedia = turn.canReadMedia;
    } catch (e) {
      console.warn("[webchat autoReply media]", e);
    }
  }

  const result = await runAgentTurn({
    model: turnModel,
    canReadMedia,
    temperature: Number(agent.temperature),
    systemPrompt:
      chatAgentKey && chatAgentProfile
        ? composeWebChatSystemPrompt(
            agent.system_prompt,
            chatAgentKey,
            chatAgentProfile.instructions,
          )
        : agent.system_prompt,
    userText,
    attachments: aiMedia.length > 0 ? (aiMedia as any) : undefined,
    history,
    toolIds,
    workspaceId: integration.workspace_id,
    agentId: agent.id,
    // [ACCOUNTING · Ahasanul] Billed to this Page or channel's owner.
    usage: { workspaceId: integration.workspace_id, integrationId: integration.id, feature: "agent_reply" },
    orbit: orbitAdmin as unknown as Parameters<typeof runAgentTurn>[0]["orbit"],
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
  if (reply) await humanPause(touch, reply); // [HUMAN-TOUCH · Ahasanul]
  return reply ? insertOutbound(integration, conversationId, reply, true) : null;
}

async function authorize(siteKey: string, request: Request) {
  let origin = request.headers.get("origin");
  if (!origin) {
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        origin = new URL(referer).origin;
      } catch {
        // Ignore malformed referer header
      }
    }
  }

  // 1. Check global platform master switch
  try {
    const { data: globalSetting } = await orbitAdmin
      .from("platform_settings")
      .select("value")
      .eq("key", "webchat_enabled")
      .maybeSingle();

    if (globalSetting?.value && (globalSetting.value as any)?.value === "false") {
      return {
        error: json(
          { error: "Web chat is temporarily disabled for maintenance." },
          503,
          corsHeaders(origin),
        ),
      } as const;
    }
  } catch {
    // Fail open if platform_settings check errors, so client widgets don't break
  }

  const integration = await loadIntegration(siteKey);
  if (!integration) return { error: json({ error: "Web Chat is not available" }, 404, corsHeaders(origin)) } as const;

  // 2. Check if workspace is suspended/inactive
  try {
    const { data: ws } = await (orbitAdmin.from("workspaces") as any)
      .select("status")
      .eq("id", integration.workspace_id)
      .maybeSingle();

    const wsStatus = (ws as any)?.status;
    if (wsStatus === "inactive" || wsStatus === "canceled" || wsStatus === "suspended") {
      return {
        error: json(
          { error: "This workspace is currently inactive." },
          403,
          corsHeaders(origin),
        ),
      } as const;
    }
  } catch {
    // Fail open
  }

  const config = readWebChatConfig(integration.metadata);
  const isInitialConfigLoad = request.method === "GET" && !request.url.includes("visitorId");
  if (!isInitialConfigLoad && origin && !isAllowedWebChatOrigin(origin, config)) {
    return { error: json({ error: "This website is not allowed" }, 403, corsHeaders(origin)) } as const;
  }
  return { integration, config, origin } as const;
}

export async function handleWebChatOptions(_siteKey: string, request: Request) {
  let origin = request.headers.get("origin");
  if (!origin) {
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        origin = new URL(referer).origin;
      } catch {
        // Ignore
      }
    }
  }
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export async function handleWebChatGet(siteKey: string, request: Request) {
  const auth = await authorize(siteKey, request);
  if ("error" in auth) return auth.error;
  const url = new URL(request.url);
  const visitorId = url.searchParams.get("visitorId");
  const token = url.searchParams.get("token");
  if (!visitorId && !token) {
    const agentState = await loadWebChatAgents(auth.integration);
    const { data: ws } = await orbitAdmin
      .from("workspaces")
      .select("logo_url")
      .eq("id", auth.integration.workspace_id)
      .maybeSingle();
    return json(
      { config: publicConfig(auth.config, ws?.logo_url), chatAgents: agentState.chatAgents },
      200,
      corsHeaders(auth.origin),
    );
  }
  if (!visitorId || !token || !visitorIdSchema.safeParse(visitorId).success) {
    return json({ error: "Invalid session" }, 401, corsHeaders(auth.origin));
  }
  if (!validSessionToken(auth.integration, visitorId, token)) {
    return json({ error: "Invalid session" }, 401, corsHeaders(auth.origin));
  }
  const conversation = await findConversation(auth.integration, visitorId);
  const messages = conversation ? await conversationMessages(conversation.id) : [];
  const agentState = await loadWebChatAgents(auth.integration);
  return json(
    {
      messages,
      conversationExists: !!conversation,
      conversationClosed:
        !!conversation &&
        (conversation.status === "resolved" ||
          !!conversation.closed_at),
      chatAgents: agentState.chatAgents,
      selectedChatAgentKey: conversation?.selected_chat_agent_key ?? null,
      selectedChatAgentName: conversation?.selected_chat_agent_name ?? null,
    },
    200,
    corsHeaders(auth.origin),
  );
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
    const agentState = await loadWebChatAgents(auth.integration);
    const { data: ws } = await orbitAdmin
      .from("workspaces")
      .select("logo_url")
      .eq("id", auth.integration.workspace_id)
      .maybeSingle();
    return json(
      {
        token: sessionToken(auth.integration, input.visitorId),
        config: publicConfig(auth.config, ws?.logo_url),
        messages,
        conversationExists: !!conversation,
        conversationClosed:
          !!conversation &&
          (conversation.status === "resolved" ||
            !!conversation.closed_at),
        chatAgents: agentState.chatAgents,
        selectedChatAgentKey: conversation?.selected_chat_agent_key ?? null,
        selectedChatAgentName: conversation?.selected_chat_agent_name ?? null,
      },
      200,
      corsHeaders(auth.origin),
    );
  }

  if (!validSessionToken(auth.integration, input.visitorId, input.token)) {
    return json({ error: "Invalid session" }, 401, corsHeaders(auth.origin));
  }

  if (input.action === "upload") {
    const match = /^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i.exec(input.fileData);
    if (!match) {
      return json(
        { error: "Invalid image format. Supported formats: JPG, PNG, WebP, GIF." },
        400,
        corsHeaders(auth.origin),
      );
    }
    const rawMime = match[1].toLowerCase();
    const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    const EXTENSIONS: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "image/gif": "gif",
    };
    const ext = EXTENSIONS[mime];
    if (!ext) {
      return json(
        { error: "Only PNG, JPG, WebP, or GIF images are allowed." },
        400,
        corsHeaders(auth.origin),
      );
    }
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.byteLength > 8 * 1024 * 1024) {
      return json(
        { error: "Image must be 8MB or smaller." },
        400,
        corsHeaders(auth.origin),
      );
    }
    const { randomUUID } = await import("node:crypto");
    const { mkdir, writeFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const file = `wc-${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
    const uploadRoot = path.resolve(
      process.cwd(),
      "public",
      "uploads",
      "message-media",
      auth.integration.workspace_id,
    );
    await mkdir(uploadRoot, { recursive: true });
    await writeFile(path.join(uploadRoot, file), bytes);

    const baseUrl = new URL(request.url).origin;
    const publicUrl = `${baseUrl}/uploads/message-media/${auth.integration.workspace_id}/${file}`;

    return json(
      {
        ok: true,
        attachment: {
          type: "image",
          url: publicUrl,
          name: input.fileName || file,
          mime,
        },
      },
      200,
      corsHeaders(auth.origin),
    );
  }

  const existingConversation = await findConversation(auth.integration, input.visitorId);

  if (input.action === "end") {
    if (existingConversation) {
      const { error } = await orbitAdmin
        .from("conversations")
        .update({
          status: "resolved",
          ai_reply_enabled: false,
          closed_at: new Date().toISOString(),
        })
        .eq("id", existingConversation.id)
        .eq("workspace_id", auth.integration.workspace_id);
      if (error) {
        return json({ error: "Chat could not be ended" }, 500, corsHeaders(auth.origin));
      }
    }
    return json({ ended: true }, 200, corsHeaders(auth.origin));
  }

  if (input.action === "message") {
    if (!input.message && (!input.attachments || input.attachments.length === 0)) {
      return json({ error: "Message or photo is required" }, 400, corsHeaders(auth.origin));
    }
  }

  if (
    existingConversation &&
    (existingConversation.status === "resolved" ||
      !!existingConversation.closed_at)
  ) {
    return json(
      { error: "This chat has ended. Start a new chat to continue." },
      409,
      corsHeaders(auth.origin),
    );
  }
  const agentState = await loadWebChatAgents(auth.integration);
  let selectedChatAgentKey: WebChatChatAgentKey | null;
  try {
    selectedChatAgentKey = resolveWebChatChatAgentSelection({
      availableAgentKeys: agentState.chatAgents.map((agent) => agent.key),
      requestedAgentKey: input.selectedChatAgentKey,
      conversationExists: !!existingConversation,
      lockedAgentKey: isWebChatChatAgentKey(existingConversation?.selected_chat_agent_key)
        ? existingConversation.selected_chat_agent_key
        : null,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Invalid Chat Agent selection" },
      existingConversation ? 409 : 400,
      corsHeaders(auth.origin),
    );
  }
  const selectedChatAgent =
    agentState.chatAgents.find((agent) => agent.key === selectedChatAgentKey) ?? null;
  const conversation = await ensureConversation(
    auth.integration,
    input.visitorId,
    agentState.parentAgent,
    selectedChatAgent,
    input.pageUrl,
  );
  const effectiveChatAgentKey = isWebChatChatAgentKey(conversation.selected_chat_agent_key)
    ? conversation.selected_chat_agent_key
    : selectedChatAgentKey;
  const effectiveDeployment =
    conversation.selected_agent_id === agentState.deployment?.agent_id ||
    (!conversation.selected_agent_id && agentState.deployment)
      ? agentState.deployment
      : null;
  const selectedProfile = effectiveChatAgentKey
    ? (agentState.profiles.get(effectiveChatAgentKey) ?? null)
    : null;
  const selectedChatAgentName =
    conversation.selected_chat_agent_name ?? selectedChatAgent?.name ?? null;
  const duplicateResponse = (message: WebChatMessage) =>
    json(
      {
        message,
        reply: null,
        duplicate: true,
        conversationExists: true,
        conversationClosed: false,
        selectedChatAgentKey: effectiveChatAgentKey,
        selectedChatAgentName,
      },
      200,
      corsHeaders(auth.origin),
    );
  if (input.clientMessageId) {
    const existingInbound = await findInboundByClientMessageId(
      conversation.id,
      input.clientMessageId,
    );
    if (existingInbound) return duplicateResponse(existingInbound);
  }
  const { data: latestInbound } = await orbitAdmin
    .from("messages")
    .select("created_at, external_message_id")
    .eq("conversation_id", conversation.id)
    .eq("direction", "inbound")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (
    input.clientMessageId &&
    latestInbound?.external_message_id === webChatExternalMessageId(input.clientMessageId)
  ) {
    const existingInbound = await findInboundByClientMessageId(
      conversation.id,
      input.clientMessageId,
    );
    if (existingInbound) return duplicateResponse(existingInbound);
  }
  if (latestInbound && Date.now() - Date.parse(latestInbound.created_at) < 350) {
    return json({ error: "Please wait a moment" }, 429, corsHeaders(auth.origin));
  }

  const now = new Date().toISOString();
  const messageBody =
    input.message || (input.attachments && input.attachments.length > 0 ? "[Image]" : "");
  const { data: inbound, error: inboundError } = await orbitAdmin
    .from("messages")
    .insert({
      workspace_id: auth.integration.workspace_id,
      conversation_id: conversation.id,
      direction: "inbound",
      body: messageBody,
      attachments: (input.attachments ?? []) as unknown as never,
      external_message_id: input.clientMessageId
        ? webChatExternalMessageId(input.clientMessageId)
        : null,
      delivery_status: "delivered",
      is_ai: false,
    })
    .select("id, direction, body, created_at, is_ai, external_message_id, attachments")
    .single();
  if (inboundError) {
    if (inboundError.code === "23505" && input.clientMessageId) {
      const existingInbound = await findInboundByClientMessageId(
        conversation.id,
        input.clientMessageId,
      );
      if (existingInbound) return duplicateResponse(existingInbound);
    }
    return json({ error: "Message could not be sent" }, 500, corsHeaders(auth.origin));
  }
  await orbitAdmin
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
        message_text: messageBody,
        external_thread_id: input.visitorId,
        page_url: input.pageUrl ?? null,
        selected_agent_id: conversation.selected_agent_id,
        selected_agent_name: conversation.selected_agent_name,
        selected_chat_agent_key: effectiveChatAgentKey,
        selected_chat_agent_name:
          conversation.selected_chat_agent_name ?? selectedChatAgent?.name ?? null,
      },
    });
  } catch (error) {
    console.error("[webchat automation] failed", error);
  }

  let reply: WebChatMessage | null = null;
  if (conversation.ai_reply_enabled !== false) {
    try {
      reply = await autoReply(
        auth.integration,
        auth.config,
        conversation.id,
        messageBody,
        input.attachments,
        effectiveDeployment,
        effectiveChatAgentKey,
        selectedProfile,
      );
    } catch (error) {
      console.error("[webchat auto-reply] failed", error);
      try {
        reply = await insertOutbound(
          auth.integration,
          conversation.id,
          error instanceof AiModelUnavailableError
            ? MODEL_NOT_AVAILABLE_MESSAGE
            : auth.config.offline_message,
          true,
        );
      } catch (fallbackError) {
        console.error("[webchat auto-reply fallback] failed", fallbackError);
      }
    }
  }
  const { data: finalConversationState } = await orbitAdmin
    .from("conversations")
    .select("status, ai_reply_enabled, closed_at")
    .eq("id", conversation.id)
    .maybeSingle();
  const conversationClosed =
    finalConversationState?.status === "resolved" ||
    !!finalConversationState?.closed_at;
  return json(
    {
      message: messageDto(inbound),
      reply,
      conversationExists: true,
      conversationClosed,
      selectedChatAgentKey: effectiveChatAgentKey,
      selectedChatAgentName: selectedChatAgentName,
    },
    200,
    corsHeaders(auth.origin),
  );
}
