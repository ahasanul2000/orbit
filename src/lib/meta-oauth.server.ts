// Server-only Meta OAuth helpers. Not imported at module scope from client-reachable files.
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const GRAPH = "https://graph.facebook.com/v21.0";
const FB_OAUTH = "https://www.facebook.com/v21.0/dialog/oauth";

export type Provider = "whatsapp" | "messenger" | "instagram";

function extractSettingValue(val: any): string | null {
  if (!val) return null;
  if (typeof val === "string" && val.trim()) return val.trim();
  if (typeof val === "object" && val.value && typeof val.value === "string") return val.value.trim();
  return null;
}

/** Get Meta app config from platform_settings (super_admin only). Uses service-role client. */
export async function loadMetaAppConfig(): Promise<{
  app_id: string | null;
  app_secret: string | null;
  config_id: string | null;
  configured: boolean;
}> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data } = await orbitAdmin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["meta_app_id", "meta_app_secret", "meta_config_id"]);
  const map = new Map((data ?? []).map((r: any) => [r.key, r.value]));
  const app_id = extractSettingValue(map.get("meta_app_id")) || process.env.META_APP_ID || null;
  const app_secret = extractSettingValue(map.get("meta_app_secret")) || process.env.META_APP_SECRET || null;
  const config_id = extractSettingValue(map.get("meta_config_id")) || process.env.META_CONFIG_ID || null;
  return {
    app_id,
    app_secret,
    config_id,
    configured: !!(app_id && app_secret),
  };
}


/** Platform-wide Meta webhook verify token. Super Admin platform_settings is PRIMARY. */
export async function getMetaWebhookVerifyToken(): Promise<string> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data } = await orbitAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", "meta_webhook_verify_token")
    .maybeSingle();
  const token = extractSettingValue(data?.value);
  if (token) return token;

  if (process.env.META_WEBHOOK_VERIFY_TOKEN && process.env.META_WEBHOOK_VERIFY_TOKEN.trim()) {
    return process.env.META_WEBHOOK_VERIFY_TOKEN.trim();
  }

  const newToken = randomBytes(24).toString("hex");
  const { error } = await orbitAdmin.from("platform_settings").insert({
    key: "meta_webhook_verify_token",
    value: { value: newToken } as any,
    is_secret: false,
  });
  if (error) throw new Error(error.message);
  return newToken;
}

function stateSecret(appSecret: string): string {
  // Derive state signing key from app secret so we don't need a separate env var.
  return appSecret + "|orbit-oauth-state";
}

export function signState(payload: Record<string, unknown>, appSecret: string): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, nonce: randomBytes(8).toString("hex"), t: Date.now() }),
  ).toString("base64url");
  const sig = createHmac("sha256", stateSecret(appSecret)).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyState(state: string, appSecret: string):
  | { ok: true; payload: any }
  | { ok: false; error: string } {
  const [body, sig] = state.split(".");
  if (!body || !sig) return { ok: false, error: "malformed state" };
  const expected = createHmac("sha256", stateSecret(appSecret)).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return { ok: false, error: "state signature mismatch" };
  try {
    if (!timingSafeEqual(a, b)) return { ok: false, error: "state signature mismatch" };
  } catch {
    return { ok: false, error: "state signature mismatch" };
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof payload.t !== "number" || Date.now() - payload.t > 30 * 60_000) {
      return { ok: false, error: "state expired" };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, error: "state parse error" };
  }
}

