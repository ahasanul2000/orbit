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
        if (!tok.ok) return errorPage(`Token exchange failed: ${tok.error}`);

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

        // If only 1 page was found, auto-connect it as a convenience
        if (disc.ok && disc.accounts && disc.accounts.length === 1) {
          const acct = disc.accounts[0];
          const providerToken = acct.access_token ?? userToken;
          const externalId = acct.phone_number_id ?? acct.ig_business_id ?? acct.page_id ?? null;
          if (externalId) {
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
            } else if (isSuspended) {
              console.warn(`[Meta OAuth Callback] Skipping auto-connect: ${externalId} is suspended by administration.`);
            } else {
              const sub = await autoSubscribe(provider, providerToken, {
                waba_id: acct.waba_id,
                page_id: acct.page_id,
              });
              const credentials: Record<string, unknown> = {
                access_token: providerToken,
                app_secret: cfg.app_secret,
              };
              if (acct.waba_id) credentials.waba_id = acct.waba_id;
              if (acct.phone_number_id) credentials.phone_number_id = acct.phone_number_id;
              if (acct.page_id) credentials.page_id = acct.page_id;
              if (acct.ig_business_id) credentials.ig_business_id = acct.ig_business_id;

              await orbitAdmin.from("integrations").upsert(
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
              // [AGENT-DEFAULTS · Ahasanul] A new workspace's first Page gets a ready AI agent.
              const { setUpFirstAgent } = await import("@/features/agent-defaults/first-agent.server");
              await setUpFirstAgent({ workspaceId: workspace_id, provider, externalAccountId: externalId, userId: connectedBy });
            }
          }
        }

        return new Response(null, {
          status: 302,
          headers: { location: `/settings?tab=integrations&meta_selector=${provider}` },
        });
      },
    },
  },
});
