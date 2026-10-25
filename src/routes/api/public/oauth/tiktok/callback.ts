import { createFileRoute } from "@tanstack/react-router";

function errorPage(message: string): Response {
  const html = `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
    <h2>TikTok Connection Failed</h2>
    <p style="color:#b91c1c">${message.replace(/</g, "&lt;")}</p>
    <p><a href="/settings?tab=integrations">Back to Settings</a></p>
  </body></html>`;
  return new Response(html, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

export const Route = createFileRoute("/api/public/oauth/tiktok/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const err = url.searchParams.get("error_description") ?? url.searchParams.get("error");
        if (err) return errorPage(err);
        if (!code || !state) return errorPage("Missing OAuth code or state parameter");

        const {
          loadTikTokAppConfig,
          verifyTikTokState,
          exchangeTikTokCodeForToken,
        } = await import("@/lib/tiktok-oauth.server");
        const { pingTikTokProvider } = await import("@/lib/tiktok.server");

        const cfg = await loadTikTokAppConfig();
        if (!cfg.configured || !cfg.client_key || !cfg.client_secret) {
          return errorPage("TikTok app is not configured on this platform");
        }

        const v = verifyTikTokState(state, cfg.client_secret);
        if (!v.ok) return errorPage(v.error);
        const { workspace_id } = v.payload as { workspace_id: string };

        const baseUrl = process.env.VITE_PUBLIC_WEBHOOK_BASE_URL || process.env.PUBLIC_WEBHOOK_BASE_URL || url.origin;
        const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/public/oauth/tiktok/callback`;

        const tok = await exchangeTikTokCodeForToken({
          clientKey: cfg.client_key,
          clientSecret: cfg.client_secret,
          redirectUri,
          code,
        });

        if (!tok.ok) return errorPage(`TikTok token exchange failed: ${tok.error}`);

        // Fetch TikTok Account Profile details if available
        const credentials = {
          access_token: tok.access_token,
          refresh_token: tok.refresh_token,
          expires_in: tok.expires_in,
          client_key: cfg.client_key,
          client_secret: cfg.client_secret,
          open_id: tok.open_id,
        };

        const ping = await pingTikTokProvider(credentials).catch(() => ({
          ok: true,
          externalId: tok.open_id,
          displayName: `TikTok Account`,
          avatarUrl: undefined,
        }));

        const externalAccountId = (ping.ok ? ping.externalId : null) ?? tok.open_id ?? `tt_${Date.now()}`;
        const displayName = (ping.ok ? ping.displayName : null) ?? `TikTok User (${externalAccountId.slice(-6)})`;
        const avatarUrl = ping.ok ? ping.avatarUrl : null;

        const { orbitAdmin } = await import("@/integrations/orbit/client.server");

        // Verify if already connected in another workspace
        const { data: conflictRow } = await orbitAdmin
          .from("integrations")
          .select("id, workspace_id")
          .eq("provider", "tiktok")
          .eq("external_account_id", externalAccountId)
          .eq("status", "connected")
          .neq("workspace_id", workspace_id)
          .maybeSingle();

        if (conflictRow) {
          return errorPage(
            "This TikTok account is already connected to another Orbit account. To move it here, please disconnect it from that account first.",
          );
        }

        const { error: upErr } = await orbitAdmin.from("integrations").upsert(
          {
            workspace_id,
            provider: "tiktok",
            status: "connected",
            credentials: credentials as any,
            external_account_id: externalAccountId,
            metadata: {
              display_name: displayName,
              avatar_url: avatarUrl ?? null,
              connected_via: "tiktok_oauth",
            } as any,
            last_error: null,
            connected_at: new Date().toISOString(),
          },
          { onConflict: "workspace_id,provider" },
        );

        if (upErr) return errorPage(`Failed to save integration: ${upErr.message}`);

        return new Response(null, {
          status: 302,
          headers: { location: `/settings?tab=integrations&connected=tiktok` },
        });
      },
    },
  },
});
