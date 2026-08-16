import { createFileRoute } from "@tanstack/react-router";

function errorPage(message: string): Response {
  const html = `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
    <h2>Meta connection failed</h2>
    <p style="color:#b91c1c">${message.replace(/</g, "&lt;")}</p>
    <p><a href="/settings">Back to Settings</a></p>
  </body></html>`;
  return new Response(html, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

export const Route = createFileRoute("/api/public/oauth/meta/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const err = url.searchParams.get("error_description") ?? url.searchParams.get("error");
        if (err) return errorPage(err);
        if (!code || !state) return errorPage("Missing code or state");

        const {
          loadMetaAppConfig,
          verifyState,
          exchangeCodeForToken,
          extendToLongLived,
          discoverAccounts,
          autoSubscribe,
        } = await import("@/lib/meta-oauth.server");

        const cfg = await loadMetaAppConfig();
        if (!cfg.configured || !cfg.app_id || !cfg.app_secret) {
          return errorPage("Meta app is not configured on this platform");
        }

        const v = verifyState(state, cfg.app_secret);
        if (!v.ok) return errorPage(v.error);
        const { workspace_id, provider } = v.payload as {
          workspace_id: string;
          provider: "whatsapp" | "messenger" | "instagram";
        };

        const baseUrl = process.env.VITE_PUBLIC_WEBHOOK_BASE_URL || process.env.PUBLIC_WEBHOOK_BASE_URL || url.origin;
        const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/public/oauth/meta/callback`;

        const tok = await exchangeCodeForToken({
          appId: cfg.app_id,
          appSecret: cfg.app_secret,
          redirectUri,
          code,
        });
        if (!tok.ok) return errorPage(`Token exchange failed: ${tok.error}`);

        const long = await extendToLongLived({
          appId: cfg.app_id,
          appSecret: cfg.app_secret,
          shortLivedToken: tok.access_token,
        });
        const userToken = long.ok ? long.access_token : tok.access_token;

        const disc = await discoverAccounts(provider, userToken);
        if (!disc.ok) return errorPage(`Account discovery failed: ${disc.error}`);

        // For Messenger/Instagram we prefer the page access token (long-lived by default).
        const providerToken = disc.page_access_token ?? userToken;

        // Best-effort subscribe to webhooks (won't fail the whole flow).
        const sub = await autoSubscribe(provider, providerToken, {
          waba_id: disc.waba_id,
          page_id: disc.page_id,
        });

        const credentials: Record<string, unknown> = {
          access_token: providerToken,
          app_secret: cfg.app_secret,
        };
        if (disc.waba_id) credentials.waba_id = disc.waba_id;
        if (disc.phone_number_id) credentials.phone_number_id = disc.phone_number_id;
        if (disc.page_id) credentials.page_id = disc.page_id;
        if (disc.ig_business_id) credentials.ig_business_id = disc.ig_business_id;

        const externalId =
          disc.phone_number_id ?? disc.ig_business_id ?? disc.page_id ?? null;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: upErr } = await supabaseAdmin.from("integrations").upsert(
          {
            workspace_id,
            provider,
            status: "connected",
            credentials: credentials as any,
            external_account_id: externalId,
            metadata: {
              display_name: disc.display_name ?? null,
              connected_via: "meta_oauth",
              webhook_subscribed: sub.ok,
              webhook_error: sub.ok ? null : sub.error,
            } as any,
            last_error: null,
            connected_at: new Date().toISOString(),
          },
          { onConflict: "workspace_id,provider" },
        );
        if (upErr) return errorPage(`Save failed: ${upErr.message}`);

        return new Response(null, {
          status: 302,
          headers: { location: `/settings?connected=${provider}` },
        });
      },
    },
  },
});
