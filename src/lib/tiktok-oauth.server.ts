// Server-only TikTok Business Messaging API & OAuth 2.0 helpers.
// Official TikTok for Developers & TikTok Business Messaging API specs.

import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const TIKTOK_OAUTH_AUTH = "https://www.tiktok.com/v2/auth/authorize/";
const TIKTOK_OAUTH_TOKEN = "https://open.tiktokapis.com/v2/oauth/token/";

/** Load platform-wide TikTok App credentials from env or platform_settings table. */
export async function loadTikTokAppConfig(): Promise<{
  client_key: string | null;
  client_secret: string | null;
  configured: boolean;
}> {
  const envKey = process.env.TIKTOK_CLIENT_KEY || process.env.VITE_TIKTOK_CLIENT_KEY || null;
  const envSecret = process.env.TIKTOK_CLIENT_SECRET || process.env.VITE_TIKTOK_CLIENT_SECRET || null;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["tiktok_client_key", "tiktok_client_secret"]);

  const map = new Map((data ?? []).map((r: any) => [r.key, r.value]));
  const dbKey = (map.get("tiktok_client_key") as any)?.value ?? null;
  const dbSecret = (map.get("tiktok_client_secret") as any)?.value ?? null;

  const client_key = envKey || dbKey;
  const client_secret = envSecret || dbSecret;

  return {
    client_key,
    client_secret,
    configured: !!(client_key && client_secret),
  };
}

/** Save platform-wide TikTok App credentials into platform_settings table. */
export async function saveTikTokAppConfig(clientKey: string, clientSecret: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("platform_settings").upsert(
    [
      { key: "tiktok_client_key", value: { value: clientKey } as any, is_secret: false },
      { key: "tiktok_client_secret", value: { value: clientSecret } as any, is_secret: true },
    ],
    { onConflict: "key" },
  );
}

function stateSecret(clientSecret: string): string {
  return clientSecret + "|tiktok-oauth-state";
}

export function signTikTokState(payload: Record<string, unknown>, clientSecret: string): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, nonce: randomBytes(8).toString("hex"), t: Date.now() }),
  ).toString("base64url");
  const sig = createHmac("sha256", stateSecret(clientSecret)).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyTikTokState(
  state: string,
  clientSecret: string,
): { ok: true; payload: any } | { ok: false; error: string } {
  const [body, sig] = state.split(".");
  if (!body || !sig) return { ok: false, error: "Malformed OAuth state" };
  const expected = createHmac("sha256", stateSecret(clientSecret)).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return { ok: false, error: "State signature mismatch" };
  try {
    if (!timingSafeEqual(a, b)) return { ok: false, error: "State signature mismatch" };
  } catch {
    return { ok: false, error: "State signature mismatch" };
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof payload.t !== "number" || Date.now() - payload.t > 30 * 60_000) {
      return { ok: false, error: "OAuth state expired" };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, error: "State parse error" };
  }
}

/** Build TikTok OAuth 2.0 authorization URL using official Business Messaging API scopes. */
export function buildTikTokAuthorizeUrl(opts: {
  clientKey: string;
  redirectUri: string;
  state: string;
}): string {
  const defaultScopes = process.env.TIKTOK_SCOPES || "user.info.basic,user.info.profile,user.info.stats";
  const params = new URLSearchParams({
    client_key: opts.clientKey,
    response_type: "code",
    scope: defaultScopes,
    redirect_uri: opts.redirectUri,
    state: opts.state,
    disable_auto_auth: "1",
  });
  return `${TIKTOK_OAUTH_AUTH}?${params.toString()}`;
}

/** Exchange authorization code for TikTok access token & open_id. */
export async function exchangeTikTokCodeForToken(opts: {
  clientKey: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
}): Promise<{
  ok: true;
  access_token: string;
  open_id?: string;
  refresh_token?: string;
  expires_in?: number;
} | { ok: false; error: string }> {
  try {
    const params = new URLSearchParams({
      client_key: opts.clientKey,
      client_secret: opts.clientSecret,
      code: opts.code,
      grant_type: "authorization_code",
      redirect_uri: opts.redirectUri,
    });

    const res = await fetch(TIKTOK_OAUTH_TOKEN, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cache: "no-cache",
      },
      body: params.toString(),
    });

    const body: any = await res.json().catch(() => ({}));
    if (!res.ok || (body?.error?.code && body?.error?.code !== "ok" && body?.error?.code !== 0)) {
      return { ok: false, error: body?.error?.message ?? body?.message ?? `HTTP ${res.status}` };
    }

    const data = body?.data ?? body;
    const token = data?.access_token;
    if (!token) return { ok: false, error: "No access token returned from TikTok" };

    return {
      ok: true,
      access_token: token,
      open_id: data?.open_id,
      refresh_token: data?.refresh_token,
      expires_in: data?.expires_in,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message ?? "TikTok OAuth token exchange failed" };
  }
}
