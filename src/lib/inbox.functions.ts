import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { sql } from "@/lib/db.server";

export type InboxConversationDTO = {
  id: string;
  channel: "whatsapp" | "messenger" | "instagram" | "tiktok" | "email" | "webchat";
  status: "open" | "pending" | "resolved";
  preview: string;
  unread: number;
  lastAtISO: string;
  tags: string[];
  assignee: string;
  aiReplyEnabled: boolean;
  integrationId: string | null;
  pageId: string | null;
  externalThreadId: string | null;
  selectedAgent: { id: string | null; name: string } | null;
  selectedChatAgent: { key: string; name: string } | null;
  contact: {
    id: string;
    name: string;
    email: string;
    phone: string;
    company: string;
    title: string;
    tags: string[];
    score: number;
    initials: string;
  };
};

export type InboxAttachmentDTO = { type: string; url: string; name?: string; mime?: string };

export type InboxMessageDTO = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  atISO: string;
  sender: string;
  isAi: boolean;
  status: "sent" | "delivered" | "read" | null;
  attachments: InboxAttachmentDTO[];
};

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function dateMs(value: string | null | undefined) {
  const ms = Date.parse(value ?? "");
  return Number.isFinite(ms) ? ms : 0;
}

const CHANNEL_ALLOWED: InboxConversationDTO["channel"][] = [
  "whatsapp",
  "messenger",
  "instagram",
  "tiktok",
  "email",
  "webchat",
];

