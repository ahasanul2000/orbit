import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type DeploymentInsert = Database["public"]["Tables"]["agent_deployments"]["Insert"];

const deploymentInput = z.object({
  agent_id: z.string().uuid(),
  integration_id: z.string().uuid(),
  is_enabled: z.boolean(),
  business_hours: z.record(z.string(), z.unknown()).default({ always: true, tz: "UTC" }),
  handoff_keywords: z.array(z.string().min(1).max(60)).max(20).default([]),
  handoff_message: z.string().min(1).max(500),
  out_of_hours_message: z.string().min(1).max(500),
});

export const listDeployments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("agent_deployments")
      .select("*")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listIntegrationsForDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("integrations")
      .select("id, provider, external_account_id, metadata, status")
      .eq("workspace_id", data.workspaceId)
      .in("provider", ["whatsapp", "messenger", "instagram", "tiktok", "webchat"]);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), deployment: deploymentInput }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const payload: DeploymentInsert = {
      ...data.deployment,
      workspace_id: data.workspaceId,
    } as DeploymentInsert;
    const { data: row, error } = await context.supabase
      .from("agent_deployments")
      .upsert(payload, { onConflict: "integration_id" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("agent_deployments")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
