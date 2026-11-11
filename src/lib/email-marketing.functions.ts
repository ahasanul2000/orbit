import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const uuid = z.string().uuid();
const email = z.string().trim().toLowerCase().email().max(255);

async function assertAdmin(orbit: any, workspaceId: string, userId: string) {
  const { data: m } = await orbit
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (
    (!m || !["owner", "admin"].includes(m.role)) &&
    // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
    !(await (await import("@/features/users/access.server")).isPlatformAdmin(userId))
  ) {
    throw new Error("Only workspace owners/admins can manage email settings");
  }
}

/* ─── Sender identities ─── */

export const listSenders = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .inputValidator((i: { workspaceId: string }) =>
    z.object({ workspaceId: uuid }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.orbit
      .from("workspace_email_senders")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertSender = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        id: uuid.optional(),
        workspaceId: uuid,
        from_name: z.string().trim().min(1).max(100),
        from_email: email,
        reply_to: email.optional().or(z.literal("")),
        is_default: z.boolean().default(false),
        provider: z
          .enum(["resend", "sendgrid", "mailgun", "postmark", "ses", "brevo", "mailtrap", "smtp"])
          .nullable()
          .optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.orbit, data.workspaceId, context.userId);

    if (data.is_default) {
      await context.orbit
        .from("workspace_email_senders")
        .update({ is_default: false })
        .eq("workspace_id", data.workspaceId);
    }

    const payload = {
      workspace_id: data.workspaceId,
      from_name: data.from_name,
      from_email: data.from_email,
      reply_to: data.reply_to || null,
      is_default: data.is_default,
      provider: data.provider ?? null,
      created_by: context.userId,
    };

    if (data.id) {
      const { data: row, error } = await context.orbit
        .from("workspace_email_senders")
        .update(payload)
        .eq("id", data.id)
        .eq("workspace_id", data.workspaceId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return row;
    }

    const { data: row, error } = await context.orbit
      .from("workspace_email_senders")
      .insert(payload)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteSender = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ id: uuid, workspaceId: uuid }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.orbit, data.workspaceId, context.userId);
    const { error } = await context.orbit
      .from("workspace_email_senders")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ─── Suppressions ─── */

export const listSuppressions = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .inputValidator((i: { workspaceId: string; search?: string }) =>
    z.object({ workspaceId: uuid, search: z.string().trim().max(120).optional() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    let q = context.orbit
      .from("email_suppressions")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (data.search) q = q.ilike("email", `%${data.search}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const addSuppression = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: uuid,
        email,
        reason: z.enum(["bounced", "complained", "unsubscribed", "manual"]).default("manual"),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.orbit, data.workspaceId, context.userId);
    const { data: row, error } = await context.orbit
      .from("email_suppressions")
      .upsert(
        {
          workspace_id: data.workspaceId,
          email: data.email,
          reason: data.reason,
          source: "manual",
        },
        { onConflict: "workspace_id,email" },
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const removeSuppression = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: uuid, workspaceId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.orbit, data.workspaceId, context.userId);
    const { error } = await context.orbit
      .from("email_suppressions")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
