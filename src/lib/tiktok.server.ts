// Server-only TikTok Business Direct Messages API & OAuth helpers.
// Never imported at module scope from client-reachable code.

import { createHmac, timingSafeEqual } from "node:crypto";

const TIKTOK_GRAPH = "https://open.tiktokapis.com/v2";

export type TikTokCredentials = {
  access_token: string;
  client_secret?: string;
  client_key?: string;
  open_id?: string;
  business_id?: string;
};

/** Verify TikTok HMAC-SHA256 signature for incoming webhooks. */
export function verifyTikTokSignature(
  rawBody: string,
  headerValue: string | null,
  clientSecret: string,
): boolean {
  if (!headerValue || !clientSecret) return false;
  // TikTok signature is passed in X-TikTok-Signature header as hex or sha256=hex
  const cleanHeader = headerValue.replace(/^sha256=/i, "").trim();
  const expected = createHmac("sha256", clientSecret).update(rawBody).digest("hex");
  const a = Buffer.from(cleanHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Validate TikTok access token and enforce TikTok Business Account requirement. */
export async function pingTikTokProvider(creds: TikTokCredentials): Promise<{
  ok: boolean;
  error?: string;
  externalId?: string;
  displayName?: string;
}> {
  if (!creds.access_token) return { ok: false, error: "TikTok access_token is required" };

  try {
    // 1. Fetch user/business info from TikTok Open API v2
    const res = await fetch(
      `${TIKTOK_GRAPH}/user/info/?fields=open_id,union_id,avatar_url,display_name,account_type,is_business_account`,
      {
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          "Content-Type": "application/json",
        },
      },
    );

    const body: any = await res.json().catch(() => ({}));

    if (!res.ok || body?.error?.code !== "ok" && body?.error?.code !== 0 && body?.code !== 0 && body?.error?.message) {
      const errMsg = body?.error?.message ?? body?.message ?? `HTTP ${res.status}`;
      // Fallback check if endpoint returns error code
      if (res.status === 401 || body?.error?.code === "invalid_token") {
        return { ok: false, error: "Invalid or expired TikTok access token" };
      }
    }

    const userData = body?.data?.user ?? body?.data ?? {};
    const accountType = userData?.account_type?.toUpperCase() ?? "";
    const isBusiness = userData?.is_business_account === true || accountType === "BUSINESS";

    // 2. Strict Safety Rule: TikTok Chat Automation requires a Business Account
    // If we have explicit account_type info and it's not Business, reject connection immediately.
    if (accountType && accountType !== "BUSINESS" && userData?.is_business_account === false) {
      return {
        ok: false,
        error:
          "TikTok Business Account required. Personal and Creator accounts do not support direct message chat automation API.",
      };
    }

    const externalId = userData?.open_id ?? creds.open_id ?? creds.business_id ?? "tiktok_account";
    const displayName = userData?.display_name ?? userData?.username ?? `TikTok Business (${externalId.slice(-6)})`;

    return {
      ok: true,
      externalId,
      displayName,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message ?? "Failed to connect with TikTok API" };
  }
}

/** Send outbound Direct Message via TikTok Business Messaging API. */
export async function sendTikTokMessage(
  creds: TikTokCredentials,
  recipientOpenId: string,
  text: string,
): Promise<{ ok: boolean; externalMessageId?: string; error?: string }> {
  if (!creds.access_token) return { ok: false, error: "TikTok access_token missing" };

  try {
    const res = await fetch(`${TIKTOK_GRAPH}/business/message/send/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipient_open_id: recipientOpenId,
        message: {
          text,
        },
      }),
    });

    const body: any = await res.json().catch(() => ({}));
    if (!res.ok || (body?.error?.code && body?.error?.code !== "ok" && body?.error?.code !== 0)) {
      return { ok: false, error: body?.error?.message ?? body?.message ?? `HTTP ${res.status}` };
    }

    const msgId = body?.data?.message_id ?? body?.message_id ?? `tt_${Date.now()}`;
    return { ok: true, externalMessageId: msgId };
  } catch (err: any) {
    return { ok: false, error: err?.message ?? "TikTok send API failed" };
  }
}
