import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const providerSchema = z.enum(["whatsapp", "messenger", "instagram", "tiktok"]);

const credentialsSchema = z.object({
  access_token: z.string().min(10),
  app_secret: z.string().optional(),
  client_secret: z.string().optional(),
  client_key: z.string().optional(),
  phone_number_id: z.string().optional(),
  waba_id: z.string().optional(),
  page_id: z.string().optional(),
  ig_business_id: z.string().optional(),
  open_id: z.string().optional(),
});

export const listIntegrations = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .inputValidator((data: { workspace_id: string }) =>
    z.object({ workspace_id: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id);
    const { data: rows, error } = await context.orbit
      .from("integrations")
      .select("id, provider, status, external_account_id, webhook_verify_token, metadata, last_error, connected_at, updated_at")
      .eq("workspace_id", data.workspace_id);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

async function relinkExistingConversations(
  orbit: any,
  workspaceId: string,
  integrationId: string,
  provider: string,
  externalId: string | null,
  credentials: any,
) {
  try {
    const { data: matchedContacts } = await orbit
      .from("contacts")
      .select("id, custom_fields")
      .eq("workspace_id", workspaceId);

    const contactIds = (matchedContacts ?? [])
      .filter((c: any) => {
        const f = (c.custom_fields as any) ?? {};
        return (
          (externalId && (
            f.page_id === externalId ||
            f.meta_account_id === externalId ||
            f.ig_business_id === externalId ||
            f.phone_number_id === externalId ||
            f.waba_id === externalId ||
            f.tiktok_open_id === externalId ||
            f.open_id === externalId
          )) ||
          (credentials?.page_id && f.page_id === credentials.page_id) ||
          (credentials?.ig_business_id && f.ig_business_id === credentials.ig_business_id) ||
          (credentials?.phone_number_id && f.phone_number_id === credentials.phone_number_id) ||
          (credentials?.waba_id && f.waba_id === credentials.waba_id)
        );
      })
      .map((c: any) => c.id);

    if (contactIds.length > 0) {
      await orbit
        .from("conversations")
        .update({ integration_id: integrationId })
        .eq("workspace_id", workspaceId)
        .eq("channel", provider)
        .in("contact_id", contactIds);
    }
  } catch (err) {
    console.error("[relinkExistingConversations] failed to re-link existing conversations", err);
  }
}

export const connectIntegration = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        workspace_id: z.string().uuid(),
        provider: providerSchema,
        credentials: credentialsSchema,
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id, "integrations");
    let ping: { ok: boolean; error?: string; externalId?: string; displayName?: string };

    if (data.provider === "tiktok") {
      const { pingTikTokProvider } = await import("@/lib/tiktok.server");
      ping = await pingTikTokProvider(data.credentials as any);
    } else {
      const { pingProvider } = await import("@/lib/meta.server");
      ping = await pingProvider(data.provider, data.credentials);
    }

    const externalId = ping.externalId ?? data.credentials.page_id ?? data.credentials.phone_number_id ?? data.credentials.ig_business_id ?? null;

    if (!ping.ok) {
      throw new Error(ping.error ?? `Failed to verify credentials with ${data.provider}`);
    }

    // Best-effort auto-subscribe webhooks for Meta channels
    if (data.provider === "whatsapp" || data.provider === "messenger" || data.provider === "instagram") {
      try {
        const { autoSubscribe } = await import("@/lib/meta-oauth.server");
        await autoSubscribe(data.provider, data.credentials.access_token, {
          waba_id: data.credentials.waba_id,
          page_id: data.credentials.page_id,
        });
      } catch (subErr) {
        console.warn("[connectIntegration] Webhook auto-subscribe notice:", subErr);
      }
    }

    // Verify whether this channel is already connected to another workspace
    if (externalId && (data.provider as string) !== "facebook_account") {
      const { orbitAdmin } = await import("@/integrations/orbit/client.server");
      const { data: conflictRow } = await orbitAdmin
        .from("integrations")
        .select("id, workspace_id")
        .eq("provider", data.provider)
        .eq("external_account_id", externalId)
        .eq("status", "connected")
        .neq("workspace_id", data.workspace_id)
        .maybeSingle();

      if (conflictRow) {
        const channelLabel =
          data.provider === "instagram"
            ? "Instagram account"
            : data.provider === "messenger"
            ? "Facebook Page"
            : data.provider === "whatsapp"
            ? "WhatsApp phone number"
            : `${data.provider} account`;
        throw new Error(
          `This ${channelLabel} is already connected to another Orbit account. To move it here, please disconnect it from that account first.`,
        );
      }
    }

    // Check if account already exists in this workspace
    let existingQuery = context.orbit
      .from("integrations")
      .select("id, status, metadata")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", data.provider);

    if (externalId) {
      existingQuery = existingQuery.eq("external_account_id", externalId);
    }

    const { data: existingList } = await existingQuery;
    const existing = existingList?.[0];

    if (existing && (existing.status === "suspended" || (existing.metadata as any)?.suspended_by_admin === true)) {
      throw new Error(
        "This channel has been paused/suspended by platform administration. Reconnecting is disabled. Please contact support at support@orbitchatbot.com.",
      );
    }

    if (existing) {
      const { data: row, error } = await context.orbit
        .from("integrations")
        .update({
          status: "connected",
          credentials: data.credentials as any,
          external_account_id: externalId,
          metadata: {
            display_name: ping.displayName ?? null,
            // [ACCOUNTING · Ahasanul] Who pays for its AI replies: whoever first connected it.
            connected_by: (existing.metadata as any)?.connected_by ?? context.userId,
          } as any,
          last_error: null,
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("id, provider, status, external_account_id, webhook_verify_token, metadata")
        .single();
      if (error) throw new Error(error.message);

      if (row?.id) {
        await relinkExistingConversations(context.orbit, data.workspace_id, row.id, data.provider, externalId, data.credentials);
        // [AGENT-DEFAULTS · Ahasanul] A new workspace's first Page gets a ready AI agent.
        const { setUpFirstAgent } = await import("@/features/agent-defaults/first-agent.server");
        await setUpFirstAgent({ workspaceId: data.workspace_id, provider: data.provider, externalAccountId: externalId, userId: context.userId });
      }
      return row;
    }

    const { data: row, error } = await context.orbit
      .from("integrations")
      .insert({
        workspace_id: data.workspace_id,
        provider: data.provider,
        status: "connected",
        credentials: data.credentials as any,
        external_account_id: externalId,
        metadata: {
          display_name: ping.displayName ?? null,
          connected_by: context.userId, // [ACCOUNTING · Ahasanul] who pays for its AI replies
        } as any,
        last_error: null,
        connected_at: new Date().toISOString(),
      })
      .select("id, provider, status, external_account_id, webhook_verify_token, metadata")
      .single();
    if (error) throw new Error(error.message);

    if (row?.id) {
      await relinkExistingConversations(context.orbit, data.workspace_id, row.id, data.provider, externalId, data.credentials);
      // [AGENT-DEFAULTS · Ahasanul] A new workspace's first Page gets a ready AI agent.
      const { setUpFirstAgent } = await import("@/features/agent-defaults/first-agent.server");
      await setUpFirstAgent({ workspaceId: data.workspace_id, provider: data.provider, externalAccountId: externalId, userId: context.userId });
    }
    return row;
  });

export const disconnectIntegration = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        workspace_id: z.string().uuid(),
        provider: providerSchema,
        integration_id: z.string().uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id, "integrations");
    let checkQuery = context.orbit
      .from("integrations")
      .select("id, status, metadata")
      .eq("workspace_id", data.workspace_id);

    if (data.integration_id) {
      checkQuery = checkQuery.eq("id", data.integration_id);
    } else {
      checkQuery = checkQuery.eq("provider", data.provider);
    }

    const { data: checkRows } = await checkQuery;
    const isSuspended = (checkRows ?? []).some(
      (r: any) => r.status === "suspended" || r.metadata?.suspended_by_admin === true,
    );
    if (isSuspended) {
      throw new Error(
        "This channel has been paused/suspended by platform administration. Disconnecting is disabled. Please contact support at support@orbitchatbot.com.",
      );
    }

    if (data.integration_id) {
      const { error } = await context.orbit
        .from("integrations")
        .delete()
        .eq("workspace_id", data.workspace_id)
        .eq("id", data.integration_id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    const { error } = await context.orbit
      .from("integrations")
      .delete()
      .eq("workspace_id", data.workspace_id)
      .eq("provider", data.provider);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendMessageViaIntegration = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((data: unknown) =>
    z.object({ conversation_id: z.string().uuid(), body: z.string().min(1).max(4096) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("conversations", data.conversation_id);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "inbox");
    // Load conversation + linked integration
    const { data: conv, error: convErr } = await context.orbit
      .from("conversations")
      .select("id, workspace_id, contact_id, channel, integration_id, external_thread_id, contact:contacts(phone, custom_fields)")
      .eq("id", data.conversation_id)
      .single();
    if (convErr || !conv) throw new Error(convErr?.message ?? "Conversation not found");

    let externalMessageId: string | null = null;
    let deliveryStatus = "sent";

    if (conv.integration_id && (conv.channel === "whatsapp" || conv.channel === "messenger" || conv.channel === "instagram" || conv.channel === "tiktok")) {
      const { data: integ, error: iErr } = await context.orbit
        .from("integrations")
        .select("credentials, external_account_id, provider, status, metadata")
        .eq("id", conv.integration_id)
        .single();
      if (iErr || !integ) throw new Error("Integration not found");
      if (integ.status !== "connected" || (integ.metadata as any)?.suspended_by_admin) {
        throw new Error("This channel is paused/suspended by platform administration and cannot send messages.");
      }

      const recipient =
        conv.external_thread_id ??
        ((conv.channel as string) === "whatsapp" ? (conv as any).contact?.phone : null);
      if (!recipient) throw new Error("No recipient address on conversation");

      let send: { ok: boolean; externalMessageId?: string; error?: string };
      if (integ.provider === "tiktok") {
        const { sendTikTokMessage } = await import("@/lib/tiktok.server");
        send = await sendTikTokMessage(integ.credentials as any, recipient, data.body);
      } else {
        const { sendProviderMessage } = await import("@/lib/meta.server");
        send = await sendProviderMessage(
          integ.provider as any,
          integ.credentials as any,
          recipient,
          data.body,
        );
      }
      if (!send.ok) {
        deliveryStatus = "failed";
        throw new Error(send.error ?? "Provider send failed");
      }
      externalMessageId = send.externalMessageId ?? null;
    }

    const { data: msg, error: mErr } = await context.orbit
      .from("messages")
      .insert({
        workspace_id: conv.workspace_id,
        conversation_id: conv.id,
        direction: "outbound",
        sender_id: context.userId,
        body: data.body,
        external_message_id: externalMessageId,
        delivery_status: deliveryStatus,
      })
      .select("*")
      .single();
    if (mErr) throw new Error(mErr.message);

    await context.orbit
      .from("conversations")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", conv.id);

    return msg;
  });
