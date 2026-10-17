/**
 * Server-only email dispatcher.
 * Reads platform_settings to pick the active provider and sends via its HTTP API.
 * Supports: resend, sendgrid, mailgun, postmark, brevo, mailtrap, ses.
 * SMTP is NOT supported in the Worker runtime — falls back to enqueue_email.
 */
import { createHmac, randomUUID } from "node:crypto";

/* ---------- Anti-spam helpers ---------- */

/** Wrap bare HTML content in a full HTML5 email document. */
export function wrapInHtmlDocument(bodyHtml: string, subject?: string): string {
  // If it already has a doctype or <html> tag, return as-is
  if (/<!doctype\s+html/i.test(bodyHtml) || /<html[\s>]/i.test(bodyHtml)) return bodyHtml;
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  ${subject ? `<title>${subject.replace(/</g, "&lt;")}</title>` : ""}
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; -webkit-font-smoothing: antialiased; }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f6f6f6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f6f6;">
    <tr>
      <td align="center" style="padding:24px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:32px 24px;">
              ${bodyHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Strip HTML tags to produce a plain-text fallback. */
export function stripHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "  • ")
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Generate a domain-based Message-ID for anti-spam compliance. */
export function generateMessageId(domain = "orbitchatbot.com"): string {
  const id = randomUUID().replace(/-/g, "");
  const ts = Date.now().toString(36);
  return `<${ts}.${id}@${domain}>`;
}

export type ProviderName =
  | "resend" | "sendgrid" | "mailgun" | "postmark"
  | "brevo" | "mailtrap" | "ses" | "smtp";

export interface SendPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  fromEmail: string;
  replyTo?: string;
  headers?: Record<string, string>;
}

export interface SendResult {
  ok: boolean;
  provider: ProviderName | "none";
  messageId?: string | null;
  status?: number;
  error?: string;
}

async function loadPrefix(prefix: string): Promise<Record<string, string>> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data } = await orbitAdmin
    .from("platform_settings")
    .select("key, value")
    .like("key", `${prefix}%`);
  const out: Record<string, string> = {};
  for (const r of data ?? []) {
    const v = (r.value as { value?: unknown } | null)?.value;
    if (typeof v === "string" && v.length) out[(r.key as string).slice(prefix.length)] = v;
  }
  return out;
}

export async function loadActiveProvider(): Promise<ProviderName | null> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data } = await orbitAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", "email_active_provider")
    .maybeSingle();
  const v = (data?.value as { value?: unknown } | null)?.value;
  return (typeof v === "string" ? v : null) as ProviderName | null;
}

export async function loadProviderConfig(p: ProviderName) {
  return loadPrefix(`email_${p}_`);
}

