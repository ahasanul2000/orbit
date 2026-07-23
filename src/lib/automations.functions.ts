import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

const nodeSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["trigger", "condition", "action", "wait"]),
  type: z.string().min(1).max(64),
  label: z.string().min(1).max(160),
  config: z.record(z.string(), z.unknown()).optional(),
});

const graphSchema = z.object({
  nodes: z.array(nodeSchema).max(64),
  edges: z.array(z.object({ from: z.string(), to: z.string(), when: z.enum(["true", "false"]).optional() })).max(128).optional().default([]),
});

const retryPolicySchema = z.object({
  max_attempts: z.number().int().min(1).max(10),
  backoff_ms: z.number().int().min(100).max(600_000),
});

const upsertInput = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(160),
  description: z.string().max(2000).optional().nullable(),
  status: z.enum(["draft", "live", "paused"]).optional(),
  trigger_type: z.string().max(64).optional().nullable(),
  graph: graphSchema.optional(),
  trigger_filter: z.record(z.string(), z.unknown()).optional(),
  dedup_key_template: z.string().max(200).nullable().optional(),
  retry_policy: retryPolicySchema.optional(),
  max_runs_per_hour: z.number().int().min(0).max(10_000).optional(),
});

export const listAutomations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => wsInput.parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("automations")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("automations")
      .select("*")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const createAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => upsertInput.parse(i))
  .handler(async ({ data, context }) => {
    const { workspaceId, ...rest } = data;
    const { data: row, error } = await context.supabase
      .from("automations")
      .insert({
        workspace_id: workspaceId,
        name: rest.name,
        description: rest.description ?? null,
        status: rest.status ?? "draft",
        trigger_type: rest.trigger_type ?? null,
        graph: (rest.graph ?? { nodes: [], edges: [] }) as never,
        updated_by: context.userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid(),
        workspaceId: z.string().uuid(),
        patch: upsertInput.partial().omit({ workspaceId: true }),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const patch = { ...data.patch, updated_by: context.userId };
    const { data: row, error } = await context.supabase
      .from("automations")
      .update(patch as never)
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("automations")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const duplicateAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: src, error: e1 } = await context.supabase
      .from("automations")
      .select("*")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .single();
    if (e1) throw new Error(e1.message);
    const { data: row, error } = await context.supabase
      .from("automations")
      .insert({
        workspace_id: data.workspaceId,
        name: `${src.name} (copy)`,
        description: src.description,
        status: "draft",
        trigger_type: src.trigger_type,
        graph: src.graph as never,
        updated_by: context.userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const runAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid(),
        workspaceId: z.string().uuid(),
        trigger_source: z.string().max(64).optional(),
        context: z.record(z.string(), z.unknown()).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: auto, error: eAuto } = await context.supabase
      .from("automations")
      .select("id, workspace_id, graph, status")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .single();
    if (eAuto) throw new Error(eAuto.message);

    const graph = (auto.graph as { nodes?: unknown[]; edges?: unknown[] }) ?? { nodes: [] };
    const { executeGraph } = await import("@/lib/automation-runtime.server");
    const result = await executeGraph(
      data.workspaceId,
      graph as never,
      { ...(data.context ?? {}), workspace_id: data.workspaceId } as never,
    );

    const { data: run, error } = await context.supabase
      .from("automation_runs")
      .insert({
        workspace_id: data.workspaceId,
        automation_id: data.id,
        status: result.status,
        trigger_source: data.trigger_source ?? "manual",
        duration_ms: result.duration_ms,
        context: { input: data.context ?? {}, steps: result.steps } as never,
        error: result.error ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    const { data: cur } = await context.supabase
      .from("automations")
      .select("runs")
      .eq("id", data.id)
      .single();
    await context.supabase
      .from("automations")
      .update({ runs: (cur?.runs ?? 0) + 1, last_run_at: new Date().toISOString() })
      .eq("id", data.id);

    return run;
  });

export const listRuns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        automationId: z.string().uuid().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("automation_runs")
      .select("*, automations(name)")
      .eq("workspace_id", data.workspaceId)
      .order("started_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (data.automationId) q = q.eq("automation_id", data.automationId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/* -------------------- Run detail -------------------- */

export const getRunDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("automation_runs")
      .select("*, automations(name, graph)")
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

/* -------------------- Queue -------------------- */

export const listQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => wsInput.parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("automation_queue")
      .select("*, automations(name)")
      .eq("workspace_id", data.workspaceId)
      .order("resume_at", { ascending: true })
      .limit(100);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const cancelQueueItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("automation_queue")
      .update({ status: "cancelled" } as never)
      .eq("id", data.id).eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Publish + Versions -------------------- */

export const publishAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: a, error: e1 } = await context.supabase
      .from("automations").select("*").eq("id", data.id).eq("workspace_id", data.workspaceId).single();
    if (e1) throw new Error(e1.message);
    const { data: last } = await context.supabase
      .from("automation_versions").select("version").eq("automation_id", data.id)
      .order("version", { ascending: false }).limit(1).maybeSingle();
    const nextV = (last?.version ?? 0) + 1;

    const { error: eV } = await context.supabase.from("automation_versions").insert({
      workspace_id: data.workspaceId,
      automation_id: data.id,
      version: nextV,
      name: a.name, description: a.description,
      graph: a.graph, trigger_type: a.trigger_type,
      trigger_filter: (a as { trigger_filter?: unknown }).trigger_filter ?? {},
      published_by: context.userId,
    } as never);
    if (eV) throw new Error(eV.message);

    const { data: row, error } = await context.supabase.from("automations").update({
      published_graph: a.graph,
      published_version: nextV,
      published_at: new Date().toISOString(),
      status: "live",
    } as never).eq("id", data.id).select("*").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const listVersions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ automationId: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("automation_versions").select("*")
      .eq("automation_id", data.automationId).eq("workspace_id", data.workspaceId)
      .order("version", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const restoreVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ versionId: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: v, error: e1 } = await context.supabase.from("automation_versions")
      .select("*").eq("id", data.versionId).eq("workspace_id", data.workspaceId).single();
    if (e1) throw new Error(e1.message);
    const { data: row, error } = await context.supabase.from("automations").update({
      name: v.name, description: v.description, graph: v.graph,
      trigger_type: v.trigger_type, trigger_filter: v.trigger_filter, updated_by: context.userId,
    } as never).eq("id", v.automation_id).select("*").single();
    if (error) throw new Error(error.message);
    return row;
  });

/* -------------------- Analytics -------------------- */

export const getAutomationAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid(), automationId: z.string().uuid().optional(), days: z.number().int().min(1).max(90).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const days = data.days ?? 14;
    const since = new Date(Date.now() - days * 86400_000).toISOString();
    let q = context.supabase.from("automation_runs")
      .select("status, duration_ms, started_at, context, automation_id")
      .eq("workspace_id", data.workspaceId)
      .gte("started_at", since);
    if (data.automationId) q = q.eq("automation_id", data.automationId);
    const { data: runs, error } = await q;
    if (error) throw new Error(error.message);

    const total = runs?.length ?? 0;
    const success = runs?.filter((r) => r.status === "success").length ?? 0;
    const failed = runs?.filter((r) => r.status === "failed").length ?? 0;
    const paused = runs?.filter((r) => r.status === "paused").length ?? 0;
    const avgMs = total ? Math.round((runs?.reduce((a, r) => a + (r.duration_ms ?? 0), 0) ?? 0) / total) : 0;

    // Step funnel: count success/failed per step label across all runs
    const stepStats = new Map<string, { success: number; failed: number; skipped: number }>();
    for (const r of runs ?? []) {
      const steps = ((r.context as { steps?: { label: string; status: string }[] } | null)?.steps ?? []);
      for (const s of steps) {
        const cur = stepStats.get(s.label) ?? { success: 0, failed: 0, skipped: 0 };
        if (s.status === "failed") cur.failed++;
        else if (s.status === "skipped") cur.skipped++;
        else cur.success++;
        stepStats.set(s.label, cur);
      }
    }

    // Daily bucket
    const daily = new Map<string, { success: number; failed: number; total: number }>();
    for (const r of runs ?? []) {
      const day = String(r.started_at).slice(0, 10);
      const cur = daily.get(day) ?? { success: 0, failed: 0, total: 0 };
      cur.total++;
      if (r.status === "success") cur.success++;
      if (r.status === "failed") cur.failed++;
      daily.set(day, cur);
    }

    return {
      total, success, failed, paused,
      success_rate: total ? Math.round((success / total) * 100) : 0,
      avg_duration_ms: avgMs,
      step_funnel: Array.from(stepStats.entries()).map(([label, v]) => ({ label, ...v })),
      daily: Array.from(daily.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([day, v]) => ({ day, ...v })),
    };
  });