/** Build the Facebook OAuth authorize URL for the given provider. */
export function buildAuthorizeUrl(opts: {
  appId: string;
  redirectUri: string;
  state: string;
  provider: Provider;
  configId?: string | null;
  /** [ORDERS · Ahasanul] ask for pages_utility_messaging (see below). */
  utilityMessaging?: boolean;
  /** [APP-ROLES] whether caller is a platform admin / app developer with an app role */
  isPlatformAdmin?: boolean;
}): string {
  // Base approved scopes that regular users can authorize without Meta error:
  const scopes: Record<Provider, string[]> = {
    whatsapp: ["whatsapp_business_management", "whatsapp_business_messaging", "business_management"],
    messenger: [
      "pages_messaging",
      "pages_manage_metadata",
      "pages_show_list",
      "business_management",
    ],
    instagram: [
      "instagram_basic",
      "instagram_manage_messages",
      "instagram_manage_comments",
      "pages_manage_metadata",
      "pages_show_list",
      "business_management",
    ],
  };

  // Engagement scopes (read/manage comments):
  // Until Meta approves them for public Advanced Access, request only for Platform Admins (or if explicitly enabled in .env)
  const allowEngagement = opts.isPlatformAdmin
    ? process.env.META_REQUEST_ENGAGEMENT_SCOPES !== "false"
    : process.env.META_REQUEST_ENGAGEMENT_SCOPES === "true";
  if (allowEngagement) {
    if (!scopes.messenger.includes("pages_read_engagement")) {
      scopes.messenger.push("pages_read_engagement");
    }
    if (!scopes.messenger.includes("pages_manage_engagement")) {
      scopes.messenger.push("pages_manage_engagement");
    }
  }

  // [AI-POSTS · Ahasanul] AI Posts publishes through the Page connected here,
  // so one connection covers both the inbox and posting.
  // Until Meta approves pages_manage_posts for public Advanced Access, request only for Platform Admins (or if explicitly enabled in .env).
  const allowPosting = opts.isPlatformAdmin
    ? process.env.META_REQUEST_POSTING_SCOPES !== "false"
    : process.env.META_REQUEST_POSTING_SCOPES === "true";
  if (allowPosting) {
    if (!scopes.messenger.includes("pages_manage_posts")) {
      scopes.messenger.push("pages_manage_posts");
    }
    if (!scopes.instagram.includes("instagram_content_publish")) {
      scopes.instagram.push("instagram_content_publish");
    }
  }

  // [POST-ANALYTICS · Ahasanul] The Analytics tab in AI Posts shows each post's
  // reach and views, which Meta gives with insights permissions.
  // Until Meta approves read_insights for public Advanced Access, request only for Platform Admins (or if explicitly enabled in .env).
  const allowInsights = opts.isPlatformAdmin
    ? process.env.META_REQUEST_INSIGHTS_SCOPES !== "false"
    : process.env.META_REQUEST_INSIGHTS_SCOPES === "true";
  if (allowInsights) {
    if (!scopes.messenger.includes("read_insights")) {
      scopes.messenger.push("read_insights");
    }
    if (!scopes.instagram.includes("instagram_manage_insights")) {
      scopes.instagram.push("instagram_manage_insights");
    }
  }

  // [ORDERS · Ahasanul] Order updates after 24 hours use Meta utility templates,
  // which need pages_utility_messaging. Until Meta approves it for the app it
  // is asked only when the caller says so (the Super Admin, who has a role in
  // the app); set META_REQUEST_UTILITY_SCOPE="true" to ask everyone after approval.
  const allowUtility =
    opts.utilityMessaging ||
    (opts.isPlatformAdmin
      ? process.env.META_REQUEST_UTILITY_SCOPE !== "false"
      : process.env.META_REQUEST_UTILITY_SCOPE === "true");
  if (allowUtility) {
    if (!scopes.messenger.includes("pages_utility_messaging")) {
      scopes.messenger.push("pages_utility_messaging");
    }
  }

  const params = new URLSearchParams({
    client_id: opts.appId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    state: opts.state,
    scope: scopes[opts.provider].join(","),
    auth_type: "rerequest",
  });

  // WhatsApp Embedded Signup uses a Facebook Login for Business configuration_id.
  if (opts.provider === "whatsapp" && opts.configId) {
    params.set("config_id", opts.configId);
    params.set("override_default_response_type", "true");
  }
  return `${FB_OAUTH}?${params.toString()}`;
}

export async function exchangeCodeForToken(opts: {
  appId: string;
  appSecret: string;
  redirectUri: string;
  code: string;
}): Promise<{ ok: true; access_token: string; expires_in?: number } | { ok: false; error: string }> {
  try {
    const url = new URL(`${GRAPH}/oauth/access_token`);
    url.searchParams.set("client_id", opts.appId);
    url.searchParams.set("client_secret", opts.appSecret);
    url.searchParams.set("redirect_uri", opts.redirectUri);
    url.searchParams.set("code", opts.code);
    const res = await fetch(url);
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, access_token: body.access_token, expires_in: body.expires_in };
  } catch (err: any) {
    console.error("[exchangeCodeForToken] Network/fetch error:", err);
    return { ok: false, error: err?.message || "Network error connecting to Facebook" };
  }
}

