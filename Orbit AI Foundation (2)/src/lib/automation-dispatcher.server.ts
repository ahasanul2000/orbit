/**
 * Automation dispatcher — matches a live event to automations and runs (or enqueues) them.
 *
 * Call `dispatchTrigger` from any place that emits an event (contact_created,
 * message_received, deal_stage_changed, form_submitted, trial_started, webhook, custom).
 * Filters, dedup keys, and per-hour rate limits are enforced before execution.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { executeGraph, type RuntimeContext, type RuntimeGraph, type RetryPolicy } from "@/lib/automation-runtime.server";

export type DispatchInput = {
  workspaceId: string;
  triggerType: string;
  context: RuntimeContext;
  source?: string;
};

function interpolate(str: string, ctx: RuntimeContext): string {
  return str.replace(/\{\{\s*([\w_.]+)\s*\}\}/g, (_, key) => {
    const parts = String(key).split(".");
    let v: unknown = ctx;
    for (const p of parts) v = (v as Record<string, unknown> | null)?.[p];
    return v == null ? "" : String(v);
  });
}

function matchesFilter(filter: Record<string, unknown> | null | undefined, ctx: RuntimeContext): boolean {
  if (!filter || Object.keys(filter).length === 0) return true;
  for (const [k, expected] of Object.entries(filter)) {
    if (expected === "" || expected == null) continue;
    if (k === "tag") {
      const tags = ((ctx.contact_tags as string[] | undefined) ?? []).map((t) => String(t).toLowerCase());
      if (!tags.includes(String(expected).toLowerCase())) return false;
      continue;
    }
    if (k === "min_score") {
      if (Number(ctx.contact_score ?? 0) < Number(expected)) return false;
      continue;
    }
    const actual = (ctx as Record<string, unknown>)[k];
    if (String(actual ?? "").toLowerCase() !== String(expected).toLowerCase()) return false;
  }
  return true;
}

export async function dispatchTrigger(input: DispatchInput): Promise<{ dispatched: number; skipped: number }> {
  const { data: autos, error } = await supabaseAdmin
    .from("automations")
    .select("id, workspace_id, graph, published_graph, trigger_filter, dedup_key_template, retry_policy, max_runs_per_hour, status")
    .eq("workspace_id", input.workspaceId)
    .eq("status", "live")
    .eq("trigger_type", input.triggerType);
  if (error) throw new Error(error.message);

  let dispatched = 0;
  let skipped = 0;

  for (const a of autos ?? []) {
    if (!matchesFilter(a.trigger_filter as Record<string, unknown> | null, input.context)) {
      skipped++;
      continue;
    }

    // Rate limit
    const maxPerHour = Number((a as { max_runs_per_hour?: number }).max_runs_per_hour ?? 0);
    if (maxPerHour > 0) {
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count } = await supabaseAdmin
        .from("automation_runs")
        .select("id", { count: "exact", head: true })
        .eq("automation_id", a.id)
        .gte("started_at", since);
      if ((count ?? 0) >= maxPerHour) {
        skipped++;
        continue;
      }
    }

    // Dedup
    let dedupKey: string | null = null;
    const tpl = (a as { dedup_key_template?: string | null }).dedup_key_template;
    if (tpl) {
      dedupKey = interpolate(tpl, input.context).trim() || null;
      if (dedupKey) {
        const { data: existing } = await supabaseAdmin
          .from("automation_runs")
          .select("id")
          .eq("automation_id", a.id)
          .eq("dedup_key", dedupKey)
          .limit(1)
          .maybeSingle();
        if (existing) {
          skipped++;
          continue;
        }
      }
    }

    await runAndPersist(a as never, input, dedupKey);
    dispatched++;
  }

  return { dispatched, skipped };
}

type AutoRow = {
  id: string;
  workspace_id: string;
  graph: RuntimeGraph;
  published_graph: RuntimeGraph | null;
  retry_policy: RetryPolicy | null;
};

export async function runAndPersist(
  a: AutoRow,
  input: DispatchInput,
  dedupKey: string | null,
): Promise<void> {
  const graph = (a.published_graph ?? a.graph) as RuntimeGraph;
  const result = await executeGraph(a.workspace_id, graph, { ...input.context, workspace_id: a.workspace_id }, {
    retryPolicy: a.retry_policy ?? undefined,
    persistWaits: true,
  });

  const { data: run } = await supabaseAdmin
    .from("automation_runs")
    .insert({
      workspace_id: a.workspace_id,
      automation_id: a.id,
      status: result.status,
      trigger_source: input.source ?? input.triggerType,
      duration_ms: result.duration_ms,
      context: { input: input.context, steps: result.steps } as never,
      error: result.error ?? null,
      dedup_key: dedupKey,
      resume_node_id: result.resume_node_id ?? null,
      next_resume_at: result.resume_at ?? null,
    } as never)
    .select("id")
    .single();

  if (result.status === "paused" && result.resume_node_id && result.resume_at) {
    await supabaseAdmin.from("automation_queue").insert({
      workspace_id: a.workspace_id,
      automation_id: a.id,
      run_id: run?.id,
      resume_node_id: result.resume_node_id,
      resume_at: result.resume_at,
      context: (result.context ?? {}) as never,
      status: "pending",
    } as never);
  }

  try {
    await supabaseAdmin.rpc("increment_usage" as never, {
      _workspace_id: a.workspace_id, _metric: "automation_runs", _delta: 1,
    } as never);
  } catch { /* usage tracking non-fatal */ }


  const { data: cur } = await supabaseAdmin.from("automations").select("runs").eq("id", a.id).single();
  await supabaseAdmin.from("automations")
    .update({ runs: (cur?.runs ?? 0) + 1, last_run_at: new Date().toISOString() } as never)
    .eq("id", a.id);
}