/* -------------------- Export / Import -------------------- */

export const exportAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: a, error } = await context.supabase
      .from("automations").select("name, description, trigger_type, trigger_filter, graph, retry_policy, dedup_key_template, max_runs_per_hour")
      .eq("id", data.id).eq("workspace_id", data.workspaceId).single();
    if (error) throw new Error(error.message);
    return { format: "orbit-automation@1", ...a };
  });

export const importAutomation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    workspaceId: z.string().uuid(),
    payload: z.object({
      name: z.string().min(1),
      description: z.string().nullable().optional(),
      trigger_type: z.string().nullable().optional(),
      trigger_filter: z.record(z.string(), z.unknown()).optional(),
      graph: graphSchema,
      retry_policy: retryPolicySchema.optional(),
      dedup_key_template: z.string().nullable().optional(),
      max_runs_per_hour: z.number().int().min(0).optional(),
    }),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const p = data.payload;
    const { data: row, error } = await context.supabase.from("automations").insert({
      workspace_id: data.workspaceId,
      name: p.name,
      description: p.description ?? null,
      trigger_type: p.trigger_type ?? null,
      trigger_filter: p.trigger_filter ?? {},
      graph: p.graph as never,
      retry_policy: p.retry_policy ?? { max_attempts: 3, backoff_ms: 2000 },
      dedup_key_template: p.dedup_key_template ?? null,
      max_runs_per_hour: p.max_runs_per_hour ?? 0,
      status: "draft",
      updated_by: context.userId,
    } as never).select("*").single();
    if (error) throw new Error(error.message);
    return row;
  });

/* -------------------- Dispatch (event-driven trigger) -------------------- */

export const dispatchAutomationEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    workspaceId: z.string().uuid(),
    triggerType: z.string().min(1).max(64),
    context: z.record(z.string(), z.unknown()).optional(),
    source: z.string().max(64).optional(),
  }).parse(i))
  .handler(async ({ data }) => {
    const { dispatchTrigger } = await import("@/lib/automation-dispatcher.server");
    const res = await dispatchTrigger({
      workspaceId: data.workspaceId,
      triggerType: data.triggerType,
      context: (data.context ?? {}) as never,
      source: data.source,
    });
    return res;
  });