export const listInboxThreads = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    // Verify helper user channel permissions
    const memberRes = await sql(
      `SELECT role, permissions, assigned_channels FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
      [data.workspaceId, context.userId],
    );
    const member = memberRes.rows[0];
    let channelFilterClause = "";
    const queryParams: any[] = [data.workspaceId];
    if (member && member.role !== "owner") {
      const perms = member.permissions || {};
      if (perms.inbox === false) return { conversations: [], messagesByConv: {} };
      const assigned: string[] = Array.isArray(member.assigned_channels) ? member.assigned_channels : [];
      if (assigned.length === 0) return { conversations: [], messagesByConv: {} };
      queryParams.push(assigned);
      channelFilterClause = ` AND (c.integration_id = ANY($2::uuid[]) OR (c.channel = 'webchat' AND EXISTS (SELECT 1 FROM public.integrations wi WHERE wi.id = ANY($2::uuid[]) AND wi.provider = 'webchat' AND wi.workspace_id = c.workspace_id)))`;
    }

    // Only return conversations belonging to currently connected channels
    const convsRes = await sql(
      `
      SELECT
        c.id,
        c.channel,
        c.status,
        c.tags,
        c.unread_count,
        c.last_message_at,
        c.created_at,
        c.integration_id,
        c.external_thread_id,
        c.assignee_id,
        c.selected_agent_id,
        c.selected_agent_name,
        c.selected_chat_agent_key,
        c.selected_chat_agent_name,
        c.ai_reply_enabled,
        CASE
          WHEN ct.id IS NOT NULL THEN
            json_build_object(
              'id', ct.id,
              'full_name', ct.full_name,
              'email', ct.email,
              'phone', ct.phone,
              'tags', ct.tags,
              'lead_score', ct.lead_score,
              'custom_fields', ct.custom_fields
            )
          ELSE NULL
        END AS contact
      FROM public.conversations c
      LEFT JOIN public.contacts ct ON ct.id = c.contact_id
      WHERE c.workspace_id = $1 ${channelFilterClause}
        AND EXISTS (
          SELECT 1 FROM public.integrations i
          WHERE i.workspace_id = c.workspace_id
            AND i.status = 'connected'
            AND (
              (c.integration_id IS NOT NULL AND c.integration_id = i.id)
              OR
              (c.channel = 'webchat' AND i.provider = 'webchat')
              OR
              (
                i.external_account_id IS NOT NULL AND i.external_account_id != '' AND (
                  ct.custom_fields->>'page_id' = i.external_account_id OR
                  ct.custom_fields->>'meta_account_id' = i.external_account_id OR
                  ct.custom_fields->>'ig_business_id' = i.external_account_id OR
                  ct.custom_fields->>'phone_number_id' = i.external_account_id OR
                  ct.custom_fields->>'waba_id' = i.external_account_id OR
                  ct.custom_fields->>'tiktok_open_id' = i.external_account_id OR
                  ct.custom_fields->>'open_id' = i.external_account_id
                )
              )
            )
        )
      ORDER BY COALESCE(c.last_message_at, c.created_at) DESC NULLS LAST
      LIMIT 100;
      `,
      queryParams,
    );

    const rows = convsRes.rows ?? [];
    if (rows.length === 0) {
      return { conversations: [], messagesByConv: {} };
    }

    const convIds = rows.map((c: any) => c.id);

    const { data: msgs, error: mErr } = convIds.length
      ? await context.orbit
          .from("messages")
          .select(
            "id, conversation_id, direction, body, created_at, is_ai, delivery_status, attachments",
          )
          .in("conversation_id", convIds)
          .order("created_at", { ascending: false })
          .limit(5000)
      : { data: [], error: null };
    if (mErr) throw new Error(mErr.message);

    const assigneeIds = Array.from(
      new Set(rows.map((c) => c.assignee_id).filter((x): x is string => !!x)),
    );
    let assigneeMap = new Map<string, string>();
    if (assigneeIds.length) {
      const { data: profs } = await context.orbit
        .from("profiles")
        .select("id, full_name")
        .in("id", assigneeIds);
      assigneeMap = new Map((profs ?? []).map((p) => [p.id, p.full_name ?? "Teammate"]));
    }

    const messagesByConv: Record<string, InboxMessageDTO[]> = {};
    const selectedAgentNameByConversation = new Map<string, string>(
      rows
        .filter(
          (conversation) =>
            !!conversation.selected_chat_agent_name || !!conversation.selected_agent_name,
        )
        .map((conversation) => [
          conversation.id,
          conversation.selected_chat_agent_name ?? conversation.selected_agent_name!,
        ]),
    );
    for (const m of [...(msgs ?? [])].reverse()) {
      const bodyText = m.body ?? "";
      // Filter out Meta's system referral text ("You are responding to a user comment to a post on your Page...")
      // so it never clutters the Workspace inbox or conversation previews.
      if (
        typeof bodyText === "string" &&
        bodyText.startsWith("You are responding to a user comment to a post on your Page")
      ) {
        continue;
      }
      const list = (messagesByConv[m.conversation_id] ||= []);
      const msgMs = dateMs(m.created_at);
      const isDuplicate = list.some(
        (existing) =>
          existing.id === m.id ||
          (existing.direction === m.direction &&
            existing.body === bodyText &&
            Math.abs(dateMs(existing.atISO) - msgMs) < 3000),
      );
      if (isDuplicate) continue;

      list.push({
        id: m.id,
        direction: m.direction as "inbound" | "outbound",
        body: bodyText,
        atISO: m.created_at,
        sender:
          m.direction === "inbound"
            ? ""
            : m.is_ai
              ? `${selectedAgentNameByConversation.get(m.conversation_id) ?? "Orbit Chatbot"}${
                  selectedAgentNameByConversation.has(m.conversation_id) ? " (AI)" : ""
                }`
              : "You",
        isAi: !!m.is_ai,
        status:
          m.direction === "outbound"
            ? m.delivery_status === "read"
              ? "read"
              : m.delivery_status === "delivered"
                ? "delivered"
                : m.delivery_status === "failed"
                  ? null
                  : "sent"
            : null,
        attachments: Array.isArray((m as any).attachments)
          ? ((m as any).attachments as InboxAttachmentDTO[])
          : typeof (m as any).attachments === "string"
            ? (() => {
                try {
                  const p = JSON.parse((m as any).attachments);
                  return Array.isArray(p) ? (p as InboxAttachmentDTO[]) : [];
                } catch {
                  return [];
                }
              })()
            : [],
      });
    }

    const conversations: InboxConversationDTO[] = rows.map((c: any) => {
      const contact = c.contact ?? {};
      const name: string = contact.full_name ?? "Unknown contact";
      const chan = CHANNEL_ALLOWED.includes(c.channel) ? c.channel : "webchat";
      const lastMsg = messagesByConv[c.id]?.slice(-1)[0];
      const msgs2 = messagesByConv[c.id] ?? [];
      for (const m of msgs2) if (m.direction === "inbound" && !m.sender) m.sender = name;
      const effectiveAt = new Date(dateMs(c.last_message_at) || dateMs(c.created_at)).toISOString();
      const contactFields = (contact.custom_fields as any) ?? {};
      const pageId: string | null =
        contactFields.page_id ??
        contactFields.meta_account_id ??
        contactFields.ig_business_id ??
        contactFields.phone_number_id ??
        contactFields.waba_id ??
        contactFields.tiktok_open_id ??
        contactFields.open_id ??
        null;
      return {
        id: c.id,
        channel: chan,
        status: (c.status as InboxConversationDTO["status"]) ?? "open",
        preview: lastMsg?.body ?? "",
        unread: c.unread_count ?? 0,
        lastAtISO: effectiveAt,
        tags: Array.isArray(c.tags) ? c.tags : [],
        assignee: c.assignee_id ? (assigneeMap.get(c.assignee_id) ?? "Teammate") : "Unassigned",
        aiReplyEnabled: c.ai_reply_enabled !== false,
        integrationId: c.integration_id,
        pageId,
        externalThreadId: c.external_thread_id,
        selectedAgent: c.selected_agent_name
          ? { id: c.selected_agent_id ?? null, name: c.selected_agent_name }
          : null,
        selectedChatAgent:
          c.selected_chat_agent_key && c.selected_chat_agent_name
            ? { key: c.selected_chat_agent_key, name: c.selected_chat_agent_name }
            : null,
        contact: {
          id: contact.id ?? "",
          name,
          email: contact.email ?? "",
          phone: contact.phone ?? "",
          company: "",
          title: "",
          tags: Array.isArray(contact.tags) ? contact.tags : [],
          score: contact.lead_score ?? 0,
          initials: initials(name),
        },
      };
    });

    return { conversations, messagesByConv };
  });

export const syncMetaInbox = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: member, error: memberError } = await context.orbit
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (memberError) throw new Error(memberError.message);
    // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
    if (
      !member &&
      !(await (await import("@/features/users/access.server")).isPlatformAdmin(context.userId))
    ) {
      throw new Error("Not a member of this workspace");
    }

    const { syncMetaInboxForWorkspace } = await import("@/lib/meta-inbox-sync.server");
    return syncMetaInboxForWorkspace(data.workspaceId);
  });

export const sendInboxReply = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        conversationId: z.string().uuid(),
        text: z.string().min(1).max(8000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("conversations", data.conversationId);
    await access.requireChannel(context.userId, owner.integrationId, data.workspaceId, "inbox");
    const { data: conv, error: cErr } = await context.orbit
      .from("conversations")
      .select("id, workspace_id, channel, integration_id, external_thread_id")
      .eq("id", data.conversationId)
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!conv) throw new Error("Conversation not found");

    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    let externalId: string | null = null;
    let deliveryStatus: "sent" | "failed" = "sent";
    if (conv.integration_id && conv.external_thread_id) {
      try {
        const { data: integ } = await orbitAdmin
          .from("integrations")
          .select("provider, credentials, status, metadata")
          .eq("id", conv.integration_id)
          .maybeSingle();

        if (integ && (integ.status === "suspended" || (integ.metadata as any)?.suspended_by_admin)) {
          throw new Error("This channel has been paused/suspended by platform administration. Sending replies is disabled.");
        }
        if (!integ || integ.status !== "connected") {
          throw new Error("This channel is disconnected. Please reconnect it in Settings → Integrations before sending replies.");
        }
        const provider = integ?.provider as "whatsapp" | "messenger" | "instagram" | undefined;
        if (integ && provider && ["whatsapp", "messenger", "instagram"].includes(provider)) {
          const { sendProviderMessage } = await import("@/lib/meta.server");
          const send = await sendProviderMessage(
            provider,
            (integ.credentials ?? {}) as any,
            conv.external_thread_id,
            data.text,
            { tag: "HUMAN_AGENT", isAi: false },
          );
          externalId = send.externalMessageId ?? null;
          deliveryStatus = send.ok ? "sent" : "failed";
        }
      } catch (err) {
        console.error("[inbox send] provider error", err);
        deliveryStatus = "failed";
      }
    }

    const nowIso = new Date().toISOString();
    const { data: inserted, error: iErr } = await orbitAdmin
      .from("messages")
      .insert({
        workspace_id: data.workspaceId,
        conversation_id: data.conversationId,
        direction: "outbound",
        body: data.text,
        external_message_id: externalId,
        delivery_status: deliveryStatus,
        is_ai: false,
      })
      .select("id, created_at")
      .single();
    if (iErr) throw new Error(iErr.message);

    await orbitAdmin
      .from("conversations")
      .update({ last_message_at: nowIso })
      .eq("id", data.conversationId);

    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${data.workspaceId}`, {
        type: "message",
        conversationId: data.conversationId,
        direction: "outbound",
      });
    } catch (e) {
      console.warn("[inboxEvents reply emit]", e);
    }

    return {
      id: inserted!.id,
      createdAt: inserted!.created_at,
      deliveryStatus,
    };
  });

export const updateInboxConversation = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        conversationId: z.string().uuid(),
        patch: z
          .object({
            status: z.enum(["open", "pending", "resolved"]).optional(),
            unread_count: z.number().int().min(0).optional(),
            tags: z.array(z.string().max(48)).max(24).optional(),
            assignee_id: z.string().uuid().nullable().optional(),
            ai_reply_enabled: z.boolean().optional(),
          })
          .strict(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("conversations", data.conversationId);
    await access.requireChannel(context.userId, owner.integrationId, data.workspaceId, "inbox");
    const { error } = await context.orbit
      .from("conversations")
      .update(data.patch as never)
      .eq("id", data.conversationId)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
