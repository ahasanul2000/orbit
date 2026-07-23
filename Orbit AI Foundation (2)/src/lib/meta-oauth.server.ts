// Server-only Meta OAuth helpers. Not imported at module scope from client-reachable files.
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const GRAPH = "https://graph.facebook.com/v21.0";
const FB_OAUTH = "https://www.facebook.com/v21.0/dialog/oauth";

export type Provider = "whatsapp" | "messenger" | "instagram";

export type DiscoveredMetaAccount = {
  account_key: string;
  page_id?: string;
  page_access_token?: string;
  ig_business_id?: string;
  waba_id?: string;
  phone_number_id?: string;
  display_name?: string;
};

/** Get Meta app config from platform_settings (super_admin only). Uses service-role client. */
export async function loadMetaAppConfig(): Promise<{
  app_id: string | null;
  app_secret: string | null;
  config_id: string | null;
  configured: boolean;
}> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["meta_app_id", "meta_app_secret", "meta_config_id"]);
  const map = new Map((data ?? []).map((r: any) => [r.key, r.value]));
  const app_id = (map.get("meta_app_id") as any)?.value ?? null;
  const app_secret = (map.get("meta_app_secret") as any)?.value ?? null;
  const config_id = (map.get("meta_config_id") as any)?.value ?? null;
  return {
    app_id,
    app_secret,
    config_id,
    configured: !!(app_id && app_secret),
  };
}

