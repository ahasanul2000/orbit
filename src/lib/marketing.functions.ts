import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

const segmentSchema = z
  .object({
    tags: z.array(z.string().max(48)).max(24).optional(),
    min_score: z.number().int().min(0).max(100).optional(),
    has_email: z.boolean().optional(),
    has_phone: z.boolean().optional(),
  })
  .default({});

const campaignInput = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(200),
  channel: z.enum(["email", "whatsapp", "messenger", "instagram", "sms"]).default("email"),
  subject: z.string().max(300).optional().nullable(),
  preview_text: z.string().max(300).optional().nullable(),
  body_html: z.string().max(200_000).optional().nullable(),
  body_text: z.string().max(200_000).optional().nullable(),
  from_name: z.string().max(120).optional().nullable(),
  from_email: z.string().email().max(200).optional().nullable(),
  reply_to: z.string().email().max(200).optional().nullable(),
  segment: segmentSchema,
  template_id: z.string().uuid().optional().nullable(),
  scheduled_for: z.string().datetime().optional().nullable(),
});

const templateInput = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(200),
  category: z.string().max(60).default("general"),
  channel: z.enum(["email", "whatsapp", "messenger", "instagram", "sms"]).default("email"),
  subject: z.string().max(300).optional().nullable(),
  preview_text: z.string().max(300).optional().nullable(),
  body_html: z.string().max(200_000).optional().nullable(),
  body_text: z.string().max(200_000).optional().nullable(),
});

// ============================================================
// Campaigns
// ============================================================

export const listCampaigns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("campaigns")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => campaignInput.parse(input))
  .handler(async ({ data, context }) => {
    const { workspaceId, ...rest } = data;
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .insert({
        workspace_id: workspaceId,
        created_by: context.userId,
        name: rest.name,
        channel: rest.channel,
        subject: rest.subject ?? null,
        preview_text: rest.preview_text ?? null,
        body_html: rest.body_html ?? null,
        body_text: rest.body_text ?? null,
        from_name: rest.from_name ?? null,
        from_email: rest.from_email ?? null,
        reply_to: rest.reply_to ?? null,
        segment: rest.segment as never,
        template_id: rest.template_id ?? null,
        scheduled_for: rest.scheduled_for ?? null,
        status: rest.scheduled_for ? "scheduled" : "draft",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        workspaceId: z.string().uuid(),
        patch: campaignInput.partial().omit({ workspaceId: true }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .update(data.patch as never)
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const duplicateCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: orig, error: e1 } = await context.supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .single();
    if (e1 || !orig) throw new Error(e1?.message ?? "Not found");
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .insert({
        workspace_id: orig.workspace_id,
        created_by: context.userId,
        name: `${orig.name} (copy)`,
        channel: orig.channel,
        subject: orig.subject,
        preview_text: orig.preview_text,
        body_html: orig.body_html,
        body_text: orig.body_text,
        from_name: orig.from_name,
        from_email: orig.from_email,
        reply_to: orig.reply_to,
        segment: orig.segment,
        template_id: orig.template_id,
        status: "draft",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

// ============================================================
// Audience preview + segment matching
// ============================================================

export const previewSegment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ workspaceId: z.string().uuid(), segment: segmentSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("match_contacts_for_segment", {
      _workspace_id: data.workspaceId,
      _segment: data.segment as never,
    });
    if (error) throw new Error(error.message);
    return {
      count: rows?.length ?? 0,
      sample: (rows ?? []).slice(0, 10),
    };
  });

// ============================================================
// Send / schedule
// ============================================================

export const sendCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    // Auth: caller must be workspace member (RLS enforces this via context.supabase read)
    const { data: campaign, error } = await context.supabase
      .from("campaigns").select("id, status").eq("id", data.id).eq("workspace_id", data.workspaceId).single();
    if (error || !campaign) throw new Error(error?.message ?? "Campaign not found");
    if (campaign.status === "sent" || campaign.status === "sending")
      throw new Error("Campaign is already " + campaign.status);

    const { runCampaignSend } = await import("@/lib/campaign-send.server");
    const result = await runCampaignSend(data.id, data.workspaceId);
    return { sent: result.sent, failed: result.failed, suppressed: result.suppressed, mode: result.provider };
  });


export const listRecipients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ campaignId: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("campaign_recipients")
      .select("*")
      .eq("campaign_id", data.campaignId)
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// ============================================================
// Templates
// ============================================================

export const listTemplates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("campaign_templates")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => templateInput.parse(input))
  .handler(async ({ data, context }) => {
    const { workspaceId, ...rest } = data;
    const { data: row, error } = await context.supabase
      .from("campaign_templates")
      .insert({
        workspace_id: workspaceId,
        created_by: context.userId,
        ...rest,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        workspaceId: z.string().uuid(),
        patch: templateInput.partial().omit({ workspaceId: true }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("campaign_templates")
      .update(data.patch)
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaign_templates")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============================================================
// Aggregate stats for the header cards
// ============================================================

export const campaignStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("campaigns")
      .select("sent_count, opened_count, clicked_count, failed_count, status, created_at")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const inMonth = (rows ?? []).filter((r) => new Date(r.created_at) >= monthStart);
    const sent = inMonth.reduce((a, r) => a + (r.sent_count ?? 0), 0);
    const opened = inMonth.reduce((a, r) => a + (r.opened_count ?? 0), 0);
    const clicked = inMonth.reduce((a, r) => a + (r.clicked_count ?? 0), 0);
    return {
      sent_this_month: sent,
      open_rate: sent ? Math.round((opened / sent) * 1000) / 10 : 0,
      click_rate: sent ? Math.round((clicked / sent) * 1000) / 10 : 0,
      total_campaigns: rows?.length ?? 0,
    };
  });

// ============================================================
// Test send — sends the campaign content to a single address
// ============================================================

export const sendTestCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        workspaceId: z.string().uuid(),
        to: z.string().email().max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: campaign, error } = await context.supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .single();
    if (error || !campaign) throw new Error(error?.message ?? "Campaign not found");
    if (campaign.channel !== "email")
      throw new Error("Test send is only supported for email campaigns");
    if (!campaign.subject || !campaign.body_html)
      throw new Error("Add a subject and body before sending a test");

    const subject = `${campaign.subject} (Preview)`;
    const previewNotice = `<div style="padding:12px 16px;background-color:#f0f4f8;border-left:3px solid #3b82f6;color:#334155;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;margin-bottom:20px;border-radius:0 4px 4px 0;">Preview of campaign: <strong>${campaign.name.replace(/</g, "&lt;")}</strong></div>`;

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: rpcError } = await supabaseAdmin.rpc("enqueue_email" as never, {
        queue_name: "transactional_emails",
        payload: {
          to: data.to,
          recipient_email: data.to,
          subject,
          html: `${previewNotice}${campaign.body_html}`,
          body_html: `${previewNotice}${campaign.body_html}`,
          text: campaign.body_text ?? undefined,
          body_text: campaign.body_text ?? undefined,
          from_name: campaign.from_name ?? undefined,
          from_email: campaign.from_email ?? undefined,
          reply_to: campaign.reply_to ?? undefined,
          template_name: `campaign-test-${data.id}`,
          message_id: `campaign-test-${data.id}-${Date.now()}`,
          idempotency_key: `campaign-test-${data.id}-${Date.now()}`,
        },
      } as never);
      if (rpcError) throw new Error(rpcError.message);
      return { ok: true, mode: "queued" as const, recipient: data.to };
    } catch (e) {
      return { ok: true, mode: "simulated" as const, recipient: data.to, note: (e as Error).message };
    }
  });
