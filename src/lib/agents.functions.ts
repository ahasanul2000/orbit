import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const agentInput = z.object({
  name: z.string().min(1).max(80),
  role: z.string().max(160).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2),
  system_prompt: z.string().min(1).max(8000),
  memory_enabled: z.boolean(),
  is_active: z.boolean(),
  tools: z.array(z.string()).optional().default([]),
});

export const listAgents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("ai_agents")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), agent: agentInput }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("ai_agents")
      .insert({ ...data.agent, workspace_id: data.workspaceId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), agent: agentInput.partial() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("ai_agents")
      .update(data.agent)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("ai_agents").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