/** Platform-wide Meta webhook verify token. Auto-creates a random token if missing. */
export async function getMetaWebhookVerifyToken(): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", "meta_webhook_verify_token")
    .maybeSingle();
  const token = (data?.value as any)?.value;
  if (token) return token;
  const newToken = randomBytes(24).toString("hex");
  const { error } = await supabaseAdmin.from("platform_settings").insert({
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
}): string {
  const scopes: Record<Provider, string[]> = {
    whatsapp: ["whatsapp_business_management", "whatsapp_business_messaging", "business_management"],
    messenger: ["pages_messaging", "pages_manage_metadata", "pages_show_list", "business_management"],
    instagram: [
      "instagram_basic",
      "instagram_manage_messages",
      "pages_manage_metadata",
      "pages_show_list",
      "business_management",
    ],
  };

  const params = new URLSearchParams({
    client_id: opts.appId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    state: opts.state,
    scope: scopes[opts.provider].join(","),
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
  const url = new URL(`${GRAPH}/oauth/access_token`);
  url.searchParams.set("client_id", opts.appId);
  url.searchParams.set("client_secret", opts.appSecret);
  url.searchParams.set("redirect_uri", opts.redirectUri);
  url.searchParams.set("code", opts.code);
  const res = await fetch(url);
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` };
  return { ok: true, access_token: body.access_token, expires_in: body.expires_in };
}

export async function extendToLongLived(opts: {
  appId: string;
  appSecret: string;
  shortLivedToken: string;
}): Promise<{ ok: true; access_token: string; expires_in?: number } | { ok: false; error: string }> {
  const url = new URL(`${GRAPH}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", opts.appId);
  url.searchParams.set("client_secret", opts.appSecret);
  url.searchParams.set("fb_exchange_token", opts.shortLivedToken);
  const res = await fetch(url);
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` };
  return { ok: true, access_token: body.access_token, expires_in: body.expires_in };
}

async function graphGet(path: string, accessToken: string) {
  const res = await fetch(
    `${GRAPH}${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`,
  );
  const body: any = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

async function graphPost(path: string, accessToken: string, payload: unknown) {
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(payload),
  });
  const body: any = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

async function graphPostForm(path: string, accessToken: string, params: Record<string, string> = {}) {
  const body = new URLSearchParams({ access_token: accessToken, ...params });
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const text = await res.text();
  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

function metaError(body: any, status?: number): string {
  const err = body?.error;
  const parts = [
    err?.message ?? body?.raw ?? (status ? `HTTP ${status}` : "Meta request failed"),
    err?.code ? `code ${err.code}` : null,
    err?.error_subcode ? `subcode ${err.error_subcode}` : null,
    err?.fbtrace_id ? `trace ${err.fbtrace_id}` : null,
  ].filter(Boolean);
  return parts.join(" · ");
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
  const discovered = await discoverAccountOptions(provider, userToken);
  if (!discovered.ok) return { ok: false, error: discovered.error };
  const account = discovered.accounts[0];
  if (!account) return { ok: false, error: `No ${provider} account found` };
  return { ok: true, ...account };
}

/** After OAuth, discover every connectable account so users can choose the exact Page. */
export async function discoverAccountOptions(provider: Provider, userToken: string): Promise<{
  ok: boolean;
  error?: string;
  accounts: DiscoveredMetaAccount[];
}> {
  if (provider === "whatsapp") {
    // /me/businesses -> pick first -> /{business_id}/owned_whatsapp_business_accounts -> pick first -> phone_numbers
    const biz = await graphGet(`/me/businesses?fields=id,name`, userToken);
    if (!biz.ok) return { ok: false, error: biz.body?.error?.message ?? "list businesses failed", accounts: [] };
    const business = biz.body?.data?.[0];
    if (!business) return { ok: false, error: "No Meta Business found on this account", accounts: [] };
    const wabas = await graphGet(
      `/${business.id}/owned_whatsapp_business_accounts?fields=id,name`,
      userToken,
    );
    const waba = wabas.body?.data?.[0];
    if (!waba) return { ok: false, error: "No WhatsApp Business Account found", accounts: [] };
    const phones = await graphGet(
      `/${waba.id}/phone_numbers?fields=id,display_phone_number,verified_name`,
      userToken,
    );
    const phone = phones.body?.data?.[0];
    if (!phone) return { ok: false, error: "No phone number on this WABA", accounts: [] };
    return {
      ok: true,
      accounts: [{
      account_key: phone.id,
      waba_id: waba.id,
      phone_number_id: phone.id,
      display_name: phone.verified_name ?? phone.display_phone_number,
    }],
    };
  }
  // Messenger/Instagram: fetch pages with page tokens
  const pages = await graphGet(
    `/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}`,
    userToken,
  );
  if (!pages.ok) return { ok: false, error: pages.body?.error?.message ?? "list pages failed", accounts: [] };
  const pageRows = Array.isArray(pages.body?.data) ? pages.body.data : [];
  if (pageRows.length === 0) return { ok: false, error: "No Facebook Pages found", accounts: [] };
  if (provider === "messenger") {
    return {
      ok: true,
      accounts: pageRows
        .filter((page: any) => page?.id && page?.access_token)
        .map((page: any) => ({
          account_key: String(page.id),
          page_id: String(page.id),
          page_access_token: page.access_token,
          display_name: page.name,
        })),
    };
  }
  const accounts = pageRows
    .filter((page: any) => page?.id && page?.access_token && page?.instagram_business_account?.id)
    .map((page: any) => ({
      account_key: String(page.instagram_business_account.id),
      page_id: String(page.id),
      ig_business_id: String(page.instagram_business_account.id),
      page_access_token: page.access_token,
      display_name: page.instagram_business_account.username ?? page.name,
    }));
  if (accounts.length === 0) return { ok: false, error: "No linked Instagram Business accounts found", accounts: [] };
  return {
    ok: true,
    accounts,
  };
}

export async function saveDiscoveredIntegration(opts: {
  workspaceId: string;
  provider: Provider;
  userToken: string;
  appSecret: string;
  account: DiscoveredMetaAccount;
  connectedVia: string;
}): Promise<{ ok: boolean; error?: string }> {
  const providerToken = opts.account.page_access_token ?? opts.userToken;
  const externalId = opts.account.phone_number_id ?? opts.account.ig_business_id ?? opts.account.page_id ?? null;
  if (!externalId) return { ok: false, error: "Selected account is missing its Meta ID" };

  const sub = await autoSubscribe(opts.provider, providerToken, {
    waba_id: opts.account.waba_id,
    page_id: opts.account.page_id,
  });

  const credentials: Record<string, unknown> = {
    access_token: providerToken,
    app_secret: opts.appSecret,
  };
  if (opts.account.waba_id) credentials.waba_id = opts.account.waba_id;
  if (opts.account.phone_number_id) credentials.phone_number_id = opts.account.phone_number_id;
  if (opts.account.page_id) credentials.page_id = opts.account.page_id;
  if (opts.account.ig_business_id) credentials.ig_business_id = opts.account.ig_business_id;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing } = await supabaseAdmin
    .from("integrations")
    .select("id, external_account_id")
    .eq("workspace_id", opts.workspaceId)
    .eq("provider", opts.provider)
    .maybeSingle();

  if (existing?.id && existing.external_account_id && existing.external_account_id !== externalId) {
    const { data: oldConversations } = await supabaseAdmin
      .from("conversations")
      .select("id")
      .eq("workspace_id", opts.workspaceId)
      .eq("channel", opts.provider)
      .eq("integration_id", existing.id);
    const oldIds = (oldConversations ?? []).map((row: any) => row.id).filter(Boolean);
    if (oldIds.length > 0) {
      await supabaseAdmin.from("messages").delete().in("conversation_id", oldIds);
      await supabaseAdmin.from("conversations").delete().in("id", oldIds);
    }
  }

  const { error: upErr } = await supabaseAdmin.from("integrations").upsert(
    {
      workspace_id: opts.workspaceId,
      provider: opts.provider,
      status: "connected",
      credentials: credentials as any,
      external_account_id: externalId,
      metadata: {
        display_name: opts.account.display_name ?? null,
        connected_via: opts.connectedVia,
        selected_account_id: externalId,
        webhook_subscribed: sub.ok,
        webhook_error: sub.ok ? null : sub.error,
        webhook_subscribe_checked_at: new Date().toISOString(),
      } as any,
      last_error: sub.ok ? null : `Webhook auto-subscribe failed: ${sub.error}`,
      connected_at: new Date().toISOString(),
    },
    { onConflict: "workspace_id,provider" },
  );
  if (upErr) return { ok: false, error: upErr.message };
  return { ok: true };
}

/** Subscribe the app to receive webhooks for the WABA / Page. Best-effort. */
export async function autoSubscribe(
  provider: Provider,
  token: string,
  ids: { waba_id?: string; page_id?: string },
): Promise<{ ok: boolean; error?: string; status?: number }> {
  if (!token) return { ok: false, error: "missing access token" };
  if (provider === "whatsapp" && ids.waba_id) {
    const r = await graphPostForm(`/${ids.waba_id}/subscribed_apps`, token);
    return { ok: r.ok, status: r.status, error: r.ok ? undefined : metaError(r.body, r.status) };
  }
  if ((provider === "messenger" || provider === "instagram") && ids.page_id) {
    const r = await graphPostForm(`/${ids.page_id}/subscribed_apps`, token, {
      subscribed_fields:
        provider === "messenger"
          ? "messages,messaging_postbacks,message_deliveries"
          : "messages,messaging_postbacks",
    });
    return { ok: r.ok, status: r.status, error: r.ok ? undefined : metaError(r.body, r.status) };
  }
  return { ok: false, error: "missing ids for subscribe" };
}