/* ---------- SES SigV4 (fetch-based) ---------- */
async function hmac(key: Uint8Array | string, data: string): Promise<Uint8Array> {
  const k = typeof key === "string" ? new TextEncoder().encode(key) : key;
  const keyBuf = k.buffer.slice(k.byteOffset, k.byteOffset + k.byteLength) as ArrayBuffer;
  const cryptoKey = await crypto.subtle.importKey("raw", keyBuf, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data));
  return new Uint8Array(sig);
}
function hex(u8: Uint8Array): string {
  return Array.from(u8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(s: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return hex(new Uint8Array(h));
}

async function sendViaSes(cfg: Record<string, string>, p: SendPayload): Promise<SendResult> {
  const region = cfg.region || "us-east-1";
  const ak = cfg.access_key_id; const sk = cfg.secret_access_key;
  if (!ak || !sk) return { ok: false, provider: "ses", error: "Missing SES credentials" };
  const host = `email.${region}.amazonaws.com`;
  const from = p.fromName ? `${p.fromName} <${p.fromEmail}>` : p.fromEmail;
  const params = new URLSearchParams();
  params.set("Action", "SendEmail");
  params.set("Source", from);
  params.set("Destination.ToAddresses.member.1", p.to);
  params.set("Message.Subject.Data", p.subject);
  params.set("Message.Body.Html.Data", p.html);
  if (p.text) params.set("Message.Body.Text.Data", p.text);
  if (p.replyTo) params.set("ReplyToAddresses.member.1", p.replyTo);
  const body = params.toString();
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const bodyHash = await sha256Hex(body);
  const canonicalHeaders = `content-type:application/x-www-form-urlencoded\nhost:${host}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-date";
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${bodyHash}`;
  const scope = `${dateStamp}/${region}/ses/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256Hex(canonicalRequest)}`;
  const kDate = await hmac("AWS4" + sk, dateStamp);
  const kRegion = await hmac(kDate, region);
  const kService = await hmac(kRegion, "ses");
  const kSigning = await hmac(kService, "aws4_request");
  const sig = hex(await hmac(kSigning, stringToSign));
  const auth = `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
  const r = await fetch(`https://${host}/`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", host, "x-amz-date": amzDate, Authorization: auth },
    body,
  });
  const txt = await r.text();
  if (!r.ok) return { ok: false, provider: "ses", status: r.status, error: txt.slice(0, 400) };
  const idMatch = txt.match(/<MessageId>([^<]+)<\/MessageId>/);
  return { ok: true, provider: "ses", messageId: idMatch?.[1] ?? null, status: r.status };
}

