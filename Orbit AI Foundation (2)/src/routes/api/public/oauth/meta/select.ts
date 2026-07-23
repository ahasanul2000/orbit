import { createFileRoute } from "@tanstack/react-router";

function errorPage(message: string): Response {
  const html = `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
    <h2>Meta connection failed</h2>
    <p style="color:#b91c1c">${message.replace(/</g, "&lt;")}</p>
    <p><a href="/settings">Back to Settings</a></p>
  </body></html>`;
  return new Response(html, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

export const Route = createFileRoute("/api/public/oauth/meta/select")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const key = url.searchParams.get("key") ?? "";
        const accountKey = url.searchParams.get("account") ?? "";
        if (!key || !accountKey) return errorPage("Missing selected account");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("platform_settings")
          .select("value")
          .eq("key", `meta_oauth_pending_${key}`)
          .maybeSingle();
        if (error) return errorPage(error.message);
        const pending = data?.value as any;
        if (!pending) return errorPage("This account selection link has expired. Please connect again.");

        const createdAt = Date.parse(pending.created_at ?? "");
        if (!Number.isFinite(createdAt) || Date.now() - createdAt > 30 * 60_000) {
          await supabaseAdmin.from("platform_settings").delete().eq("key", `meta_oauth_pending_${key}`);
          return errorPage("This account selection link has expired. Please connect again.");
        }

        const account = (Array.isArray(pending.accounts) ? pending.accounts : []).find(
          (item: any) => String(item.account_key) === accountKey,
        );
        if (!account) return errorPage("Selected account was not found");

        const { loadMetaAppConfig, saveDiscoveredIntegration } = await import("@/lib/meta-oauth.server");
        const cfg = await loadMetaAppConfig();
        if (!cfg.app_secret) return errorPage("Meta app is not configured on this platform");

        const saved = await saveDiscoveredIntegration({
          workspaceId: pending.workspace_id,
          provider: pending.provider,
          userToken: pending.user_token,
          appSecret: cfg.app_secret,
          account,
          connectedVia: "meta_oauth_selected_page",
        });
        await supabaseAdmin.from("platform_settings").delete().eq("key", `meta_oauth_pending_${key}`);
        if (!saved.ok) return errorPage(`Save failed: ${saved.error}`);

        return new Response(null, {
          status: 302,
          headers: { location: `/settings?connected=${pending.provider}` },
        });
      },
    },
  },
});