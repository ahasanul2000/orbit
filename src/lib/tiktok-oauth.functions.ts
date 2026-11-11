import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

/** Called from TikTokIntegrationCard. Returns TikTok authorize URL for 1-click OAuth redirect. */
export const startTikTokOAuth = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        workspace_id: z.string().uuid(),
        origin: z.string().url(),
        client_key: z.string().optional(),
        client_secret: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id, "integrations");
    // Verify caller is a member of the workspace
    const { data: member, error: mErr } = await context.orbit
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", data.workspace_id)
      .eq("user_id", context.userId)
      .maybeSingle();
    // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
    if (
      (mErr || !member) &&
      !(await (await import("@/features/users/access.server")).isPlatformAdmin(context.userId))
    ) {
      throw new Error("Not a member of this workspace");
    }

    const { loadTikTokAppConfig, saveTikTokAppConfig, signTikTokState, buildTikTokAuthorizeUrl } =
      await import("@/lib/tiktok-oauth.server");

    // If client_key and client_secret are provided from form inputs, save them platform-wide
    if (data.client_key && data.client_secret) {
      await saveTikTokAppConfig(data.client_key.trim(), data.client_secret.trim());
    }

    const cfg = await loadTikTokAppConfig();
    const effectiveKey = data.client_key?.trim() || cfg.client_key;
    const effectiveSecret = data.client_secret?.trim() || cfg.client_secret;

    if (!effectiveKey || !effectiveSecret) {
      throw new Error(
        "Please enter your TikTok App Client Key & Client Secret in the fields below, then click Continue with TikTok to complete 1-Click login.",
      );
    }

    const baseUrl = process.env.VITE_PUBLIC_WEBHOOK_BASE_URL || process.env.PUBLIC_WEBHOOK_BASE_URL || data.origin;
    const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/public/oauth/tiktok/callback`;

    const state = signTikTokState(
      { workspace_id: data.workspace_id, provider: "tiktok", user_id: context.userId },
      effectiveSecret,
    );
    const url = buildTikTokAuthorizeUrl({
      clientKey: effectiveKey,
      redirectUri,
      state,
    });
    return { url };
  });

/** Public check so the UI can enable 1-Click TikTok OAuth when configured. */
export const isTikTokOAuthConfigured = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async () => {
    const { loadTikTokAppConfig } = await import("@/lib/tiktok-oauth.server");
    const cfg = await loadTikTokAppConfig();
    return { configured: cfg.configured };
  });
