import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const providerSchema = z.enum(["whatsapp", "messenger", "instagram"]);

/** Called from MetaIntegrationCard. Returns a Facebook authorize URL to redirect the user to. */
export const startMetaOAuth = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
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
      // [ORDERS · Ahasanul] the Super Admin (an app role) connects with the order-update permission
      utilityMessaging: await (
        await import("@/features/users/access.server")
      ).isPlatformAdmin(context.userId),
    });
    return { url };
  });

/** Public check so the UI can hide the OAuth button when not configured. */
export const isMetaOAuthConfigured = createServerFn({ method: "GET" })
  .handler(async () => {
    const { loadMetaAppConfig } = await import("@/lib/meta-oauth.server");
    const cfg = await loadMetaAppConfig();
    return { configured: cfg.configured };
  });

/** Fetch all pages available from the connected Facebook account in this workspace */
export const getDiscoveredMetaPages = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        workspace_id: z.string().uuid(),
        provider: providerSchema,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id, "integrations");
    const { data: fbInteg } = await context.orbit
      .from("integrations")
      .select("id, credentials, metadata")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", "facebook_account")
      .maybeSingle();

    if (!fbInteg || !(fbInteg.credentials as any)?.user_access_token) {
      return { connected: false, userName: null, pages: [] };
    }

    const userToken = (fbInteg.credentials as any).user_access_token;
    const userName = (fbInteg.metadata as any)?.user_name ?? "Facebook User";

    // Check which accounts/pages are currently connected in this workspace
    const { data: connectedRows } = await context.orbit
      .from("integrations")
      .select("id, external_account_id, status")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", data.provider)
      .eq("status", "connected");

    const connectedSet = new Set((connectedRows ?? []).map((r) => r.external_account_id));

    // Check which accounts/pages are already connected in other workspaces
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    const { data: otherConnectedRows } = await orbitAdmin
      .from("integrations")
      .select("external_account_id")
      .eq("provider", data.provider)
      .eq("status", "connected")
      .neq("workspace_id", data.workspace_id);

    const otherConnectedSet = new Set((otherConnectedRows ?? []).map((r: any) => r.external_account_id));

    // [CLAIMED-PAGE · Ahasanul] Whose account a claimed page is in: the Super Admin
    // sees the workspace and owner's email, everyone else the workspace name only.
    const { claimOwners } = await import("@/features/claimed-page/owner.server");
    const { claimLabel } = await import("@/features/claimed-page/owner");
    const owners = await claimOwners(data.provider, data.workspace_id);
    const superAdmin = await access.isPlatformAdmin(context.userId);
    const claimedBy = (id: string | undefined) => (id ? claimLabel(owners.get(id), superAdmin) : null);

    if (data.provider === "whatsapp") {
      const { discoverAllAccounts } = await import("@/lib/meta-oauth.server");
      const res = await discoverAllAccounts("whatsapp", userToken);
      if (!res.ok) {
        return { connected: true, userName, error: res.error ?? "No WhatsApp numbers found", pages: [] };
      }
      const pages = (res.accounts || []).map((a) => {
        const targetId = a.phone_number_id || a.waba_id || "";
        return {
          id: targetId,
          name: a.display_name || "WhatsApp Business",
          category: "WhatsApp Phone Number",
          ig_business_id: null,
          ig_username: null,
          isConnected: targetId ? connectedSet.has(targetId) : false,
          isClaimedByOther: targetId ? otherConnectedSet.has(targetId) : false,
          claimedBy: claimedBy(targetId), // [CLAIMED-PAGE · Ahasanul]
        };
      });
      return { connected: true, userName, pages };
    }

    const { graphGet } = await import("@/lib/meta-oauth.server");
    const pagesRes = await graphGet(
      `/me/accounts?fields=id,name,access_token,category,instagram_business_account{id,username}`,
      userToken,
    );

    if (!pagesRes.ok) {
      return { connected: true, userName, error: pagesRes.body?.error?.message ?? "Failed to fetch pages", pages: [] };
    }

    const rawPages: any[] = pagesRes.body?.data ?? [];
    const pages = rawPages.map((p) => {
      const ig = p.instagram_business_account;
      const targetId = data.provider === "instagram" ? ig?.id : p.id;
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        ig_business_id: ig?.id ?? null,
        ig_username: ig?.username ?? null,
        isConnected: targetId ? connectedSet.has(targetId) : false,
        isClaimedByOther: targetId ? otherConnectedSet.has(targetId) : false,
        claimedBy: claimedBy(targetId), // [CLAIMED-PAGE · Ahasanul]
      };
    });

    return { connected: true, userName, pages };
  });