/** Called by the cron tick: pull due queue entries and resume them. */
export async function processDueQueue(limit = 25): Promise<{ processed: number; failed: number }> {
  const nowIso = new Date().toISOString();
  const { data: due } = await supabaseAdmin
    .from("automation_queue")
    .select("*")
    .eq("status", "pending")
    .lte("resume_at", nowIso)
    .order("resume_at", { ascending: true })
    .limit(limit);

  let processed = 0;
  let failed = 0;

  for (const q of due ?? []) {
    await supabaseAdmin.from("automation_queue")
      .update({ status: "running", attempts: (q.attempts ?? 0) + 1, updated_at: nowIso } as never)
      .eq("id", q.id);

    const { data: auto } = await supabaseAdmin
      .from("automations")
      .select("id, workspace_id, graph, published_graph, retry_policy, status")
      .eq("id", q.automation_id)
      .single();
    if (!auto || auto.status === "paused") {
      await supabaseAdmin.from("automation_queue").update({ status: "cancelled" } as never).eq("id", q.id);
      continue;
    }

    const graph = ((auto.published_graph ?? auto.graph) as RuntimeGraph);
    try {
      const result = await executeGraph(
        q.workspace_id, graph, (q.context ?? {}) as RuntimeContext,
        { startNodeId: q.resume_node_id ?? undefined, persistWaits: true, retryPolicy: (auto.retry_policy as RetryPolicy | null) ?? undefined },
      );

      // Merge into the original run row if present, else create a new run
      if (q.run_id) {
        const { data: existingRun } = await supabaseAdmin
          .from("automation_runs").select("context, duration_ms").eq("id", q.run_id).maybeSingle();
        const prior = ((existingRun?.context as { steps?: unknown[] } | null)?.steps ?? []) as unknown[];
        await supabaseAdmin.from("automation_runs").update({
          status: result.status,
          duration_ms: (existingRun?.duration_ms ?? 0) + result.duration_ms,
          context: { steps: [...prior, ...result.steps] } as never,
          error: result.error ?? null,
          resume_node_id: result.resume_node_id ?? null,
          next_resume_at: result.resume_at ?? null,
        } as never).eq("id", q.run_id);
      }

      if (result.status === "paused" && result.resume_node_id && result.resume_at) {
        await supabaseAdmin.from("automation_queue").insert({
          workspace_id: q.workspace_id,
          automation_id: q.automation_id,
          run_id: q.run_id,
          resume_node_id: result.resume_node_id,
          resume_at: result.resume_at,
          context: (result.context ?? {}) as never,
          status: "pending",
        } as never);
      }
      await supabaseAdmin.from("automation_queue").update({ status: "done" } as never).eq("id", q.id);
      processed++;
    } catch (e) {
      failed++;
      await supabaseAdmin.from("automation_queue").update({
        status: (q.attempts ?? 0) >= 4 ? "failed" : "pending",
        last_error: (e as Error).message,
        resume_at: new Date(Date.now() + 60_000 * Math.pow(2, q.attempts ?? 0)).toISOString(),
      } as never).eq("id", q.id);
    }
  }

  return { processed, failed };
}
