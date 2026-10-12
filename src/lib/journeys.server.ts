/**
 * Journey processing loop — advances due enrollments one step at a time.
 * Called by the scheduled cron and by manual "process now" actions.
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

type StepRow = {
  id: string;
  step_order: number;
  step_type: string;
  delay_minutes: number;
  subject: string | null;
  body_html: string | null;
  body_text: string | null;
  condition: unknown;
};

type EnrollmentRow = {
  id: string;
  workspace_id: string;
  journey_id: string;
  contact_id: string | null;
  recipient_email: string;
  current_step: number;
  metadata: Record<string, unknown> | null;
};

type JourneyRow = {
  id: string;
  workspace_id: string;
  from_name: string | null;
  from_email: string | null;
  reply_to: string | null;
  status: string;
};

async function pickSender(workspaceId: string, preferred?: string | null) {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data } = await orbitAdmin
    .from("workspace_email_senders")
    .select("from_email, from_name, reply_to, verification_status, is_default, provider")
    .eq("workspace_id", workspaceId);
  const verified = (data ?? []).filter((s) => (s.verification_status as string) === "verified");
  if (!verified.length) {
    return {
      from_email: process.env.DEFAULT_FROM_EMAIL || "support@orbitchatbot.com",
      from_name: "Orbit Chatbot",
      reply_to: process.env.SUPPORT_EMAIL || "support@orbitchatbot.com",
      verification_status: "verified",
      is_default: true,
      provider: null,
    };
  }
  const chosen = preferred
    ? verified.find((s) => (s.from_email as string).toLowerCase() === preferred.toLowerCase())
    : verified.find((s) => s.is_default) ?? verified[0];
  return chosen ?? verified[0];
}

function personalize(text: string | null, meta: Record<string, unknown> | null, email: string) {
  if (!text) return text ?? "";
  const map: Record<string, string> = {
    email,
    first_name: String((meta?.first_name as string) ?? "") || "there",
    last_name: String((meta?.last_name as string) ?? ""),
    name: String((meta?.name as string) ?? "") || "Valued Customer",
  };
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => map[k] ?? "");
}

export async function processDueEnrollments(limit = 25): Promise<{ processed: number; sent: number; failed: number }> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");

  const { data: dueList, error } = await orbitAdmin
    .from("journey_enrollments")
    .select("id, workspace_id, journey_id, contact_id, recipient_email, current_step, metadata")
    .eq("status", "active")
    .lte("next_run_at", new Date().toISOString())
    .order("next_run_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  let sent = 0, failed = 0, processed = 0;
  const baseUrl = process.env.PUBLIC_APP_URL
    || "https://orbitchatbot.com";

  // Global Emergency Kill-Switch check
  const { data: emergencySetting } = await orbitAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", "email_global_emergency_pause")
    .maybeSingle();
  const rawEmergency = (emergencySetting?.value as { value?: unknown } | null)?.value;
  if (rawEmergency === "true" || rawEmergency === true) {
    return { processed: 0, sent: 0, failed: 0 };
  }

  for (const enr of (dueList ?? []) as EnrollmentRow[]) {
    processed++;
    const { data: j } = await orbitAdmin
      .from("email_journeys")
      .select("id, workspace_id, from_name, from_email, reply_to, status")
      .eq("id", enr.journey_id)
      .single<JourneyRow>();
    if (!j || j.status !== "active") {
      await orbitAdmin.from("journey_enrollments").update({ status: "cancelled" }).eq("id", enr.id);
      continue;
    }

    // Check if workspace email marketing is disabled by admin
    const { data: wsFlag } = await orbitAdmin
      .from("workspace_feature_flags")
      .select("enabled")
      .eq("workspace_id", j.workspace_id)
      .eq("flag_key", "disable_email_marketing")
      .maybeSingle();
    if (wsFlag?.enabled) {
      await orbitAdmin
        .from("journey_enrollments")
        .update({
          next_run_at: new Date(Date.now() + 60 * 60_000).toISOString(),
          metadata: { ...(enr.metadata ?? {}), paused_reason: "email_marketing_disabled_by_admin" },
        })
        .eq("id", enr.id);
      continue;
    }

    const { data: step } = await orbitAdmin
      .from("journey_steps")
      .select("id, step_order, step_type, delay_minutes, subject, body_html, body_text, condition")
      .eq("journey_id", j.id)
      .eq("step_order", enr.current_step)
      .maybeSingle<StepRow>();

    if (!step) {
      await orbitAdmin.from("journey_enrollments").update({
        status: "completed", completed_at: new Date().toISOString(),
      }).eq("id", enr.id);
      continue;
    }

    // Suppression check
    const { data: sup } = await orbitAdmin
      .from("email_suppressions")
      .select("email")
      .eq("workspace_id", j.workspace_id)
      .eq("email", enr.recipient_email.toLowerCase())
      .maybeSingle();
    if (sup) {
      await orbitAdmin.from("journey_enrollments").update({
        status: "cancelled", metadata: { ...(enr.metadata ?? {}), cancel_reason: "suppressed" },
      }).eq("id", enr.id);
      continue;
    }

    if (step.step_type === "wait") {
      const nextOrder = enr.current_step + 1;
      const { data: nextStep } = await orbitAdmin.from("journey_steps")
        .select("delay_minutes").eq("journey_id", j.id).eq("step_order", nextOrder).maybeSingle();
      const delay = (nextStep?.delay_minutes as number) ?? 0;
      await orbitAdmin.from("journey_enrollments").update({
        current_step: nextOrder,
        next_run_at: new Date(Date.now() + delay * 60_000).toISOString(),
      }).eq("id", enr.id);
      continue;
    }

    if (step.step_type !== "email" || !step.subject || !step.body_html) {
      // Skip malformed step
      const nextOrder = enr.current_step + 1;
      await orbitAdmin.from("journey_enrollments").update({
        current_step: nextOrder, next_run_at: new Date().toISOString(),
      }).eq("id", enr.id);
      continue;
    }

    const sender = await pickSender(j.workspace_id, j.from_email);
    if (!sender) {
      await orbitAdmin.from("journey_enrollments").update({
        status: "failed", metadata: { ...(enr.metadata ?? {}), error: "no verified sender" },
      }).eq("id", enr.id);
      failed++;
      continue;
    }

    const provider: ProviderName | null = ((sender.provider as ProviderName | null) ?? await loadActiveProvider());
    const unsubUrl = `${baseUrl}/api/public/unsubscribe/${j.workspace_id}/${encodeURIComponent(enr.recipient_email)}/${signUnsub(j.workspace_id, enr.recipient_email)}`;
    const bodyHtml = personalize(step.body_html, enr.metadata, enr.recipient_email);
    const trackedHtml = renderTrackedHtml(bodyHtml, {
      baseUrl,
      campaignId: `journey-${j.id}`,
      recipientId: enr.id,
      recipientEmail: enr.recipient_email,
      workspaceId: j.workspace_id,
      unsubFooterHtml: `<div style="margin-top:32px;padding-top:20px;border-top:1px solid #e0e0e0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#999999;line-height:1.5;text-align:center;">
<p style="margin:0 0 8px 0;">You received this email because you are subscribed to updates.</p>
<p style="margin:0;"><a href="{{unsubscribe_url}}" style="color:#999999;text-decoration:underline;">Unsubscribe</a> from these emails.</p>
<p style="margin:8px 0 0 0;font-size:11px;color:#bbbbbb;">Sent by Orbit Chatbot &middot; orbitchatbot.com</p>
</div>`,
    });

    const payload: SendPayload = {
      to: enr.recipient_email,
      subject: personalize(step.subject, enr.metadata, enr.recipient_email) as string,
      html: trackedHtml,
      text: personalize(step.body_text, enr.metadata, enr.recipient_email) || undefined,
      fromName: (sender.from_name as string) ?? j.from_name ?? undefined,
      fromEmail: sender.from_email as string,
      replyTo: (sender.reply_to as string) ?? j.reply_to ?? undefined,
      headers: {
        ...listUnsubHeaders(unsubUrl),
        "Precedence": "bulk",
        "X-Auto-Response-Suppress": "OOF, AutoReply",
      },
    };

    let ok = false, errMsg: string | undefined;
    if (provider) {
      const r = await sendEmailViaActiveProvider(payload, { providerOverride: provider });
      ok = r.ok; errMsg = r.error;
    }
    if (!ok) {
      // Fallback: send via VPS Postfix / SMTP transporter
      try {
        const { sendSystemMail } = await import("@/lib/email-service.server");
        const r = await sendSystemMail({
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          from: payload.fromName ? `"${payload.fromName}" <${payload.fromEmail}>` : payload.fromEmail,
        });
        ok = r.success;
        errMsg = r.error;
      } catch (e: any) {
        errMsg = e?.message || "Failed to send email";
      }
    }

    if (ok) {
      sent++;
      const nextOrder = enr.current_step + 1;
      const { data: nextStep } = await orbitAdmin.from("journey_steps")
        .select("delay_minutes").eq("journey_id", j.id).eq("step_order", nextOrder).maybeSingle();
      if (!nextStep) {
        await orbitAdmin.from("journey_enrollments").update({
          status: "completed", completed_at: new Date().toISOString(),
          last_step_sent_at: new Date().toISOString(),
        }).eq("id", enr.id);
      } else {
        await orbitAdmin.from("journey_enrollments").update({
          current_step: nextOrder,
          next_run_at: new Date(Date.now() + ((nextStep.delay_minutes as number) ?? 0) * 60_000).toISOString(),
          last_step_sent_at: new Date().toISOString(),
        }).eq("id", enr.id);
      }
    } else {
      failed++;
      await orbitAdmin.from("journey_enrollments").update({
        status: "failed",
        metadata: { ...(enr.metadata ?? {}), error: (errMsg ?? "send failed").slice(0, 500) },
      }).eq("id", enr.id);
    }
  }

  return { processed, sent, failed };
}