/* ---------- Main dispatcher ---------- */
export async function sendEmailViaActiveProvider(
  payload: SendPayload,
  opts?: { providerOverride?: ProviderName | null },
): Promise<SendResult> {
  const provider = opts?.providerOverride ?? (await loadActiveProvider());
  if (!provider) return { ok: false, provider: "none", error: "No active provider configured" };
  const cfg = await loadProviderConfig(provider);
  const from = payload.fromEmail;
  const fromName = payload.fromName ?? "";
  const fromLine = fromName ? `${fromName} <${from}>` : from;

  // Anti-spam: wrap HTML, ensure text fallback, inject required headers
  payload.html = wrapInHtmlDocument(payload.html, payload.subject);
  if (!payload.text) payload.text = stripHtmlToText(payload.html);
  const msgId = generateMessageId(from.split("@")[1] || "orbitchatbot.com");
  payload.headers = {
    "Message-ID": msgId,
    "MIME-Version": "1.0",
    "X-Mailer": "Orbit Chatbot (https://orbitchatbot.com)",
    ...payload.headers,
  };

  try {
    switch (provider) {
      case "resend": {
        if (!cfg.api_key) return { ok: false, provider, error: "Missing api_key" };
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.api_key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: fromLine, to: [payload.to], subject: payload.subject, html: payload.html, text: payload.text, reply_to: payload.replyTo, headers: payload.headers }),
        });
        const body = await r.text();
        if (!r.ok) return { ok: false, provider, status: r.status, error: body.slice(0, 400) };
        return { ok: true, provider, status: r.status, messageId: (() => { try { return JSON.parse(body).id; } catch { return null; } })() };
      }
      case "sendgrid": {
        if (!cfg.api_key) return { ok: false, provider, error: "Missing api_key" };
        const r = await fetch("https://api.sendgrid.com/v3/mail/send", {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.api_key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: payload.to }], headers: payload.headers }],
            from: { email: from, name: fromName || undefined },
            reply_to: payload.replyTo ? { email: payload.replyTo } : undefined,
            subject: payload.subject,
            content: [
              ...(payload.text ? [{ type: "text/plain", value: payload.text }] : []),
              { type: "text/html", value: payload.html },
            ],
          }),
        });
        if (!r.ok) return { ok: false, provider, status: r.status, error: (await r.text()).slice(0, 400) };
        return { ok: true, provider, status: r.status, messageId: r.headers.get("x-message-id") };
      }
      case "mailgun": {
        if (!cfg.api_key || !cfg.domain) return { ok: false, provider, error: "Missing api_key or domain" };
        const base = (cfg.region || "us").toLowerCase().startsWith("eu") ? "https://api.eu.mailgun.net" : "https://api.mailgun.net";
        const form = new URLSearchParams();
        form.set("from", fromLine); form.set("to", payload.to);
        form.set("subject", payload.subject); form.set("html", payload.html);
        if (payload.text) form.set("text", payload.text);
        if (payload.replyTo) form.set("h:Reply-To", payload.replyTo);
        for (const [k, v] of Object.entries(payload.headers ?? {})) form.set(`h:${k}`, v);
        const r = await fetch(`${base}/v3/${encodeURIComponent(cfg.domain)}/messages`, {
          method: "POST",
          headers: { Authorization: `Basic ${btoa(`api:${cfg.api_key}`)}` },
          body: form,
        });
        const body = await r.text();
        if (!r.ok) return { ok: false, provider, status: r.status, error: body.slice(0, 400) };
        return { ok: true, provider, status: r.status, messageId: (() => { try { return JSON.parse(body).id; } catch { return null; } })() };
      }
      case "postmark": {
        if (!cfg.server_token) return { ok: false, provider, error: "Missing server_token" };
        const r = await fetch("https://api.postmarkapp.com/email", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json", "X-Postmark-Server-Token": cfg.server_token },
          body: JSON.stringify({
            From: fromLine, To: payload.to, Subject: payload.subject,
            TextBody: payload.text, HtmlBody: payload.html, ReplyTo: payload.replyTo,
            MessageStream: cfg.message_stream || "broadcast",
            Headers: Object.entries(payload.headers ?? {}).map(([Name, Value]) => ({ Name, Value })),
          }),
        });
        const body = await r.text();
        if (!r.ok) return { ok: false, provider, status: r.status, error: body.slice(0, 400) };
        return { ok: true, provider, status: r.status, messageId: (() => { try { return JSON.parse(body).MessageID; } catch { return null; } })() };
      }
      case "brevo": {
        if (!cfg.api_key) return { ok: false, provider, error: "Missing api_key" };
        const r = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": cfg.api_key, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            sender: { email: from, name: fromName || undefined },
            to: [{ email: payload.to }],
            subject: payload.subject, htmlContent: payload.html, textContent: payload.text,
            replyTo: payload.replyTo ? { email: payload.replyTo } : undefined,
            headers: payload.headers,
          }),
        });
        const body = await r.text();
        if (!r.ok) return { ok: false, provider, status: r.status, error: body.slice(0, 400) };
        return { ok: true, provider, status: r.status, messageId: (() => { try { return JSON.parse(body).messageId; } catch { return null; } })() };
      }
      case "mailtrap": {
        if (!cfg.api_token) return { ok: false, provider, error: "Missing api_token" };
        const url = cfg.inbox_id
          ? `https://sandbox.api.mailtrap.io/api/send/${encodeURIComponent(cfg.inbox_id)}`
          : "https://send.api.mailtrap.io/api/send";
        const r = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.api_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: { email: from, name: fromName || undefined },
            to: [{ email: payload.to }],
            subject: payload.subject, text: payload.text, html: payload.html,
            headers: payload.headers,
          }),
        });
        const body = await r.text();
        if (!r.ok) return { ok: false, provider, status: r.status, error: body.slice(0, 400) };
        return { ok: true, provider, status: r.status };
      }
      case "ses":
        return sendViaSes(cfg, payload);
      case "smtp": {
        const nodemailer = (await import("nodemailer")).default;
        const host = cfg.host || (process.platform === "linux" ? "127.0.0.1" : (process.env.SMTP_HOST || "66.29.143.196"));
        const port = Number(cfg.port || (process.platform === "linux" ? 25 : (process.env.SMTP_PORT || 25)));
        const secure = cfg.secure === "ssl" || port === 465;
        const auth = (cfg.username && cfg.password) ? { user: cfg.username, pass: cfg.password } : undefined;

        const transporter = nodemailer.createTransport({
          host,
          port,
          secure,
          ...(auth ? { auth } : {}),
          tls: { rejectUnauthorized: false },
        });

        const info = await transporter.sendMail({
          from: fromLine,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
          headers: payload.headers,
          ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
        });

        return { ok: true, provider: "smtp", messageId: info.messageId };
      }
    }
  } catch (e) {
    return { ok: false, provider, error: (e as Error).message };
  }
}

