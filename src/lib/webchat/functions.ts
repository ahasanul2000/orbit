import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { OrbitClient } from "@/integrations/orbit/client.server";
import type { Database } from "@/integrations/orbit/types";
import {
  DEFAULT_WEBCHAT_CONFIG,
  normalizeWebsiteUrl,
  WEBCHAT_PROVIDER,
  type WebChatConfig,
} from "@/lib/webchat/config";

const webChatSettingsSchema = z.object({
  workspace_id: z.string().uuid(),
  website_url: z.string().trim().min(3).max(300),
  display_name: z.string().trim().min(1).max(60).default(DEFAULT_WEBCHAT_CONFIG.display_name),
  welcome_message: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .default(DEFAULT_WEBCHAT_CONFIG.welcome_message),
  offline_message: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .default(DEFAULT_WEBCHAT_CONFIG.offline_message),
  primary_color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default(DEFAULT_WEBCHAT_CONFIG.primary_color),
  position: z.enum(["left", "right"]).default(DEFAULT_WEBCHAT_CONFIG.position),
});

async function assertWorkspaceAdmin(
  orbit: OrbitClient<Database>,
  workspaceId: string,
  userId: string,
) {
  const { data, error } = await orbit
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || !["owner", "admin"].includes(data.role)) {
    throw new Error("Only workspace owners and admins can manage Web Chat");
  }
}

export const saveWebChatIntegration = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((input: unknown) => webChatSettingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertWorkspaceAdmin(context.orbit, data.workspace_id, context.userId);
    const website = normalizeWebsiteUrl(data.website_url);

    const { data: existing, error: existingError } = await context.orbit
      .from("integrations")
      .select("id, external_account_id, credentials")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", WEBCHAT_PROVIDER)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);

    let siteKey = existing?.external_account_id ?? null;
    let signingSecret =
      (existing?.credentials as { signing_secret?: string } | null)?.signing_secret ?? null;
    if (!siteKey || !signingSecret) {
      const { randomBytes } = await import("node:crypto");
      siteKey = `wc_${randomBytes(18).toString("base64url")}`;
      signingSecret = randomBytes(32).toString("base64url");
    }

    const metadata = {
      website_url: website.origin,
      allowed_hostname: website.hostname,
      display_name: data.display_name,
      welcome_message: data.welcome_message,
      offline_message: data.offline_message,
      primary_color: data.primary_color.toLowerCase(),
      position: data.position,
    };

    // Check if existing webchat integration is suspended
    const { data: existingWebchat } = await context.orbit
      .from("integrations")
      .select("id, status, metadata")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", WEBCHAT_PROVIDER)
      .maybeSingle();

    if (existingWebchat && (existingWebchat.status === "suspended" || (existingWebchat.metadata as any)?.suspended_by_admin)) {
      throw new Error(
        "This web chat widget has been paused/suspended by platform administration. Modifying it is disabled. Please contact support at support@orbitchatbot.com.",
      );
    }

    const { data: row, error } = await context.orbit
      .from("integrations")
      .upsert(
        {
          workspace_id: data.workspace_id,
          provider: WEBCHAT_PROVIDER,
          status: "connected",
          external_account_id: siteKey,
          credentials: { signing_secret: signingSecret },
          metadata,
          last_error: null,
          connected_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id,provider" },
      )
      .select("id, provider, status, external_account_id, metadata, connected_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const disconnectWebChatIntegration = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((input: unknown) => z.object({ workspace_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertWorkspaceAdmin(context.orbit, data.workspace_id, context.userId);

    const { data: existingWebchat } = await context.orbit
      .from("integrations")
      .select("id, status, metadata")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", WEBCHAT_PROVIDER)
      .maybeSingle();

    if (existingWebchat && (existingWebchat.status === "suspended" || (existingWebchat.metadata as any)?.suspended_by_admin)) {
      throw new Error(
        "This web chat widget has been paused/suspended by platform administration. Disconnecting it is disabled. Please contact support at support@orbitchatbot.com.",
      );
    }

    const { error } = await context.orbit
      .from("integrations")
      .update({
        status: "disconnected",
        external_account_id: null,
        credentials: {},
        connected_at: null,
        last_error: null,
      })
      .eq("workspace_id", data.workspace_id)
      .eq("provider", WEBCHAT_PROVIDER);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
