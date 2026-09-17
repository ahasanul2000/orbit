// Server-only helpers for Meta Graph API + webhook processing.
// Never imported at module scope from client-reachable files.

import { createHmac, timingSafeEqual } from "node:crypto";

const GRAPH = "https://graph.facebook.com/v21.0";

export type Provider = "whatsapp" | "messenger" | "instagram";

export type IntegrationCredentials = {
  access_token: string;
  app_secret?: string;
  phone_number_id?: string; // whatsapp
  waba_id?: string; // whatsapp
  page_id?: string; // messenger
  ig_business_id?: string; // instagram
};

export function verifyMetaSignature(rawBody: string, headerValue: string | null, appSecret: string): boolean {
  if (!headerValue || !appSecret) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function graphGet(path: string, accessToken: string): Promise<{ ok: boolean; status: number; body: any }> {
  const res = await fetch(`${GRAPH}${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`);
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

export async function graphPost(path: string, accessToken: string, payload: unknown): Promise<{ ok: boolean; status: number; body: any }> {
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

export async function pingProvider(provider: Provider, creds: IntegrationCredentials): Promise<{ ok: boolean; error?: string; externalId?: string; displayName?: string }> {
  if (!creds.access_token) return { ok: false, error: "access_token is required" };
  if (provider === "whatsapp") {
    if (!creds.phone_number_id) return { ok: false, error: "phone_number_id is required" };
    const r = await graphGet(`/${creds.phone_number_id}?fields=id,display_phone_number,verified_name`, creds.access_token);
    if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
    return { ok: true, externalId: creds.phone_number_id, displayName: r.body.verified_name ?? r.body.display_phone_number };
  }
  if (provider === "messenger") {
    if (!creds.page_id) return { ok: false, error: "page_id is required" };
    const r = await graphGet(`/${creds.page_id}?fields=id,name`, creds.access_token);
    if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
    return { ok: true, externalId: creds.page_id, displayName: r.body.name };
  }
  // instagram
  if (!creds.ig_business_id) return { ok: false, error: "ig_business_id is required" };
  const r = await graphGet(`/${creds.ig_business_id}?fields=id,username,name`, creds.access_token);
  if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
  return { ok: true, externalId: creds.ig_business_id, displayName: r.body.username ?? r.body.name };
}

export type SendMessageOptions = {
  tag?: "HUMAN_AGENT" | "CONFIRMED_EVENT_UPDATE" | "POST_PURCHASE_UPDATE" | "ACCOUNT_UPDATE" | string;
  isAi?: boolean;
};

export async function sendProviderMessage(
  provider: Provider,
  creds: IntegrationCredentials,
  recipient: string,
  text: string,
  options?: SendMessageOptions,
): Promise<{ ok: boolean; externalMessageId?: string; error?: string }> {
  if (provider === "whatsapp") {
    const r = await graphPost(`/${creds.phone_number_id}/messages`, creds.access_token, {
      messaging_product: "whatsapp",
      to: recipient,
      type: "text",
      text: { body: text },
    });
    if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
    return { ok: true, externalMessageId: r.body?.messages?.[0]?.id };
  }

  // STRICT META POLICY: Automated / AI replies MUST NEVER use the HUMAN_AGENT tag.
  // HUMAN_AGENT tag is exclusively restricted to manual replies sent by human agents.
  const isHumanAgent = !options?.isAi && options?.tag === "HUMAN_AGENT";

  if (provider === "messenger") {
    const r = await graphPost(`/${creds.page_id}/messages`, creds.access_token, {
      recipient: { id: recipient },
      message: { text },
      messaging_type: "RESPONSE",
    });

    // ONLY human agent replies may fall back to the 7-day HUMAN_AGENT message tag
    if (!r.ok && isHumanAgent) {
      const errMsg = String(r.body?.error?.message || "");
      const errCode = r.body?.error?.code;
      const isWindowError =
        errCode === 10 ||
        errCode === 2018001 ||
        errMsg.toLowerCase().includes("window") ||
        errMsg.toLowerCase().includes("outside of allowed") ||
        errMsg.toLowerCase().includes("24 hour");

      if (isWindowError) {
        const retry = await graphPost(`/${creds.page_id}/messages`, creds.access_token, {
          recipient: { id: recipient },
          message: { text },
          messaging_type: "MESSAGE_TAG",
          tag: "HUMAN_AGENT",
        });
        if (retry.ok) {
          return { ok: true, externalMessageId: retry.body?.message_id };
        }
      }
    }

    if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
    return { ok: true, externalMessageId: r.body?.message_id };
  }

  // instagram — uses same Send API on the connected Page
  const r = await graphPost(`/${creds.page_id ?? creds.ig_business_id}/messages`, creds.access_token, {
    recipient: { id: recipient },
    message: { text },
  });

  // ONLY human agent replies may fall back to the 7-day HUMAN_AGENT message tag
  if (!r.ok && isHumanAgent) {
    const errMsg = String(r.body?.error?.message || "");
    const errCode = r.body?.error?.code;
    const isWindowError =
      errCode === 10 ||
      errCode === 2018001 ||
      errMsg.toLowerCase().includes("window") ||
      errMsg.toLowerCase().includes("outside of allowed") ||
      errMsg.toLowerCase().includes("24 hour");

    if (isWindowError) {
      const retry = await graphPost(`/${creds.page_id ?? creds.ig_business_id}/messages`, creds.access_token, {
        recipient: { id: recipient },
        message: { text },
        messaging_type: "MESSAGE_TAG",
        tag: "HUMAN_AGENT",
      });
      if (retry.ok) {
        return { ok: true, externalMessageId: retry.body?.message_id };
      }
    }
  }

  if (!r.ok) return { ok: false, error: r.body?.error?.message ?? `HTTP ${r.status}` };
  return { ok: true, externalMessageId: r.body?.message_id };
}
