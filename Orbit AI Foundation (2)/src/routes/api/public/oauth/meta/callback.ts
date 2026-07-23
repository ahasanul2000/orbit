import { createFileRoute } from "@tanstack/react-router";

function errorPage(message: string): Response {
  const html = `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
    <h2>Meta connection failed</h2>
    <p style="color:#b91c1c">${message.replace(/</g, "&lt;")}</p>
    <p><a href="/settings">Back to Settings</a></p>
  </body></html>`;
  return new Response(html, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

function selectPage(opts: {
  provider: string;
  key: string;
  accounts: Array<{ account_key: string; page_id?: string; ig_business_id?: string; display_name?: string }>;
}): Response {
  const rows = opts.accounts
    .map((account, index) => {
      const label = account.display_name ?? account.page_id ?? account.ig_business_id ?? account.account_key;
      const sub = opts.provider === "instagram" ? `IG ID: ${account.ig_business_id}` : `Page ID: ${account.page_id}`;
      return `<label style="display:block;border:1px solid #ddd;border-radius:10px;padding:12px;margin:10px 0;cursor:pointer">
        <input type="radio" name="account" value="${account.account_key.replace(/"/g, "&quot;")}" ${index === 0 ? "checked" : ""} />
        <strong>${String(label).replace(/</g, "&lt;")}</strong><br />
        <small style="color:#666">${String(sub).replace(/</g, "&lt;")}</small>
      </label>`;
    })
    .join("");
  const html = `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:620px;margin:auto">
    <h2>Choose the exact ${opts.provider === "instagram" ? "Instagram" : "Facebook Page"}</h2>
    <p style="color:#555">Orbit will only sync inbox messages from the account you select here.</p>
    <form method="GET" action="/api/public/oauth/meta/select">
      <input type="hidden" name="key" value="${opts.key}" />
      ${rows}
      <button style="background:#2563eb;color:white;border:0;border-radius:8px;padding:10px 16px;font-weight:600" type="submit">Connect selected account</button>
    </form>
  </body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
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
          discoverAccountOptions,
          saveDiscoveredIntegration,
        } = await import("@/lib/meta-oauth.server");
        const { randomBytes } = await import("node:crypto");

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

        const redirectUri = `${url.origin}/api/public/oauth/meta/callback`;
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

        const discovered = await discoverAccountOptions(provider, userToken);
        if (!discovered.ok) return errorPage(`Account discovery failed: ${discovered.error}`);
        if (discovered.accounts.length === 0) return errorPage("No connectable account found");

        if ((provider === "messenger" || provider === "instagram") && discovered.accounts.length > 1) {
          const key = randomBytes(18).toString("hex");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error: pendingErr } = await supabaseAdmin.from("platform_settings").upsert({
            key: `meta_oauth_pending_${key}`,
            value: {
              workspace_id,
              provider,
              user_token: userToken,
              accounts: discovered.accounts,
              created_at: new Date().toISOString(),
            } as any,
            is_secret: true,
          });
          if (pendingErr) return errorPage(`Could not prepare account selection: ${pendingErr.message}`);
          return selectPage({ provider, key, accounts: discovered.accounts });
        }

        const saved = await saveDiscoveredIntegration({
          workspaceId: workspace_id,
          provider,
          userToken,
          appSecret: cfg.app_secret,
          account: discovered.accounts[0],
          connectedVia: "meta_oauth",
        });
        if (!saved.ok) return errorPage(`Save failed: ${saved.error}`);

        return new Response(null, {
          status: 302,
          headers: { location: `/settings?connected=${provider}` },
        });
      },
    },
  },
});
