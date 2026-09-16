/**
 * Shared campaign send loop — used by both sendCampaign server function
 * and the scheduled-campaigns cron.
 *
 * Behavior:
 *  - Loads campaign + audience
 *  - Enforces verified workspace sender for `from_email`
 *  - Filters out suppressed recipients
 *  - Injects click-tracking + open pixel + unsubscribe footer/headers
 *  - Dispatches via configured provider (per-sender override, else platform primary)
 *  - Falls back to internal queue if no provider configured
 *  - Rate-limits per email_rate_per_second
 *  - Retries once on transient failure; marks DLQ after 3 attempts
 */

import type { SendPayload } from "@/lib/email-dispatch.server";
import {
  loadActiveProvider,
  renderTrackedHtml,
  sendEmailViaActiveProvider,
  signUnsub,
  listUnsubHeaders,
  type ProviderName,
} from "@/lib/email-dispatch.server";

const MAX_ATTEMPTS = 3;

async function getGlobalDefaults() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("key, value")
    .in("key", [
      "email_reply_to",
      "email_default_from_name",
      "email_default_from_address",
      "email_unsubscribe_footer_html",
      "email_rate_per_second",
      "email_public_base_url",
    ]);
  const out: Record<string, string> = {};
  for (const r of data ?? []) {
    const v = (r.value as { value?: unknown } | null)?.value;
    if (typeof v === "string" && v.length) out[r.key as string] = v;
  }
  return out;
}

async function markRecipient(recipientId: string, patch: Record<string, unknown>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("campaign_recipients").update(patch as never).eq("id", recipientId);
}

