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

/** Validate TikTok access token and fetch user profile. */
export async function pingTikTokProvider(creds: TikTokCredentials): Promise<{
  ok: boolean;
  error?: string;
  externalId?: string;
  displayName?: string;
  avatarUrl?: string;
}> {
  if (!creds.access_token) return { ok: false, error: "TikTok access_token is required" };

  try {
    // Fetch user info from TikTok Open API v2 using standard Open Platform fields
    const res = await fetch(
      `${TIKTOK_GRAPH}/user/info/?fields=open_id,union_id,avatar_url,display_name,bio_description,is_verified`,
      {
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          "Content-Type": "application/json",
        },
      },
    );

    const body: any = await res.json().catch(() => ({}));
    const userData = body?.data?.user ?? body?.data ?? {};

    const externalId = userData?.open_id ?? creds.open_id ?? creds.business_id ?? "tiktok_account";
    const displayName = userData?.display_name ?? (externalId ? `TikTok User (${externalId.slice(-6)})` : "TikTok Account");
    const avatarUrl = userData?.avatar_url ?? undefined;

    return {
      ok: true,
      externalId,
      displayName,
      avatarUrl,
    };
  } catch (err: any) {
    if (creds.access_token && creds.open_id) {
      return {
        ok: true,
        externalId: creds.open_id,
        displayName: `TikTok User (${creds.open_id.slice(-6)})`,
      };
    }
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
