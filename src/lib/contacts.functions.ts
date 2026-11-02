import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

const contactInput = z.object({
  workspaceId: z.string().uuid(),
  full_name: z.string().min(1).max(200),
  email: z.string().email().max(200).optional().nullable(),
  phone: z.string().max(64).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
  tags: z.array(z.string().max(48)).max(24).optional(),
  lead_score: z.number().int().min(0).max(100).optional(),
});

export const listContacts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("contacts")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("updated_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createContact = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => contactInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { workspaceId, ...rest } = data;
    const { data: row, error } = await context.orbit
      .from("contacts")
      .insert({
        workspace_id: workspaceId,
        owner_id: context.userId,
        full_name: rest.full_name,
        email: rest.email ?? null,
        phone: rest.phone ?? null,
        notes: rest.notes ?? null,
        tags: rest.tags ?? [],
        lead_score: rest.lead_score ?? 0,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    try {
      const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
      await dispatchTrigger({
        workspaceId,
        triggerType: "contact_created",
        source: "contacts.create",
        context: {
          contact_id: row.id,
          contact_email: row.email ?? "",
          contact_name: row.full_name,
          contact_phone: row.phone ?? "",
          contact_tags: row.tags ?? [],
          contact_score: row.lead_score ?? 0,
        },
      });
    } catch (e) { console.error("[dispatch contact_created]", e); }
    return row;
  });

export const updateContact = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        workspaceId: z.string().uuid(),
        patch: contactInput.partial().omit({ workspaceId: true }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { data: row, error } = await context.orbit
      .from("contacts")
      .update(data.patch)
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { error } = await context.orbit
      .from("contacts")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
