import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const providerSchema = z.enum(["whatsapp", "messenger", "instagram"]);

const credentialsSchema = z.object({
  access_token: z.string().min(10),
  app_secret: z.string().min(4).optional(),
  phone_number_id: z.string().optional(),
  waba_id: z.string().optional(),
  page_id: z.string().optional(),
  ig_business_id: z.string().optional(),
});

export const listIntegrations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { workspace_id: string }) =>
    z.object({ workspace_id: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("integrations")
      .select("id, provider, status, external_account_id, webhook_verify_token, metadata, last_error, connected_at, updated_at")
      .eq("workspace_id", data.workspace_id);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const connectIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
    const { pingProvider } = await import("@/lib/meta.server");
    const ping = await pingProvider(data.provider, data.credentials);
    if (!ping.ok) {
      // still save credentials in error state so the user can fix and retry
      await context.supabase.from("integrations").upsert(
        {
          workspace_id: data.workspace_id,
          provider: data.provider,
          status: "error",
          credentials: data.credentials as any,
          last_error: ping.error ?? "Unknown error",
        },
        { onConflict: "workspace_id,provider" },
      );
      throw new Error(ping.error ?? "Failed to verify credentials with Meta");
    }
    const { autoSubscribe } = await import("@/lib/meta-oauth.server");
    const sub = await autoSubscribe(data.provider, data.credentials.access_token, {
      waba_id: data.credentials.waba_id,
      page_id: data.credentials.page_id,
    });
    const { data: row, error } = await context.supabase
      .from("integrations")
      .upsert(
        {
          workspace_id: data.workspace_id,
          provider: data.provider,
          status: "connected",
          credentials: data.credentials as any,
          external_account_id: ping.externalId ?? null,
          metadata: {
            display_name: ping.displayName ?? null,
            connected_via: "manual_credentials",
            webhook_subscribed: sub.ok,
            webhook_error: sub.ok ? null : sub.error,
            webhook_subscribe_checked_at: new Date().toISOString(),
          } as any,
          last_error: sub.ok ? null : `Webhook auto-subscribe failed: ${sub.error}`,
          connected_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id,provider" },
      )
      .select("id, provider, status, external_account_id, webhook_verify_token, metadata")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const disconnectIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ workspace_id: z.string().uuid(), provider: providerSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("integrations")
      .update({ status: "disconnected", credentials: {} as any, external_account_id: null, connected_at: null, last_error: null })
      .eq("workspace_id", data.workspace_id)
      .eq("provider", data.provider);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resubscribeIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ workspace_id: z.string().uuid(), provider: providerSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: integ, error: readError } = await context.supabase
      .from("integrations")
      .select("id, credentials, external_account_id, metadata")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", data.provider)
      .eq("status", "connected")
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!integ) throw new Error("Connected integration not found");

    const credentials = (integ.credentials ?? {}) as {
      access_token?: string;
      waba_id?: string;
      page_id?: string;
    };
    if (!credentials.access_token) throw new Error("Missing access token; reconnect this channel");

    const { autoSubscribe } = await import("@/lib/meta-oauth.server");
    const sub = await autoSubscribe(data.provider, credentials.access_token, {
      waba_id: credentials.waba_id,
      page_id: credentials.page_id ?? (data.provider === "messenger" ? integ.external_account_id ?? undefined : undefined),
    });

    const metadata = {
      ...((integ.metadata as Record<string, unknown> | null) ?? {}),
      webhook_subscribed: sub.ok,
      webhook_error: sub.ok ? null : sub.error,
      webhook_subscribe_checked_at: new Date().toISOString(),
    };

    const { error: updateError } = await context.supabase
      .from("integrations")
      .update({
        metadata: metadata as any,
        last_error: sub.ok ? null : `Webhook auto-subscribe failed: ${sub.error}`,
      })
      .eq("id", integ.id);
    if (updateError) throw new Error(updateError.message);

    return sub;
  });

