import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type RuleInsert = Database["public"]["Tables"]["assignment_rules"]["Insert"];

export const ruleInput = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).nullable().optional(),
  priority: z.number().int().min(0).max(9999).default(100),
  is_enabled: z.boolean().default(true),
  match_all: z.boolean().default(false),
  keywords: z.array(z.string().min(1).max(60)).max(30).default([]),
  contact_tags: z.array(z.string().min(1).max(60)).max(30).default([]),
  business_unit: z.string().max(80).nullable().optional(),
  channels: z.array(z.string().min(1).max(30)).max(10).default([]),
  assignee_id: z.string().uuid().nullable().optional(),
  queue_tag: z.string().max(60).nullable().optional(),
});

export const listAssignmentRules = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("assignment_rules")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createAssignmentRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), rule: ruleInput }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const payload: RuleInsert = {
      ...data.rule,
      workspace_id: data.workspaceId,
      created_by: context.userId,
    } as RuleInsert;
    const { data: row, error } = await context.supabase
      .from("assignment_rules")
      .insert(payload)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAssignmentRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), patch: ruleInput.partial() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("assignment_rules")
      .update(data.patch)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteAssignmentRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("assignment_rules")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reorderAssignmentRules = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        orderedIds: z.array(z.string().uuid()).max(500),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // Assign priorities in steps of 10 based on new order.
    let p = 10;
    for (const id of data.orderedIds) {
      const { error } = await context.supabase
        .from("assignment_rules")
        .update({ priority: p })
        .eq("id", id)
        .eq("workspace_id", data.workspaceId);
      if (error) throw new Error(error.message);
      p += 10;
    }
    return { ok: true };
  });


export const listAssignableMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: members, error } = await context.supabase
      .from("workspace_members")
      .select("user_id, role")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    const ids = (members ?? []).map((m) => m.user_id);
    if (!ids.length) return [];
    const { data: profiles } = await context.supabase
      .from("profiles")
      .select("id, full_name, email, avatar_url")
      .in("id", ids);
    return (members ?? []).map((m) => {
      const p = profiles?.find((x) => x.id === m.user_id);
      return {
        user_id: m.user_id,
        role: m.role,
        full_name: p?.full_name ?? null,
        email: p?.email ?? null,
        avatar_url: p?.avatar_url ?? null,
      };
    });
  });
