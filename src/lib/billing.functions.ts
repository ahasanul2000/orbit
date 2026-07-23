import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PLAN_CODES = ["trial", "starter", "professional", "business", "enterprise", "free", "pro"] as const;

const workspaceIdInput = z.object({ workspaceId: z.string().uuid() });

/** List all publicly available plans (catalog). */
export const listPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("plans")
      .select("*")
      .eq("is_public", true)
      .order("sort_order", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Snapshot of a workspace's active plan + limits. */
export const getPlanSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => workspaceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("workspace_plan_snapshot", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw new Error(error.message);
    return rows?.[0] ?? null;
  });

/** Fetch current-period usage counters for a workspace. */
export const getUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => workspaceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const periodStart = new Date();
    periodStart.setUTCDate(1);
    periodStart.setUTCHours(0, 0, 0, 0);
    const { data: rows, error } = await context.supabase
      .from("usage_counters")
      .select("metric, value, period_start")
      .eq("workspace_id", data.workspaceId)
      .eq("period_start", periodStart.toISOString().slice(0, 10));
    if (error) throw new Error(error.message);
    const counters: Record<string, number> = {};
    for (const r of rows ?? []) counters[r.metric] = Number(r.value);
    return counters;
  });

/** Change a workspace's plan (owner/admin only). Stub — real payment provider hookup lands in Phase 2. */
export const changePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        planCode: z.enum(PLAN_CODES),
        interval: z.enum(["monthly", "yearly"]).default("monthly"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("change_workspace_plan", {
      _workspace_id: data.workspaceId,
      _plan_code: data.planCode,
      _interval: data.interval,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Increment a usage counter server-side. Callers should invoke this from a server fn that gates the resource. */
export const trackUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        metric: z.string().min(1).max(64),
        delta: z.number().int().positive().max(1_000_000).default(1),
        metadata: z.record(z.string(), z.any()).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: newVal, error } = await context.supabase.rpc("increment_usage", {
      _workspace_id: data.workspaceId,
      _metric: data.metric,
      _delta: data.delta,
      _metadata: data.metadata ?? {},
    });
    if (error) throw new Error(error.message);
    return { value: Number(newVal ?? 0) };
  });

/** Recent invoices (Phase 2 will populate this table via Stripe webhooks). */
export const listInvoices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => workspaceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    // Invoices table lands in Phase 2. For now return empty so UI degrades gracefully.
    const { data: rows } = await context.supabase
      .from("plans")
      .select("id")
      .limit(0);
    void rows;
    void data;
    return [] as Array<{ id: string; number: string; total_cents: number; status: string; created_at: string; hosted_invoice_url: string | null }>;
  });