export const runMessengerReviewTestCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ workspace_id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: member, error: memberError } = await context.supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", data.workspace_id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (memberError) throw new Error(memberError.message);
    if (!member) throw new Error("Not a member of this workspace");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { graphGet, sendProviderMessage } = await import("@/lib/meta.server");

    const { data: integration, error } = await supabaseAdmin
      .from("integrations")
      .select("id, credentials, metadata, external_account_id")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", "messenger")
      .eq("status", "connected")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!integration) throw new Error("Messenger is not connected yet");

    const credentials = (integration.credentials ?? {}) as {
      access_token?: string;
      page_id?: string;
    };
    const pageId = credentials.page_id ?? integration.external_account_id ?? undefined;
    if (!credentials.access_token || !pageId) {
      throw new Error("Missing Page token or Page ID; reconnect Messenger first");
    }

    const conversations = await graphGet(
      `/${pageId}/conversations?fields=id,participants,messages.limit(1){id,from,message,created_time}&limit=10`,
      credentials.access_token,
    );
    if (!conversations.ok) {
      throw new Error(conversations.body?.error?.message ?? `Could not load Messenger conversations (HTTP ${conversations.status})`);
    }

    const threads = Array.isArray(conversations.body?.data) ? conversations.body.data : [];
    let psid: string | null = null;
    let recipientName: string | null = null;
    for (const thread of threads) {
      const participants = Array.isArray(thread?.participants?.data) ? thread.participants.data : [];
      const recipient = participants.find((p: any) => String(p?.id ?? "") !== String(pageId));
      if (recipient?.id) {
        psid = String(recipient.id);
        recipientName = typeof recipient.name === "string" ? recipient.name : null;
        break;
      }
    }

    if (!psid) {
      return {
        ok: false,
        status: "needs_inbound_message" as const,
        message: "First send a Messenger message to the connected Page from the real Facebook Tester account, then run this test again.",
      };
    }

    const send = await sendProviderMessage(
      "messenger",
      { access_token: credentials.access_token, page_id: pageId },
      psid,
      "Orbit Meta review test: pages_messaging API call completed successfully.",
    );
    if (!send.ok) throw new Error(send.error ?? "Meta Send API call failed");

    const nextMetadata = {
      ...((integration.metadata as Record<string, unknown> | null) ?? {}),
      pages_messaging_test: {
        ok: true,
        ran_at: new Date().toISOString(),
        recipient_name: recipientName,
        message_id: send.externalMessageId ?? null,
      },
    };
    await supabaseAdmin
      .from("integrations")
      .update({ metadata: nextMetadata as any, last_error: null })
      .eq("id", integration.id);

    return {
      ok: true,
      status: "sent" as const,
      message: "pages_messaging Send API test call completed. Meta may take up to 24 hours to show it.",
      recipientName,
      externalMessageId: send.externalMessageId ?? null,
    };
  });

export const sendMessageViaIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ conversation_id: z.string().uuid(), body: z.string().min(1).max(4096) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // Load conversation + linked integration
    const { data: conv, error: convErr } = await context.supabase
      .from("conversations")
      .select("id, workspace_id, contact_id, channel, integration_id, external_thread_id, contact:contacts(phone, custom_fields)")
      .eq("id", data.conversation_id)
      .single();
    if (convErr || !conv) throw new Error(convErr?.message ?? "Conversation not found");

    let externalMessageId: string | null = null;
    let deliveryStatus = "sent";

    if (conv.integration_id && (conv.channel === "whatsapp" || conv.channel === "messenger" || conv.channel === "instagram")) {
      const { data: integ, error: iErr } = await context.supabase
        .from("integrations")
        .select("credentials, external_account_id, provider, status")
        .eq("id", conv.integration_id)
        .single();
      if (iErr || !integ) throw new Error("Integration not found");
      if (integ.status !== "connected") throw new Error("Integration is not connected");

      const recipient =
        conv.external_thread_id ??
        (conv.channel === "whatsapp" ? (conv as any).contact?.phone : null);
      if (!recipient) throw new Error("No recipient address on conversation");

      const { sendProviderMessage } = await import("@/lib/meta.server");
      const send = await sendProviderMessage(
        integ.provider as any,
        integ.credentials as any,
        recipient,
        data.body,
      );
      if (!send.ok) {
        deliveryStatus = "failed";
        throw new Error(send.error ?? "Provider send failed");
      }
      externalMessageId = send.externalMessageId ?? null;
    }

    const { data: msg, error: mErr } = await context.supabase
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

    await context.supabase
      .from("conversations")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", conv.id);

    return msg;
  });