/** Connect a specific page chosen by the user from their Facebook account */
export const connectSelectedMetaPage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        workspace_id: z.string().uuid(),
        provider: providerSchema,
        page_id: z.string().min(1),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id, "integrations");
    const { data: fbInteg } = await context.orbit
      .from("integrations")
      .select("id, credentials")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", "facebook_account")
      .maybeSingle();

    if (!fbInteg || !(fbInteg.credentials as any)?.user_access_token) {
      throw new Error("Facebook account is not connected. Please click Continue with Facebook first.");
    }

    const userToken = (fbInteg.credentials as any).user_access_token;
    const appSecret = (fbInteg.credentials as any).app_secret;

    const { graphGet, autoSubscribe } = await import("@/lib/meta-oauth.server");

    let pageToken = userToken;
    let externalId = data.page_id;
    let displayName = "Account";
    let wabaId: string | undefined;
    let phoneNumberId: string | undefined;

    if (data.provider === "whatsapp") {
      const { discoverAllAccounts } = await import("@/lib/meta-oauth.server");
      const res = await discoverAllAccounts("whatsapp", userToken);
      const target = (res.accounts || []).find((a) => a.phone_number_id === data.page_id || a.waba_id === data.page_id);
      if (!target || !target.phone_number_id) {
        throw new Error("Could not find the selected WhatsApp phone number under this Facebook account.");
      }
      externalId = target.phone_number_id;
      phoneNumberId = target.phone_number_id;
      wabaId = target.waba_id;
      displayName = target.display_name || "WhatsApp Business";
      pageToken = target.access_token || userToken;
    } else {
      // Fetch this page's details and page-scoped token
      const pageRes = await graphGet(
        `/${data.page_id}?fields=id,name,access_token,instagram_business_account{id,username}`,
        userToken,
      );

      if (!pageRes.ok || !pageRes.body?.id) {
        throw new Error(pageRes.body?.error?.message ?? "Unable to fetch selected page details from Facebook");
      }

      const page = pageRes.body;
      pageToken = page.access_token || userToken;
      externalId = page.id;
      displayName = page.name;

      if (data.provider === "instagram") {
        const ig = page.instagram_business_account;
        if (!ig) {
          throw new Error(`The Facebook Page "${page.name}" does not have a linked Instagram Business account.`);
        }
        externalId = ig.id;
        displayName = ig.username ?? page.name;
      }
    }

    // Subscribe webhook
    const sub = await autoSubscribe(data.provider, pageToken, {
      page_id: data.provider !== "whatsapp" ? data.page_id : undefined,
      waba_id: wabaId,
    });

    const credentials: Record<string, unknown> = {
      access_token: pageToken,
    };
    if (appSecret) credentials.app_secret = appSecret;
    if (data.provider !== "whatsapp") credentials.page_id = data.page_id;
    if (wabaId) credentials.waba_id = wabaId;
    if (phoneNumberId) credentials.phone_number_id = phoneNumberId;

    // Verify whether this page is suspended
    const { data: existingPage } = await context.orbit
      .from("integrations")
      .select("id, status, metadata")
      .eq("workspace_id", data.workspace_id)
      .eq("provider", data.provider)
      .eq("external_account_id", externalId)
      .maybeSingle();

    if (existingPage && (existingPage.status === "suspended" || (existingPage.metadata as any)?.suspended_by_admin === true)) {
      throw new Error(
        "This channel is currently suspended by platform administration. Reconnecting is disabled. Please contact support at support@orbitchatbot.com.",
      );
    }

    // Verify whether this page is already connected to another workspace
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    const { data: conflictPage } = await orbitAdmin
      .from("integrations")
      .select("id, workspace_id")
      .eq("provider", data.provider)
      .eq("external_account_id", externalId)
      .eq("status", "connected")
      .neq("workspace_id", data.workspace_id)
      .maybeSingle();

    if (conflictPage) {
      const channelLabel = data.provider === "instagram" ? "Instagram account" : "Facebook Page";
      throw new Error(
        `This ${channelLabel} is already connected to another Orbit account. To move it here, please disconnect it from that account first.`,
      );
    }

    // Upsert the specific page into integrations
    const { data: row, error } = await context.orbit
      .from("integrations")
      .upsert(
        {
          workspace_id: data.workspace_id,
          provider: data.provider,
          status: "connected",
          credentials: credentials as any,
          external_account_id: externalId,
          metadata: {
            display_name: displayName,
            connected_via: "meta_oauth_page_selector",
            // [ACCOUNTING · Ahasanul] Who pays for this Page's AI replies: whoever first connected it.
            connected_by: (existingPage?.metadata as any)?.connected_by ?? context.userId,
            webhook_subscribed: sub.ok,
            webhook_error: sub.ok ? null : sub.error,
          } as any,
          last_error: null,
          connected_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id,provider,external_account_id" },
      )
      .select("id, provider, status, external_account_id, metadata")
      .single();

    if (error) throw new Error(error.message);

    // [AGENT-DEFAULTS · Ahasanul] A new workspace's first Page gets a ready AI agent.
    if (row?.id) {
      const { setUpFirstAgent } = await import("@/features/agent-defaults/first-agent.server");
      await setUpFirstAgent({
        workspaceId: data.workspace_id,
        provider: data.provider,
        externalAccountId: externalId,
        userId: context.userId,
      });
    }

    if (row?.id) {
      try {
        const { data: matchedContacts } = await context.orbit
          .from("contacts")
          .select("id, custom_fields")
          .eq("workspace_id", data.workspace_id);
        const contactIds = (matchedContacts ?? [])
          .filter((c: any) => {
            const f = (c.custom_fields as any) ?? {};
            return (
              f.page_id === externalId ||
              f.meta_account_id === externalId ||
              f.ig_business_id === externalId
            );
          })
          .map((c: any) => c.id);
        if (contactIds.length > 0) {
          await context.orbit
            .from("conversations")
            .update({ integration_id: row.id })
            .eq("workspace_id", data.workspace_id)
            .eq("channel", data.provider)
            .in("contact_id", contactIds);
        }

        // Trigger immediate background sync for the newly connected page's messages
        const { syncMetaInboxForWorkspace } = await import("./meta-inbox-sync.server");
        void syncMetaInboxForWorkspace(data.workspace_id).catch((err) => {
          console.error("[connectSelectedMetaPage] background sync failed", err);
        });
      } catch (err) {
        console.error("[connectSelectedMetaPage] failed to re-link or sync conversations", err);
      }
    }

    return { ok: true, name: displayName };
  });

/** Unlink the Facebook user account from this workspace */
export const disconnectFacebookUserAccount = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input: unknown) =>
    z.object({ workspace_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspace_id, "integrations");
    // Check if any connected page or profile in this workspace is suspended
    const { data: suspendedRows } = await context.orbit
      .from("integrations")
      .select("id")
      .eq("workspace_id", data.workspace_id)
      .eq("status", "suspended");

    if (suspendedRows && suspendedRows.length > 0) {
      throw new Error(
        "One or more channels connected to this workspace are paused/suspended by platform administration. Disconnecting the Facebook account is locked. Please contact support at support@orbitchatbot.com.",
      );
    }

    const { error } = await context.orbit
      .from("integrations")
      .delete()
      .eq("workspace_id", data.workspace_id)
      .eq("provider", "facebook_account");

    if (error) throw new Error(error.message);
    return { ok: true };
  });
