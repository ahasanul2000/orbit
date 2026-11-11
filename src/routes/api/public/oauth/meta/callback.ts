import { createFileRoute } from "@tanstack/react-router";

function errorPage(message: string, redirectUrl = "/settings?tab=integrations"): Response {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Meta Connection Notice — Orbit</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fafafa; color: #111; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 32rem; width: 100%; text-align: center; padding: 2rem; background: #fff; border: 1px solid #e5e7eb; border-radius: 0.75rem; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); }
      h1 { font-size: 1.25rem; font-weight: 600; margin: 0 0 0.5rem; color: #111; }
      p { color: #4b5563; margin: 0 0 1rem; }
      .err { text-align: left; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 0.75rem; border-radius: 0.375rem; font-family: monospace; font-size: 12px; white-space: pre-wrap; word-break: break-all; max-height: 160px; overflow: auto; margin-bottom: 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a { padding: 0.5rem 1.25rem; border-radius: 0.375rem; font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
      .primary { background: #2563eb; color: #fff; }
      .primary:hover { background: #1d4ed8; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Meta Connection Notice</h1>
      <p>We encountered an issue while finalizing your Meta connection.</p>
      <div class="err">${message.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
      <div class="actions">
        <a class="primary" href="${redirectUrl}">Back to Integrations</a>
      </div>
    </div>
  </body>
</html>`;
  return new Response(html, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

export const Route = createFileRoute("/api/public/oauth/meta/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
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
            discoverAllAccounts,
            autoSubscribe,
          } = await import("@/lib/meta-oauth.server");

          const cfg = await loadMetaAppConfig();
          if (!cfg.configured || !cfg.app_id || !cfg.app_secret) {
            return errorPage("Meta app is not configured on this platform");
          }

          const v = verifyState(state, cfg.app_secret);
          if (!v.ok) return errorPage(v.error);
          const { workspace_id, provider, user_id: connectedBy } = v.payload as {
            workspace_id: string;
            provider: "whatsapp" | "messenger" | "instagram";
            // [ACCOUNTING · Ahasanul] The Orbit user who connected, already in the signed state.
            user_id?: string;
          };

          const baseUrl = process.env.VITE_PUBLIC_WEBHOOK_BASE_URL || process.env.PUBLIC_WEBHOOK_BASE_URL || url.origin;
          const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/public/oauth/meta/callback`;

          const tok = await exchangeCodeForToken({
            appId: cfg.app_id,
            appSecret: cfg.app_secret,
            redirectUri,
            code,
          });

          if (!tok.ok) {
            // If the authorization code has already been consumed (e.g. browser reload / duplicate request / back navigation)
            const isCodeUsed =
              tok.error?.toLowerCase().includes("code has been used") ||
              tok.error?.toLowerCase().includes("authorization code");

            if (isCodeUsed) {
              const { orbitAdmin } = await import("@/integrations/orbit/client.server");
              const { data: existingFb } = await orbitAdmin
                .from("integrations")
                .select("id")
                .eq("workspace_id", workspace_id)
                .eq("provider", "facebook_account")
                .eq("status", "connected")
                .maybeSingle();

              if (existingFb) {
                console.info(
                  `[Meta OAuth Callback] Authorization code was already used and Facebook account is already connected for workspace ${workspace_id}. Redirecting to Settings.`,
                );
                return new Response(null, {
                  status: 302,
                  headers: { location: `/settings?tab=integrations&meta_selector=${provider}` },
                });
              }
            }

            return errorPage(`Token exchange failed: ${tok.error}`);
          }

          const long = await extendToLongLived({
            appId: cfg.app_id,
            appSecret: cfg.app_secret,
            shortLivedToken: tok.access_token,
          });
          const userToken = long.ok ? long.access_token : tok.access_token;

          const { graphGet } = await import("@/lib/meta-oauth.server");
          const meRes = await graphGet(`/me?fields=id,name`, userToken);
          const fbUserId = meRes.ok && meRes.body?.id ? String(meRes.body.id) : "fb_user";
          const fbUserName = meRes.ok && meRes.body?.name ? String(meRes.body.name) : "Facebook User";

          const { orbitAdmin } = await import("@/integrations/orbit/client.server");

          // Save or update the Facebook user account link
          const { error: fbLinkError } = await orbitAdmin.from("integrations").upsert(
            {
              workspace_id,
              provider: "facebook_account",
              status: "connected",
              credentials: {
                user_access_token: userToken,
                app_secret: cfg.app_secret,
              } as any,
              external_account_id: fbUserId,
              metadata: {
                display_name: fbUserName,
                user_name: fbUserName,
                user_id: fbUserId,
              } as any,
              last_error: null,
              connected_at: new Date().toISOString(),
            },
            { onConflict: "workspace_id,provider,external_account_id" },
          );
          if (fbLinkError) {
            console.error("[Meta OAuth Callback] Failed to save Facebook account link:", fbLinkError);
            return errorPage(`Failed to save Facebook connection: ${fbLinkError.message}`);
          }

          // Discover connectable accounts for this provider
          let disc: {
            ok: boolean;
            error?: string;
            accounts: Array<{
              waba_id?: string;
              phone_number_id?: string;
              page_id?: string;
              ig_business_id?: string;
              access_token: string;
              display_name: string;
            }>;
          } = { ok: false, accounts: [] };

          try {
            disc = await discoverAllAccounts(provider, userToken);
          } catch (e: any) {
            console.warn("[Meta OAuth Callback] Account discovery failed:", e?.message || e);
          }

          // For WhatsApp: connect all discovered accounts with a phone_number_id (since user explicitly chose them in OAuth)
          // For Messenger/Instagram: if exactly 1 page was found, auto-connect it as a convenience
          const accountsToAutoConnect =
            provider === "whatsapp"
              ? (disc.accounts || []).filter((a) => Boolean(a.phone_number_id))
              : disc.accounts?.length === 1
                ? [disc.accounts[0]]
                : [];

          if (disc.ok && accountsToAutoConnect.length > 0) {
            for (const acct of accountsToAutoConnect) {
              try {
                const providerToken = acct.access_token ?? userToken;
                const externalId = acct.phone_number_id ?? acct.ig_business_id ?? acct.page_id ?? null;
                if (!externalId) continue;

                // Check if this channel is already connected to another workspace
                const { data: conflictRow } = await orbitAdmin
                  .from("integrations")
                  .select("id, workspace_id")
                  .eq("provider", provider)
                  .eq("external_account_id", externalId)
                  .eq("status", "connected")
                  .neq("workspace_id", workspace_id)
                  .maybeSingle();

                // Also check if this channel is suspended in this workspace
                const { data: existingInteg } = await orbitAdmin
                  .from("integrations")
                  .select("id, status, metadata")
                  .eq("workspace_id", workspace_id)
                  .eq("provider", provider)
                  .eq("external_account_id", externalId)
                  .maybeSingle();

                const isSuspended =
                  existingInteg?.status === "suspended" || (existingInteg?.metadata as any)?.suspended_by_admin === true;

                if (conflictRow) {
                  console.warn(
                    `[Meta OAuth Callback] Skipping auto-connect: ${externalId} is already connected to workspace ${conflictRow.workspace_id}`,
                  );
                  continue;
                }
                if (isSuspended) {
                  console.warn(`[Meta OAuth Callback] Skipping auto-connect: ${externalId} is suspended by administration.`);
                  continue;
                }

                const sub = await autoSubscribe(provider, providerToken, {
                  waba_id: acct.waba_id,
                  page_id: acct.page_id,
                }).catch((subErr) => {
                  console.warn("[Meta OAuth Callback] autoSubscribe notice:", subErr);
                  return { ok: false, error: String(subErr) };
                });

                const credentials: Record<string, unknown> = {
                  access_token: providerToken,
                  app_secret: cfg.app_secret,
                };
                if (acct.waba_id) credentials.waba_id = acct.waba_id;
                if (acct.phone_number_id) credentials.phone_number_id = acct.phone_number_id;
                if (acct.page_id) credentials.page_id = acct.page_id;
                if (acct.ig_business_id) credentials.ig_business_id = acct.ig_business_id;

                const { error: autoIntegErr } = await orbitAdmin.from("integrations").upsert(
                  {
                    workspace_id,
                    provider,
                    status: "connected",
                    credentials: credentials as any,
                    external_account_id: externalId,
                    metadata: {
                      display_name: acct.display_name ?? null,
                      connected_via: "meta_oauth",
                      // [ACCOUNTING · Ahasanul] This Page's automatic AI replies bill to whoever connected it.
                      connected_by: connectedBy ?? null,
                      webhook_subscribed: sub.ok,
                      webhook_error: sub.ok ? null : sub.error,
                    } as any,
                    last_error: null,
                    connected_at: new Date().toISOString(),
                  },
                  { onConflict: "workspace_id,provider,external_account_id" },
                );

                if (autoIntegErr) {
                  console.warn("[Meta OAuth Callback] auto-connect upsert notice:", autoIntegErr);
                } else {
                  // [AGENT-DEFAULTS · Ahasanul] A new workspace's first Page gets a ready AI agent.
                  try {
                    const { setUpFirstAgent } = await import("@/features/agent-defaults/first-agent.server");
                    await setUpFirstAgent({ workspaceId: workspace_id, provider, externalAccountId: externalId, userId: connectedBy });
                  } catch (agentErr) {
                    console.warn("[Meta OAuth Callback] setUpFirstAgent notice:", agentErr);
                  }
                }
              } catch (autoErr) {
                console.warn("[Meta OAuth Callback] auto-connect failed for account:", autoErr);
              }
            }
          }

          return new Response(null, {
            status: 302,
            headers: { location: `/settings?tab=integrations&meta_selector=${provider}` },
          });
        } catch (error: any) {
          console.error("[Meta OAuth Callback Error]", error);
          return errorPage(
            error?.message || "An unexpected error occurred during Meta authentication. Please try connecting again from Settings.",
          );
        }
      },
    },
  },
});