/* ---------- Tracking / unsubscribe helpers ---------- */
export function signTrack(campaignId: string, recipientId: string): string {
  const secret = process.env.APP_SIGNING_SECRET ?? "orbit-fallback-secret-change-me";
  return createHmac("sha256", secret).update(`${campaignId}.${recipientId}`).digest("hex").slice(0, 20);
}
export function signUnsub(workspaceId: string, email: string): string {
  const secret = process.env.APP_SIGNING_SECRET ?? "orbit-fallback-secret-change-me";
  return createHmac("sha256", secret).update(`u.${workspaceId}.${email.toLowerCase()}`).digest("hex").slice(0, 24);
}

export interface RenderContext {
  baseUrl: string;
  campaignId: string;
  recipientId: string;
  recipientEmail: string;
  workspaceId: string;
  unsubFooterHtml?: string | null;
}

export function renderTrackedHtml(html: string, ctx: RenderContext): string {
  const sig = signTrack(ctx.campaignId, ctx.recipientId);
  const usig = signUnsub(ctx.workspaceId, ctx.recipientEmail);
  const unsubUrl = `${ctx.baseUrl}/api/public/unsubscribe/${ctx.workspaceId}/${encodeURIComponent(ctx.recipientEmail)}/${usig}`;
  const pixel = `<img src="${ctx.baseUrl}/api/public/campaigns/track/o/${ctx.campaignId}/${ctx.recipientId}/${sig}" width="1" height="1" alt="" style="display:none" />`;

  // Rewrite <a href="..."> for click tracking (skip mailto:, tel:, and unsubscribe url)
  let out = html.replace(/<a\s+([^>]*?)href=(["'])(https?:\/\/[^"']+)\2([^>]*)>/gi, (_m, pre, q, url, post) => {
    if (url.startsWith(ctx.baseUrl + "/api/public/")) return `<a ${pre}href=${q}${url}${q}${post}>`;
    const tracked = `${ctx.baseUrl}/api/public/campaigns/track/c/${ctx.campaignId}/${ctx.recipientId}/${sig}?u=${encodeURIComponent(url)}`;
    return `<a ${pre}href=${q}${tracked}${q}${post}>`;
  });

  // Replace {{unsubscribe_url}} placeholder if present, otherwise append footer
  if (out.includes("{{unsubscribe_url}}")) {
    out = out.replaceAll("{{unsubscribe_url}}", unsubUrl);
  } else {
    const footer = (ctx.unsubFooterHtml ?? "").includes("{{unsubscribe_url}}")
      ? ctx.unsubFooterHtml!.replaceAll("{{unsubscribe_url}}", unsubUrl)
      : `<div style="margin-top:32px;padding-top:20px;border-top:1px solid #e0e0e0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#999999;line-height:1.5;text-align:center;">
<p style="margin:0 0 8px 0;">You received this email because you are subscribed to updates.</p>
<p style="margin:0;"><a href="${unsubUrl}" style="color:#999999;text-decoration:underline;">Unsubscribe</a> from these emails.</p>
<p style="margin:8px 0 0 0;font-size:11px;color:#bbbbbb;">Sent by Orbit Chatbot &middot; orbitchatbot.com</p>
</div>`;
    out = out + footer;
  }
  return out + pixel;
}

export function listUnsubHeaders(unsubUrl: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