async function fallbackEnqueue(payload: SendPayload, tag: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("enqueue_email" as never, {
      queue_name: "transactional_emails",
      payload: {
        to: payload.to,
        recipient_email: payload.to,
        subject: payload.subject,
        html: payload.html,
        body_html: payload.html,
        text: payload.text,
        body_text: payload.text,
        from_name: payload.fromName,
        from_email: payload.fromEmail,
        reply_to: payload.replyTo,
        headers: payload.headers,
        template_name: tag,
        message_id: `${tag}-${Date.now()}`,
        idempotency_key: `${tag}-${Date.now()}`,
      },
    } as never);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

export async function runCampaignSend(
  campaignId: string,
  workspaceId: string,
): Promise<{ sent: number; failed: number; suppressed: number; provider: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: campaign, error: e1 } = await supabaseAdmin
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .eq("workspace_id", workspaceId)
    .single();
  if (e1 || !campaign) throw new Error(e1?.message ?? "Campaign not found");
  if (campaign.channel !== "email") {
    // Non-email channels retain existing simulated behavior — mark sent.
    await supabaseAdmin.from("campaigns").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", campaignId);
    return { sent: 0, failed: 0, suppressed: 0, provider: "n/a" };
  }
  if (!campaign.subject || !campaign.body_html) throw new Error("Email campaigns need a subject and body");

  // Verified sender enforcement
  let fromEmail = campaign.from_email as string | null;
  let fromName = campaign.from_name as string | null;
  let providerOverride: ProviderName | null = null;
  const { data: senders } = await supabaseAdmin
    .from("workspace_email_senders")
    .select("from_email, from_name, reply_to, verification_status, is_default, provider")
    .eq("workspace_id", workspaceId);
  const verified = (senders ?? []).filter((s) => (s.verification_status as string) === "verified");
  if (verified.length === 0) throw new Error("No verified sender configured for this workspace");
  const chosen = fromEmail
    ? verified.find((s) => (s.from_email as string).toLowerCase() === fromEmail!.toLowerCase())
    : verified.find((s) => s.is_default) ?? verified[0];
  if (!chosen) throw new Error(`Sender ${fromEmail} is not verified for this workspace`);
  fromEmail = chosen.from_email as string;
  fromName = (chosen.from_name as string) ?? fromName;
  providerOverride = (chosen.provider as ProviderName | null) ?? null;
  const senderReplyTo = (chosen.reply_to as string | null) ?? (campaign.reply_to as string | null);

  const globals = await getGlobalDefaults();
  const activeProvider = providerOverride ?? (await loadActiveProvider());
  const rateLimit = Math.max(1, parseInt(globals.email_rate_per_second ?? "10", 10));
  const delayMs = Math.floor(1000 / rateLimit);
  const baseUrl = globals.email_public_base_url
    || process.env.PUBLIC_APP_URL
    || "https://orbitchatbot.com";

  // Workspace mailing address for CAN-SPAM footer
  const { data: ws } = await supabaseAdmin
    .from("workspaces")
    .select(
      "name, company_legal_name, mailing_address_line1, mailing_address_line2, mailing_city, mailing_state, mailing_postal_code, mailing_country" as never,
    )
    .eq("id", workspaceId)
    .maybeSingle();
  const w = (ws ?? {}) as Record<string, string | null>;
  const legalName = w.company_legal_name || w.name || "Sender";
  const addressLine = [w.mailing_address_line1, w.mailing_address_line2].filter(Boolean).join(", ");
  const cityLine = [w.mailing_city, w.mailing_state, w.mailing_postal_code].filter(Boolean).join(", ");
  const addressBlock = [addressLine, cityLine, w.mailing_country].filter(Boolean).join(" · ");
  const escapedLegal = String(legalName).replace(/</g, "&lt;");
  const escapedAddress = addressBlock.replace(/</g, "&lt;");
  const workspaceFooter = `<div style="margin-top:32px;padding-top:20px;border-top:1px solid #e0e0e0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;text-align:center;color:#999999;">
  <div style="margin-bottom:6px;"><strong>${escapedLegal}</strong>${escapedAddress ? ` &middot; ${escapedAddress}` : ""}</div>
  <div>You received this email because you subscribed to updates from ${escapedLegal}.</div>
  <div style="margin-top:8px;"><a href="{{unsubscribe_url}}" style="color:#999999;text-decoration:underline;">Unsubscribe</a> from these emails.</div>
  <div style="margin-top:8px;font-size:11px;color:#bbbbbb;">Sent by Orbit Chatbot &middot; orbitchatbot.com</div>
</div>`;
  // Always use per-workspace footer so the sender's legal address is present (CAN-SPAM).
  const footerHtml = workspaceFooter;

  // Compute audience
  const { data: matches, error: e2 } = await supabaseAdmin.rpc("match_contacts_for_segment", {
    _workspace_id: workspaceId,
    _segment: (campaign.segment ?? {}) as never,
  });
  if (e2) throw new Error((e2 as { message: string }).message);
  const list = (matches ?? []) as Array<{ id: string; email: string | null; phone: string | null }>;
  if (!list.length) throw new Error("Audience is empty");

  // Suppressions
  const emails = list.map((m) => m.email).filter((e): e is string => !!e).map((e) => e.toLowerCase());
  const { data: sups } = await supabaseAdmin
    .from("email_suppressions")
    .select("email")
    .eq("workspace_id", workspaceId)
    .in("email", emails.length ? emails : ["__none__"]);
  const suppressedSet = new Set((sups ?? []).map((s) => (s.email as string).toLowerCase()));

  await supabaseAdmin
    .from("campaigns")
    .update({
      status: "sending",
      sent_at: new Date().toISOString(),
      audience_size: list.length,
      provider_used: activeProvider ?? "queue",
    })
    .eq("id", campaignId);

  // Upsert recipient rows (queued or suppressed)
  const rows = list.map((m) => ({
    workspace_id: workspaceId,
    campaign_id: campaignId,
    contact_id: m.id,
    recipient_email: m.email,
    recipient_phone: m.phone,
    status: m.email && suppressedSet.has(m.email.toLowerCase())
      ? "suppressed"
      : m.email ? "queued" : "failed",
    error: m.email ? null : "No email address",
  }));
  await supabaseAdmin
    .from("campaign_recipients")
    .upsert(rows as never, { onConflict: "campaign_id,contact_id", ignoreDuplicates: false });

  // Fetch back with ids
  const { data: recipients } = await supabaseAdmin
    .from("campaign_recipients")
    .select("id, recipient_email, status, attempts")
    .eq("campaign_id", campaignId);

  let sent = 0, failed = 0, suppressed = 0;
  for (const r of recipients ?? []) {
    if ((r.status as string) === "suppressed") { suppressed++; continue; }
    if ((r.status as string) === "failed" && !r.recipient_email) { failed++; continue; }
    if ((r.status as string) === "sent") { sent++; continue; }
    const email = r.recipient_email as string;

    const unsubUrl = `${baseUrl}/api/public/unsubscribe/${workspaceId}/${encodeURIComponent(email)}/${signUnsub(workspaceId, email)}`;
    const trackedHtml = renderTrackedHtml(campaign.body_html as string, {
      baseUrl, campaignId, recipientId: r.id as string, recipientEmail: email,
      workspaceId, unsubFooterHtml: footerHtml,
    });

    const payload: SendPayload = {
      to: email,
      subject: campaign.subject as string,
      html: trackedHtml,
      text: (campaign.body_text as string | null) ?? undefined,
      fromName: fromName ?? undefined,
      fromEmail: fromEmail as string,
      replyTo: senderReplyTo ?? undefined,
      headers: {
        ...listUnsubHeaders(unsubUrl),
        "Precedence": "bulk",
        "X-Auto-Response-Suppress": "OOF, AutoReply",
      },
    };

    let attempts = (r.attempts as number) ?? 0;
    let result: { ok: boolean; error?: string; messageId?: string | null; provider?: string } = { ok: false };

    if (activeProvider) {
      // Try up to 2 attempts here; DLQ after MAX_ATTEMPTS total.
      for (let i = 0; i < 2 && !result.ok && attempts < MAX_ATTEMPTS; i++) {
        attempts++;
        const send = await sendEmailViaActiveProvider(payload, { providerOverride: activeProvider });
        result = { ok: send.ok, error: send.error, messageId: send.messageId, provider: send.provider };
        if (!send.ok && i === 0) await sleep(250);
      }
    } else {
      attempts++;
      const q = await fallbackEnqueue(payload, `campaign-${campaignId}`);
      result = { ok: q.ok, error: q.error, provider: "queue" };
    }

    const now = new Date().toISOString();
    if (result.ok) {
      sent++;
      await markRecipient(r.id as string, {
        status: "sent",
        sent_at: now,
        last_attempt_at: now,
        attempts,
        provider_message_id: result.messageId ?? null,
        error: null,
      });
    } else {
      const dead = attempts >= MAX_ATTEMPTS;
      failed++;
      await markRecipient(r.id as string, {
        status: dead ? "failed" : "queued",
        last_attempt_at: now,
        attempts,
        dlq_at: dead ? now : null,
        error: (result.error ?? "send failed").slice(0, 500),
      });
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  await supabaseAdmin
    .from("campaigns")
    .update({ status: "sent", sent_count: sent, failed_count: failed })
    .eq("id", campaignId);

  return { sent, failed, suppressed, provider: activeProvider ?? "queue" };
}