export async function extendToLongLived(opts: {
  appId: string;
  appSecret: string;
  shortLivedToken: string;
}): Promise<{ ok: true; access_token: string; expires_in?: number } | { ok: false; error: string }> {
  try {
    const url = new URL(`${GRAPH}/oauth/access_token`);
    url.searchParams.set("grant_type", "fb_exchange_token");
    url.searchParams.set("client_id", opts.appId);
    url.searchParams.set("client_secret", opts.appSecret);
    url.searchParams.set("fb_exchange_token", opts.shortLivedToken);
    const res = await fetch(url);
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, access_token: body.access_token, expires_in: body.expires_in };
  } catch (err: any) {
    console.error("[extendToLongLived] Network/fetch error:", err);
    return { ok: false, error: err?.message || "Network error extending token" };
  }
}

export async function graphGet(path: string, accessToken: string) {
  try {
    const res = await fetch(
      `${GRAPH}${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`,
    );
    const body: any = await res.json().catch(() => ({}));
    return { ok: res.ok, body };
  } catch (err: any) {
    console.error("[graphGet] Network/fetch error:", err);
    return { ok: false, body: { error: { message: err?.message || "Network request failed" } } };
  }
}

export async function graphPost(path: string, accessToken: string, payload: unknown) {
  try {
    const res = await fetch(`${GRAPH}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(payload),
    });
    const body: any = await res.json().catch(() => ({}));
    return { ok: res.ok, body };
  } catch (err: any) {
    console.error("[graphPost] Network/fetch error:", err);
    return { ok: false, body: { error: { message: err?.message || "Network request failed" } } };
  }
}

/** After OAuth, discover connectable accounts and pick the first sensible one per provider. */
export async function discoverAccounts(provider: Provider, userToken: string): Promise<{
  ok: boolean;
  error?: string;
  waba_id?: string;
  phone_number_id?: string;
  page_id?: string;
  ig_business_id?: string;
  page_access_token?: string;
  display_name?: string;
}> {
  if (provider === "whatsapp") {
    // /me/businesses -> pick first -> /{business_id}/owned_whatsapp_business_accounts -> pick first -> phone_numbers
    const biz = await graphGet(`/me/businesses?fields=id,name`, userToken);
    if (!biz.ok) return { ok: false, error: biz.body?.error?.message ?? "list businesses failed" };
    const business = biz.body?.data?.[0];
    if (!business) return { ok: false, error: "No Meta Business found on this account" };
    const wabas = await graphGet(
      `/${business.id}/owned_whatsapp_business_accounts?fields=id,name`,
      userToken,
    );
    const waba = wabas.body?.data?.[0];
    if (!waba) return { ok: false, error: "No WhatsApp Business Account found" };
    const phones = await graphGet(
      `/${waba.id}/phone_numbers?fields=id,display_phone_number,verified_name`,
      userToken,
    );
    const phone = phones.body?.data?.[0];
    if (!phone) return { ok: false, error: "No phone number on this WABA" };
    return {
      ok: true,
      waba_id: waba.id,
      phone_number_id: phone.id,
      display_name: phone.verified_name ?? phone.display_phone_number,
    };
  }
  // Messenger/Instagram: fetch pages with page tokens
  const pages = await graphGet(
    `/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}`,
    userToken,
  );
  if (!pages.ok) return { ok: false, error: pages.body?.error?.message ?? "list pages failed" };
  const page = (pages.body?.data ?? [])[0];
  if (!page) return { ok: false, error: "No Facebook Pages found" };
  if (provider === "messenger") {
    return { ok: true, page_id: page.id, page_access_token: page.access_token, display_name: page.name };
  }
  const ig = page.instagram_business_account;
  if (!ig) return { ok: false, error: "Linked Page has no Instagram Business account" };
  return {
    ok: true,
    page_id: page.id,
    ig_business_id: ig.id,
    page_access_token: page.access_token,
    display_name: ig.username ?? page.name,
  };
}

export type DiscoveredAccount = {
  waba_id?: string;
  phone_number_id?: string;
  page_id?: string;
  ig_business_id?: string;
  access_token: string;
  display_name: string;
};

/** After OAuth, discover all connectable accounts / pages for the provider. */
export async function discoverAllAccounts(provider: Provider, userToken: string): Promise<{
  ok: boolean;
  error?: string;
  accounts: DiscoveredAccount[];
}> {
  if (provider === "whatsapp") {
    const wabaIdSet = new Set<string>();

    // 1. Check direct WABAs on user profile
    const meWaba = await graphGet(`/me?fields=whatsapp_business_accounts{id,name}`, userToken);
    if (meWaba.ok && Array.isArray(meWaba.body?.whatsapp_business_accounts?.data)) {
      for (const w of meWaba.body.whatsapp_business_accounts.data) {
        if (w.id) wabaIdSet.add(String(w.id));
      }
    }

    // 2. Check businesses owned & client WABAs
    const biz = await graphGet(`/me/businesses?fields=id,name`, userToken);
    if (biz.ok && Array.isArray(biz.body?.data)) {
      for (const business of biz.body.data) {
        const owned = await graphGet(`/${business.id}/owned_whatsapp_business_accounts?fields=id,name`, userToken);
        if (owned.ok && Array.isArray(owned.body?.data)) {
          for (const w of owned.body.data) {
            if (w.id) wabaIdSet.add(String(w.id));
          }
        }
        const client = await graphGet(`/${business.id}/client_whatsapp_business_accounts?fields=id,name`, userToken);
        if (client.ok && Array.isArray(client.body?.data)) {
          for (const w of client.body.data) {
            if (w.id) wabaIdSet.add(String(w.id));
          }
        }
      }
    }

    const accounts: DiscoveredAccount[] = [];
    for (const wabaId of wabaIdSet) {
      const phones = await graphGet(
        `/${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name`,
        userToken,
      );
      if (phones.ok && Array.isArray(phones.body?.data)) {
        for (const phone of phones.body.data) {
          if (phone.id) {
            accounts.push({
              waba_id: wabaId,
              phone_number_id: String(phone.id),
              access_token: userToken,
              display_name: phone.verified_name ?? phone.display_phone_number ?? "WhatsApp Business",
            });
          }
        }
      }
    }

    if (accounts.length === 0) {
      return { ok: false, error: "No WhatsApp numbers found on this account", accounts: [] };
    }
    return { ok: true, accounts };
  }

  const pages = await graphGet(
    `/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}`,
    userToken,
  );
  if (!pages.ok) return { ok: false, error: pages.body?.error?.message ?? "list pages failed", accounts: [] };
  const rawPages: any[] = pages.body?.data ?? [];
  if (rawPages.length === 0) return { ok: false, error: "No Facebook Pages found", accounts: [] };

  const accounts: DiscoveredAccount[] = [];
  for (const page of rawPages) {
    if (provider === "messenger") {
      accounts.push({
        page_id: page.id,
        access_token: page.access_token ?? userToken,
        display_name: page.name,
      });
    } else if (provider === "instagram") {
      const ig = page.instagram_business_account;
      if (ig) {
        accounts.push({
          page_id: page.id,
          ig_business_id: ig.id,
          access_token: page.access_token ?? userToken,
          display_name: ig.username ?? page.name,
        });
      }
    }
  }

  if (accounts.length === 0) {
    return {
      ok: false,
      error: provider === "instagram" ? "None of your Facebook Pages have a linked Instagram Business account" : "No accounts found",
      accounts: [],
    };
  }

  return { ok: true, accounts };
}

/** Subscribe the app to receive webhooks for the WABA / Page. Best-effort. */
export async function autoSubscribe(
  provider: Provider,
  token: string,
  ids: { waba_id?: string; page_id?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (provider === "whatsapp" && ids.waba_id) {
    const r = await graphPost(`/${ids.waba_id}/subscribed_apps`, token, {});
    return { ok: r.ok, error: r.ok ? undefined : r.body?.error?.message };
  }
  if ((provider === "messenger" || provider === "instagram") && ids.page_id) {
    const defaultFields =
      provider === "messenger"
        ? "messages,messaging_postbacks,message_deliveries,feed"
        : "messages,messaging_postbacks,comments";
    const r = await graphPost(`/${ids.page_id}/subscribed_apps`, token, {
      subscribed_fields: defaultFields,
    });
    // If feed/comments subscription fails (e.g. page lacks engagement permission), gracefully fallback to core messaging fields:
    if (!r.ok && provider === "messenger") {
      const fallback = await graphPost(`/${ids.page_id}/subscribed_apps`, token, {
        subscribed_fields: "messages,messaging_postbacks,message_deliveries",
      });
      if (fallback.ok) return { ok: true };
    }
    if (!r.ok && provider === "instagram") {
      const fallback = await graphPost(`/${ids.page_id}/subscribed_apps`, token, {
        subscribed_fields: "messages,messaging_postbacks",
      });
      if (fallback.ok) return { ok: true };
    }
    return { ok: r.ok, error: r.ok ? undefined : r.body?.error?.message };
  }
  return { ok: false, error: "missing ids for subscribe" };
}
