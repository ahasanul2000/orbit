import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const wsId = z.object({ workspaceId: z.string().uuid() });

async function assertMember(ctx: { orbit: any; userId: string }, workspaceId: string) {
  const { data, error } = await ctx.orbit.rpc("is_workspace_member", {
    _workspace_id: workspaceId, _user_id: ctx.userId,
  });
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (
    (error || !data) &&
    !(await (await import("@/features/users/access.server")).isPlatformAdmin(ctx.userId))
  ) {
    throw new Error("Not a workspace member");
  }
}

export const listJourneys = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string }) => wsId.parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("email_journeys")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const stepSchema = z.object({
  step_order: z.number().int().min(0).max(50),
  step_type: z.enum(["email", "wait", "condition"]).default("email"),
  delay_minutes: z.number().int().min(0).max(60 * 24 * 90).default(0),
  subject: z.string().max(300).optional().nullable(),
  body_html: z.string().max(200_000).optional().nullable(),
  body_text: z.string().max(200_000).optional().nullable(),
  condition: z.any().optional().nullable(),
});

const journeyInput = z.object({
  workspaceId: z.string().uuid(),
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional().nullable(),
  trigger_type: z.enum(["manual", "event", "signup", "tag_added", "segment"]).default("manual"),
  trigger_config: z.record(z.string(), z.any()).default({}),
  from_name: z.string().max(120).optional().nullable().or(z.literal("")),
  from_email: z.string().email().max(200).optional().nullable().or(z.literal("")),
  reply_to: z.string().email().max(200).optional().nullable().or(z.literal("")),
  status: z.enum(["draft", "active", "paused", "archived"]).default("draft"),
  steps: z.array(stepSchema).max(50).default([]),
});

export const upsertJourney = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: unknown) => journeyInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { steps, id, workspaceId, ...rest } = data;
    const payload = {
      ...rest,
      from_name: rest.from_name?.trim() || null,
      from_email: rest.from_email?.trim() || null,
      reply_to: rest.reply_to?.trim() || null,
    };
    let journeyId = id;
    if (journeyId) {
      const { error } = await context.orbit
        .from("email_journeys")
        .update(payload)
        .eq("id", journeyId)
        .eq("workspace_id", workspaceId);
      if (error) throw new Error(error.message);
    } else {
      const { data: created, error } = await context.orbit
        .from("email_journeys")
        .insert({ ...payload, workspace_id: workspaceId, created_by: context.userId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      journeyId = created.id;
    }
    // Replace steps
    await context.orbit.from("journey_steps").delete().eq("journey_id", journeyId);
    if (steps.length) {
      const rows = steps.map((s) => ({ ...s, journey_id: journeyId }));
      const { error } = await context.orbit.from("journey_steps").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { id: journeyId };
  });

export const getJourney = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string; id: string }) =>
    z.object({ workspaceId: z.string().uuid(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: journey, error } = await context.orbit
      .from("email_journeys").select("*").eq("id", data.id).eq("workspace_id", data.workspaceId).single();
    if (error) throw new Error(error.message);
    const { data: steps } = await context.orbit
      .from("journey_steps").select("*").eq("journey_id", data.id).order("step_order");
    return { ...journey, steps: steps ?? [] };
  });

export const deleteJourney = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string; id: string }) =>
    z.object({ workspaceId: z.string().uuid(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { error } = await context.orbit
      .from("email_journeys").delete().eq("id", data.id).eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listEnrollments = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string; journeyId: string }) =>
    z.object({ workspaceId: z.string().uuid(), journeyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("journey_enrollments")
      .select("*")
      .eq("journey_id", data.journeyId)
      .order("enrolled_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const enrollContact = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: unknown) => z.object({
    workspaceId: z.string().uuid(),
    journeyId: z.string().uuid(),
    email: z.string().email(),
    contactId: z.string().uuid().optional().nullable(),
    metadata: z.record(z.string(), z.any()).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: id, error } = await context.orbit.rpc("enroll_in_journey", {
      _workspace_id: data.workspaceId,
      _journey_id: data.journeyId,
      _email: data.email,
      _contact_id: data.contactId ?? undefined,
      _metadata: data.metadata ?? {},
    });
    if (error) throw new Error(error.message);
    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId: data.workspaceId,
        triggerType: "journey_enrolled",
        source: "journeys.enroll",
        context: {
          journey_id: data.journeyId,
          enrollment_id: id as unknown as string,
          contact_id: data.contactId ?? "",
          contact_email: data.email,
          ...(data.metadata ?? {}),
        },
      });
    } catch (e) { console.error("[dispatch journey_enrolled]", e); }
    return { id };
  });

export const cancelEnrollment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string; id: string }) =>
    z.object({ workspaceId: z.string().uuid(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { error } = await context.orbit
      .from("journey_enrollments").update({ status: "cancelled" })
      .eq("id", data.id).eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const processJourneysNow = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string }) => wsId.parse(d))
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { processDueEnrollments } = await import("@/lib/journeys.server");
    return processDueEnrollments(50);
  });
