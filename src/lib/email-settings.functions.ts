import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

const updateInput = z.object({
  workspaceId: z.string().uuid(),
  provider: z.enum(["orbit", "resend", "sendgrid", "mailgun", "ses", "smtp"]).default("smtp"),
  from_name: z.string().max(120).optional().nullable(),
  from_email: z.string().email().max(200).optional().nullable(),
  domain: z
    .string()
    .max(253)
    .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i, "invalid domain")
    .optional()
    .nullable(),
  reply_to: z.string().email().max(200).optional().nullable(),
});

async function assertMember(orbit: any, workspaceId: string, userId: string) {
  const { data, error } = await orbit
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!data && (await (await import("@/features/users/access.server")).isPlatformAdmin(userId)))
    return "owner";
  if (!data) throw new Error("Not a workspace member");
  return data.role as string;
}

export const getEmailSettings = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .inputValidator((d) => wsInput.parse(d))
  .handler(async ({ data, context }) => {
    const { orbit, userId } = context as any;
    await assertMember(orbit, data.workspaceId, userId);
    const { data: row, error } = await orbit
      .from("email_settings")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateEmailSettings = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d) => updateInput.parse(d))
  .handler(async ({ data, context }) => {
    const { orbit, userId } = context as any;
    const role = await assertMember(orbit, data.workspaceId, userId);
    if (role !== "owner" && role !== "admin") throw new Error("Insufficient permissions");

    const payload = {
      workspace_id: data.workspaceId,
      provider: data.provider,
      from_name: data.from_name ?? null,
      from_email: data.from_email ?? null,
      domain: data.domain ?? (data.from_email ? data.from_email.split("@")[1] : null),
      reply_to: data.reply_to ?? null,
      // reset verification whenever fields change
      verified: false,
      spf_ok: false,
      dkim_ok: false,
      mx_ok: false,
      verified_at: null,
    };

    const { data: row, error } = await orbit
      .from("email_settings")
      .upsert(payload, { onConflict: "workspace_id" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const verifyEmailDomain = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d) => wsInput.parse(d))
  .handler(async ({ data, context }) => {
    const { orbit, userId } = context as any;
    await assertMember(orbit, data.workspaceId, userId);

    const { data: current, error: cErr } = await orbit
      .from("email_settings")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!current?.domain) {
      return {
        verified: false,
        spf_ok: false,
        dkim_ok: false,
        mx_ok: false,
        last_check_error: "No domain configured — save a sending domain first.",
        last_checked_at: new Date().toISOString(),
        verified_at: null,
        domain: null,
      };
    }

    const domain: string = current.domain;

    // Use Cloudflare DNS-over-HTTPS (Workers-compatible; no Node dns module needed)
    async function dohQuery(name: string, type: string) {
      const r = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
        { headers: { accept: "application/dns-json" } },
      );
      if (!r.ok) return null;
      return (await r.json()) as { Status: number; Answer?: { data: string; type: number }[] };
    }

    let spf_ok = false;
    let dkim_ok = false;
    let mx_ok = false;
    let dmarc_ok = false;
    let matched_selector: string | null = null;
    let last_check_error: string | null = null;

    try {
      const mx = await dohQuery(domain, "MX");
      mx_ok = !!mx?.Answer && mx.Answer.length > 0;

      const txt = await dohQuery(domain, "TXT");
      const spfRecords = (txt?.Answer ?? [])
        .map((a) => a.data.replace(/^"|"$/g, "").toLowerCase())
        .filter((s) => s.includes("v=spf1"));
      spf_ok = spfRecords.length > 0;

      // DMARC lives at _dmarc.<domain>
      const dmarc = await dohQuery(`_dmarc.${domain}`, "TXT");
      dmarc_ok = !!dmarc?.Answer?.some((a) =>
        a.data.toLowerCase().replace(/^"|"$/g, "").includes("v=dmarc1"),
      );

      // Try stored selector first, then common provider defaults
      const selectorsToTry = [
        current.dkim_selector,
        "orbit",
        "default",
        "google",
        "selector1",
        "s1",
        "k1",
        "mail",
        "resend",
        "mailgun",
        "sendgrid",
      ].filter(Boolean) as string[];
      for (const sel of selectorsToTry) {
        const dk = await dohQuery(`${sel}._domainkey.${domain}`, "TXT");
        if (dk?.Answer?.some((a) => a.data.toLowerCase().includes("v=dkim1"))) {
          dkim_ok = true;
          matched_selector = sel;
          break;
        }
      }
    } catch (e: any) {
      last_check_error = e?.message ?? "DNS lookup failed";
    }

    const verified = mx_ok && spf_ok && dkim_ok;

    const { data: row, error } = await orbit
      .from("email_settings")
      .update({
        spf_ok,
        dkim_ok,
        mx_ok,
        dmarc_ok,
        verified,
        dkim_selector: matched_selector ?? current.dkim_selector ?? null,
        last_check_error,
        last_checked_at: new Date().toISOString(),
        verified_at: verified ? new Date().toISOString() : null,
      })
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

const testInput = z.object({
  workspaceId: z.string().uuid(),
  to: z.string().email().max(200),
});

export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d) => testInput.parse(d))
  .handler(async ({ data, context }) => {
    const { orbit, userId } = context as any;
    await assertMember(orbit, data.workspaceId, userId);

    const { data: settings } = await orbit
      .from("email_settings")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();

    const fromName = settings?.from_name ?? "Orbit Chatbot";
    const fromEmail = settings?.from_email ?? process.env.DEFAULT_FROM_EMAIL ?? "support@orbitchatbot.com";
    const provider = settings?.provider ?? "smtp";
    const startedAt = Date.now();

    const subject = `Email Configuration Test — ${fromName}`;
    const bodyText = `Hello,\n\nThis is a test email sent from your Orbit Chatbot email settings to confirm your configuration is working correctly.\n\nProvider: ${provider}\nFrom: ${fromName} <${fromEmail}>\nSent at: ${new Date().toISOString()}\n\nIf you received this email, your email settings are configured correctly.\n\nBest regards,\n${fromName}`;
    const bodyHtml = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#333333;">
  <p style="margin:0 0 16px 0;">Hello,</p>
  <p style="margin:0 0 16px 0;">This is a test email sent from your <strong>Orbit Chatbot</strong> email settings to confirm your configuration is working correctly.</p>
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0;font-size:14px;color:#555555;">
    <tr><td style="padding:4px 12px 4px 0;font-weight:600;">Provider</td><td style="padding:4px 0;">${provider}</td></tr>
    <tr><td style="padding:4px 12px 4px 0;font-weight:600;">From</td><td style="padding:4px 0;">${fromName} &lt;${fromEmail}&gt;</td></tr>
    <tr><td style="padding:4px 12px 4px 0;font-weight:600;">Sent at</td><td style="padding:4px 0;">${new Date().toISOString()}</td></tr>
  </table>
  <p style="margin:16px 0 0 0;color:#666666;font-size:13px;">If you received this email, your email settings are configured correctly.</p>
</div>`;

    // Try the built-in enqueue_email RPC (present when email infra is scaffolded).
    try {
      const { data: rpcData, error: rpcError } = await orbit.rpc("enqueue_email", {
        queue_name: "transactional_emails",
        payload: {
          template_name: "test-email",
          recipient_email: data.to,
          idempotency_key: `test-${data.workspaceId}-${Date.now()}`,
          from_name: fromName,
          from_email: fromEmail,
          subject,
          body_text: bodyText,
          body_html: bodyHtml,
        },
      });

      if (!rpcError) {
        return {
          ok: true,
          status: "queued",
          message: `Test email queued via ${provider}. Delivery is asynchronous.`,
          message_id: typeof rpcData === "string" ? rpcData : null,
          latency_ms: Date.now() - startedAt,
          recipient: data.to,
          provider,
        };
      }
    } catch {
      // fall through to simulated mode
    }

    // Simulated mode — infra not scaffolded yet.
    return {
      ok: true,
      status: "simulated",
      message:
        "Email infrastructure is not yet activated for this project. The send was simulated — configure a verified domain or custom SMTP to deliver for real.",
      message_id: null,
      latency_ms: Date.now() - startedAt,
      recipient: data.to,
      provider,
    };
  });
