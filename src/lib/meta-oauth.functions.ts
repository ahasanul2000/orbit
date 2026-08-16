import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const providerSchema = z.enum(["whatsapp", "messenger", "instagram"]);

/** Called from MetaIntegrationCard. Returns a Facebook authorize URL to redirect the user to. */
export const startMetaOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        workspace_id: z.string().uuid(),
        provider: providerSchema,
        origin: z.string().url(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Verify caller is a member of the workspace
    const { data: member, error: mErr } = await context.supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", data.workspace_id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (mErr || !member) throw new Error("Not a member of this workspace");

    const { loadMetaAppConfig, signState, buildAuthorizeUrl } = await import("@/lib/meta-oauth.server");
    const cfg = await loadMetaAppConfig();
    if (!cfg.configured || !cfg.app_id || !cfg.app_secret) {
      throw new Error(
        "Meta OAuth is not configured yet. Please contact platform admin to set up the Meta app.",
      );
    }
    const baseUrl = process.env.VITE_PUBLIC_WEBHOOK_BASE_URL || process.env.PUBLIC_WEBHOOK_BASE_URL || data.origin;
    const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/public/oauth/meta/callback`;

    const state = signState(
      { workspace_id: data.workspace_id, provider: data.provider, user_id: context.userId },
      cfg.app_secret,
    );
    const url = buildAuthorizeUrl({
      appId: cfg.app_id,
      redirectUri,
      state,
      provider: data.provider,
      configId: cfg.config_id,
    });
    return { url };
  });

/** Public check so the UI can hide the OAuth button when not configured. */
export const isMetaOAuthConfigured = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { loadMetaAppConfig } = await import("@/lib/meta-oauth.server");
    const cfg = await loadMetaAppConfig();
    return { configured: cfg.configured };
  });
