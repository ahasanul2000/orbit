import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const filterSchema = z
  .object({
    tags: z.array(z.string().max(48)).max(50).optional(),
    exclude_tags: z.array(z.string().max(48)).max(50).optional(),
    min_score: z.number().int().min(0).max(100).optional(),
    max_score: z.number().int().min(0).max(100).optional(),
    has_email: z.boolean().optional(),
    has_phone: z.boolean().optional(),
    business_unit: z.string().max(60).optional(),
    search: z.string().max(120).optional(),
    created_after: z.string().datetime().optional(),
    created_before: z.string().datetime().optional(),
  })
  .default({});

async function assertMember(ctx: { orbit: any; userId: string }, workspaceId: string) {
  const { data, error } = await ctx.orbit.rpc("is_workspace_member", {
    _workspace_id: workspaceId,
    _user_id: ctx.userId,
  });
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (
    (error || !data) &&
    !(await (await import("@/features/users/access.server")).isPlatformAdmin(ctx.userId))
  ) {
    throw new Error("Not a workspace member");
  }
}

export const listSegments = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string }) =>
    z.object({ workspaceId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("contact_segments")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertSegment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        id: z.string().uuid().optional(),
        name: z.string().min(1).max(120),
        description: z.string().max(500).optional().nullable(),
        filter: filterSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const patch = {
      name: data.name,
      description: data.description ?? null,
      filter: data.filter as never,
    };
    if (data.id) {
      const { error } = await context.orbit
        .from("contact_segments")
        .update(patch)
        .eq("id", data.id)
        .eq("workspace_id", data.workspaceId);
      if (error) throw new Error(error.message);
      await context.orbit.rpc("recount_segment", { _segment_id: data.id });
      return { id: data.id };
    }
    const { data: row, error } = await context.orbit
      .from("contact_segments")
      .insert({
        workspace_id: data.workspaceId,
        created_by: context.userId,
        ...patch,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await context.orbit.rpc("recount_segment", { _segment_id: row.id });
    return { id: row.id };
  });

export const deleteSegment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string; id: string }) =>
    z.object({ workspaceId: z.string().uuid(), id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { error } = await context.orbit
      .from("contact_segments")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const previewSegmentFilter = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: unknown) =>
    z.object({ workspaceId: z.string().uuid(), filter: filterSchema }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: rows, error } = await context.orbit.rpc("match_contacts_for_segment", {
      _workspace_id: data.workspaceId,
      _segment: data.filter as never,
    });
    if (error) throw new Error(error.message);
    return { count: rows?.length ?? 0, sample: (rows ?? []).slice(0, 15) };
  });

export const recountSegment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string; id: string }) =>
    z.object({ workspaceId: z.string().uuid(), id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: n, error } = await context.orbit.rpc("recount_segment", {
      _segment_id: data.id,
    });
    if (error) throw new Error(error.message);
    return { count: n ?? 0 };
  });

// ---------- CSV import ----------
const csvRow = z.object({
  full_name: z.string().min(1).max(200),
  email: z.string().email().max(200).optional().nullable(),
  phone: z.string().max(64).optional().nullable(),
  tags: z.array(z.string().max(48)).max(24).optional(),
  lead_score: z.number().int().min(0).max(100).optional(),
  notes: z.string().max(2000).optional().nullable(),
});

export const importContactsCsv = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        rows: z.array(csvRow).min(1).max(5000),
        extra_tags: z.array(z.string().max(48)).max(10).optional(),
        create_segment: z
          .object({ name: z.string().min(1).max(120), tag: z.string().min(1).max(48) })
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);

    // Dedup within batch by email (case-insensitive)
    const seen = new Set<string>();
    const cleaned = data.rows.filter((r) => {
      const key = (r.email ?? "").toLowerCase();
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Fetch existing emails for this workspace to dedupe
    const emails = cleaned.map((r) => r.email?.toLowerCase()).filter(Boolean) as string[];
    let existing = new Set<string>();
    if (emails.length) {
      const { data: existRows } = await context.orbit
        .from("contacts")
        .select("email")
        .eq("workspace_id", data.workspaceId)
        .in("email", emails);
      existing = new Set(
        (existRows ?? [])
          .map((r: { email: string | null }) => r.email?.toLowerCase() ?? "")
          .filter(Boolean),
      );
    }

    const extraTags = data.extra_tags ?? [];
    let created = 0, updated = 0, failed = 0;

    for (const r of cleaned) {
      const emailLc = r.email?.toLowerCase() ?? null;
      const mergedTags = Array.from(new Set([...(r.tags ?? []), ...extraTags]));
      try {
        if (emailLc && existing.has(emailLc)) {
          // Update: append tags, keep existing
          const { data: cur } = await context.orbit
            .from("contacts")
            .select("id, tags")
            .eq("workspace_id", data.workspaceId)
            .eq("email", emailLc)
            .maybeSingle();
          if (cur) {
            const newTags = Array.from(new Set([...(cur.tags ?? []), ...mergedTags]));
            const { error } = await context.orbit
              .from("contacts")
              .update({
                full_name: r.full_name,
                phone: r.phone ?? null,
                notes: r.notes ?? null,
                tags: newTags,
                ...(r.lead_score != null ? { lead_score: r.lead_score } : {}),
              })
              .eq("id", cur.id);
            if (error) failed++;
            else updated++;
          }
        } else {
          const { error } = await context.orbit.from("contacts").insert({
            workspace_id: data.workspaceId,
            owner_id: context.userId,
            full_name: r.full_name,
            email: emailLc,
            phone: r.phone ?? null,
            notes: r.notes ?? null,
            tags: mergedTags,
            lead_score: r.lead_score ?? 0,
          });
          if (error) failed++;
          else created++;
        }
      } catch {
        failed++;
      }
    }

    // Optionally create a segment for these imported rows
    let segment_id: string | null = null;
    if (data.create_segment && extraTags.includes(data.create_segment.tag)) {
      const { data: seg, error } = await context.orbit
        .from("contact_segments")
        .insert({
          workspace_id: data.workspaceId,
          created_by: context.userId,
          name: data.create_segment.name,
          description: `Auto-created from CSV import (${created + updated} contacts)`,
          filter: { tags: [data.create_segment.tag], has_email: true } as never,
        })
        .select("id")
        .single();
      if (!error && seg) {
        segment_id = seg.id;
        await context.orbit.rpc("recount_segment", { _segment_id: seg.id });
      }
    }

    return {
      total: cleaned.length,
      created,
      updated,
      failed,
      skipped: data.rows.length - cleaned.length,
      segment_id,
    };
  });

export const syncSegmentJourneysNow = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d: { workspaceId: string }) =>
    z.object({ workspaceId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertMember(context, data.workspaceId);
    const { data: rows, error } = await context.orbit.rpc("sync_segment_journeys", {
      _limit_journeys: 20,
    });
    if (error) throw new Error(error.message);
    const totalEnrolled = (rows ?? []).reduce(
      (a: number, r: { enrolled: number }) => a + (r.enrolled ?? 0),
      0,
    );
    return { journeys: rows?.length ?? 0, enrolled: totalEnrolled };
  });
