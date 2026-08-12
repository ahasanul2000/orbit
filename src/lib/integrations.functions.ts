import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
    let ping: { ok: boolean; error?: string; externalId?: string; displayName?: string };

    if (data.provider === "tiktok") {
      const { pingTikTokProvider } = await import("@/lib/tiktok.server");
      ping = await pingTikTokProvider(data.credentials as any);
    } else {
      const { pingProvider } = await import("@/lib/meta.server");
      ping = await pingProvider(data.provider, data.credentials);
    }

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
      throw new Error(ping.error ?? `Failed to verify credentials with ${data.provider}`);
    }
    const { data: row, error } = await context.supabase
      .from("integrations")
      .upsert(
        {
          workspace_id: data.workspace_id,
          provider: data.provider,
          status: "connected",
          credentials: data.credentials as any,
          external_account_id: ping.externalId ?? null,
          metadata: { display_name: ping.displayName ?? null } as any,
          last_error: null,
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

    if (conv.integration_id && (conv.channel === "whatsapp" || conv.channel === "messenger" || conv.channel === "instagram" || conv.channel === "tiktok")) {
      const { data: integ, error: iErr } = await context.supabase
        .from("integrations")
        .select("credentials, external_account_id, provider, status")
        .eq("id", conv.integration_id)
        .single();
      if (iErr || !integ) throw new Error("Integration not found");
      if (integ.status !== "connected") throw new Error("Integration is not connected");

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
