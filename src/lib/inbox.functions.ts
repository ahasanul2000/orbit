import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

export type InboxConversationDTO = {
  id: string;
  channel: "whatsapp" | "messenger" | "instagram" | "tiktok" | "email" | "webchat";
  status: "open" | "pending" | "resolved";
  preview: string;
  unread: number;
  lastAtISO: string;
  tags: string[];
  assignee: string;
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
    const { data: convs, error: cErr } = await context.orbit
      .from("conversations")
      .select(
        "id, channel, status, tags, unread_count, last_message_at, created_at, integration_id, external_thread_id, assignee_id, selected_agent_id, selected_agent_name, selected_chat_agent_key, selected_chat_agent_name, contact:contacts(id, full_name, email, phone, tags, lead_score, custom_fields)",
      )
      .eq("workspace_id", data.workspaceId)
      .order("last_message_at", { ascending: false })
      .limit(100);
    if (cErr) throw new Error(cErr.message);

    const { data: suspendedRows } = await context.orbit
      .from("integrations")
      .select("id, external_account_id")
      .eq("workspace_id", data.workspaceId)
      .eq("status", "suspended");

    const suspendedIntegrationIds = new Set((suspendedRows ?? []).map((r: any) => r.id));
    const suspendedAccountIds = new Set(
      (suspendedRows ?? []).map((r: any) => r.external_account_id).filter((id: any): id is string => Boolean(id)),
    );

    const rawRows = [...(convs ?? [])].sort(
      (a: any, b: any) => dateMs(b.last_message_at) - dateMs(a.last_message_at),
    );

    const rows = rawRows.filter((c: any) => {
      if (c.integration_id && suspendedIntegrationIds.has(c.integration_id)) return false;
      const contactFields = (c.contact?.custom_fields as any) ?? {};
      const pageId = contactFields.page_id || contactFields.meta_account_id;
      if (pageId && suspendedAccountIds.has(pageId)) return false;
      return true;
    });

    const convIds = rows.map((c) => c.id);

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
      const list = (messagesByConv[m.conversation_id] ||= []);
      const bodyText = m.body ?? "";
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
      const pageId: string | null = contactFields.page_id ?? contactFields.meta_account_id ?? null;
      return {
        id: c.id,
        channel: chan,
        status: (c.status as InboxConversationDTO["status"]) ?? "open",
        preview: lastMsg?.body ?? "",
        unread: c.unread_count ?? 0,
        lastAtISO: effectiveAt,
        tags: Array.isArray(c.tags) ? c.tags : [],
        assignee: c.assignee_id ? (assigneeMap.get(c.assignee_id) ?? "Teammate") : "Unassigned",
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
    if (!member) throw new Error("Not a member of this workspace");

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
          })
          .strict(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit
      .from("conversations")
      .update(data.patch as never)
      .eq("id", data.conversationId)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
