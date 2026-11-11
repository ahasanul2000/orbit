import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const PLAN_CODES = ["trial", "starter", "professional", "business", "enterprise", "free", "pro"] as const;

const workspaceIdInput = z.object({ workspaceId: z.string().uuid() });

/** List all publicly available plans (catalog). Publicly accessible without auth. */
export const listPlans = createServerFn({ method: "GET" })
  .handler(async () => {
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    const { data, error } = await orbitAdmin
      .from("plans")
      .select("*")
      .eq("is_public", true)
      .order("sort_order", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Snapshot of a workspace's active plan + limits. Auto-downgrades expired subscriptions to free. */
export const getPlanSnapshot = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => workspaceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    const { sql } = await import("@/lib/db.server");
    // Auto-downgrade expired subscriptions to free when period has ended
    try {
      await sql(`
        UPDATE public.subscriptions s
        SET plan = 'free',
            plan_id = (SELECT id FROM public.plans WHERE code = 'free' LIMIT 1),
            status = 'active',
            billing_interval = 'monthly',
            cancel_at_period_end = false,
            updated_at = NOW()
        WHERE s.workspace_id = $1
          AND s.plan::text != 'free'
          AND s.current_period_end IS NOT NULL
          AND s.current_period_end < NOW();

        UPDATE public.workspaces w
        SET plan = 'free',
            updated_at = NOW()
        WHERE w.id = $1
          AND w.plan::text != 'free'
          AND EXISTS (
            SELECT 1 FROM public.subscriptions s
            WHERE s.workspace_id = w.id
              AND s.current_period_end IS NOT NULL
              AND s.current_period_end < NOW()
          );
      `, [data.workspaceId]);
    } catch (e) {
      console.warn("[getPlanSnapshot] auto-downgrade check failed:", e);
    }

    const { data: rows, error } = await context.orbit.rpc("workspace_plan_snapshot", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw new Error(error.message);
    const snap = rows?.[0] ?? null;
    if (!snap) return null;

    const { rows: subRows } = await sql(`
      SELECT has_used_trial, trial_ends_at
      FROM public.subscriptions
      WHERE workspace_id = $1
      LIMIT 1;
    `, [data.workspaceId]);

    const hasUsedTrial = Boolean(
      subRows[0]?.has_used_trial ||
      subRows[0]?.trial_ends_at ||
      snap.trial_ends_at ||
      snap.plan_code === "trial"
    );

    const { rows: wsRows } = await sql(`
      SELECT has_purchased_sub_system, active_billing_mode, sub_system_valid_until
      FROM public.workspaces
      WHERE id = $1
      LIMIT 1;
    `, [data.workspaceId]);

    const ws = wsRows[0];
    const hasPurchasedSubSystem = Boolean(ws?.has_purchased_sub_system);
    const activeBillingMode = (ws?.active_billing_mode ?? "plan") as "plan" | "subscription";
    const subSystemValidUntil = ws?.sub_system_valid_until ?? null;
    const isSubSystemValid = subSystemValidUntil ? new Date(subSystemValidUntil).getTime() >= Date.now() : false;
    const subSystemStatus = !hasPurchasedSubSystem ? "inactive" : isSubSystemValid ? "active" : "overdue";

    const { rows: setRows } = await sql(`
      SELECT key, value FROM public.platform_settings 
      WHERE key IN (
        'sub_system_enabled',
        'sub_system_name',
        'sub_system_description',
        'sub_system_onetime_fee',
        'sub_system_monthly_fee'
      );
    `);
    const setMap: Record<string, any> = {};
    for (const r of setRows) {
      setMap[r.key] = (r.value as any)?.value ?? (r.value as any);
    }
    const subSystemConfig = {
      enabled: String(setMap["sub_system_enabled"]) === "true",
      name: String(setMap["sub_system_name"] || "Special System License"),
      description: String(setMap["sub_system_description"] || "Lifetime access license with first month subscription free."),
      onetime_fee: parseInt(String(setMap["sub_system_onetime_fee"] || "5000"), 10) || 5000,
      monthly_fee: parseInt(String(setMap["sub_system_monthly_fee"] || "1000"), 10) || 1000,
    };

    return {
      ...snap,
      has_used_trial: hasUsedTrial,
      has_purchased_sub_system: hasPurchasedSubSystem,
      active_billing_mode: activeBillingMode,
      sub_system_valid_until: subSystemValidUntil,
      sub_system_status: subSystemStatus,
      sub_system_config: subSystemConfig,
    };
  });

/** Public details about the subscription system for landing page and unauthenticated views. */
export const getSubscriptionSystemPublicInfo = createServerFn({ method: "GET" })
  .handler(async () => {
    const { sql } = await import("@/lib/db.server");
    const res = await sql(`
      SELECT key, value FROM public.platform_settings 
      WHERE key IN (
        'sub_system_enabled',
        'sub_system_name',
        'sub_system_description',
        'sub_system_onetime_fee',
        'sub_system_monthly_fee'
      );
    `);
    const map: Record<string, any> = {};
    for (const r of res.rows) {
      map[r.key] = (r.value as any)?.value ?? (r.value as any);
    }
    const onetimeFee = parseInt(String(map["sub_system_onetime_fee"] || "5000"), 10) || 5000;
    const monthlyFee = parseInt(String(map["sub_system_monthly_fee"] || "1000"), 10) || 1000;
    return {
      enabled: String(map["sub_system_enabled"]) === "true",
      name: String(map["sub_system_name"] || "Special System License"),
      description: String(map["sub_system_description"] || "Lifetime access license with first month subscription free."),
      onetime_fee: onetimeFee,
      monthly_fee: monthlyFee,
      onetimeFee,
      monthlyFee,
    };
  });

/** Toggle a workspace's active billing mode between 'plan' and 'subscription'. Only allowed if workspace purchased sub system. */
export const toggleWorkspaceBillingMode = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      workspaceId: z.string().uuid(),
      mode: z.enum(["plan", "subscription"]),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { sql } = await import("@/lib/db.server");
    const { data: mem } = await context.orbit
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (
      (!mem || !["owner", "admin"].includes(mem.role)) &&
      // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
      !(await (await import("@/features/users/access.server")).isPlatformAdmin(context.userId))
    ) {
      throw new Error("Only workspace owners or admins can switch the active billing mode.");
    }

    const wsRes = await sql(`
      SELECT has_purchased_sub_system FROM public.workspaces WHERE id = $1 LIMIT 1;
    `, [data.workspaceId]);
    if (!wsRes.rows[0]?.has_purchased_sub_system) {
      throw new Error("You must purchase the subscription package before switching to subscription mode.");
    }

    await sql(`
      UPDATE public.workspaces 
      SET active_billing_mode = $1, updated_at = NOW() 
      WHERE id = $2;
    `, [data.mode, data.workspaceId]);

    return { ok: true, mode: data.mode };
  });

/** Fetch current-period usage counters for a workspace. */
export const getUsage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => workspaceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    const periodStart = new Date();
    periodStart.setUTCDate(1);
    periodStart.setUTCHours(0, 0, 0, 0);
    const { data: rows, error } = await context.orbit
      .from("usage_counters")
      .select("metric, value, period_start")
      .eq("workspace_id", data.workspaceId)
      .eq("period_start", periodStart.toISOString().slice(0, 10));
    if (error) throw new Error(error.message);
    const counters: Record<string, number> = {};
    for (const r of rows ?? []) counters[r.metric] = Number(r.value);

    // Live catalog items count for inventory_items metric
    const { count: catalogCount } = await context.orbit
      .from("catalog_items")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", data.workspaceId);
    counters["inventory_items"] = catalogCount ?? 0;

    return counters;
  });

/** Change a workspace's plan (owner/admin only). Blocks premature downgrade to free while paid plan is active, and prevents reusing trial. */
export const changePlan = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "billing");
    const { sql } = await import("@/lib/db.server");

    // 1. One-time Free Trial enforcement:
    // If attempting to switch to trial, check if the workspace has already used the trial
    if (data.planCode === "trial") {
      const trialCheck = await sql(`
        SELECT s.has_used_trial, s.trial_ends_at, s.plan
        FROM public.subscriptions s
        WHERE s.workspace_id = $1
        LIMIT 1;
      `, [data.workspaceId]);

      const sub = trialCheck.rows[0];
      if (sub && (sub.has_used_trial || sub.trial_ends_at || sub.plan === "trial")) {
        throw new Error(
          "You have already used the 14-day free trial on this workspace. Reclaiming the free trial is not permitted."
        );
      }
    }

    // 2. If attempting to switch to free or trial, verify whether the workspace has an active paid plan
    if (data.planCode === "free" || data.planCode === "trial") {
      const subRes = await sql(`
        SELECT s.plan, s.status, s.current_period_end, p.name AS plan_name, p.price_monthly_cents
        FROM public.subscriptions s
        LEFT JOIN public.plans p ON p.code = s.plan::text
        WHERE s.workspace_id = $1
        LIMIT 1;
      `, [data.workspaceId]);

      const currentSub = subRes.rows[0];
      if (currentSub) {
        const isPaid = (currentSub.price_monthly_cents ?? 0) > 0 || (currentSub.plan !== "free" && currentSub.plan !== "trial");
        const isStillActive = currentSub.status === "active" && currentSub.current_period_end && new Date(currentSub.current_period_end).getTime() > Date.now();

        if (isPaid && isStillActive) {
          const endDateStr = new Date(currentSub.current_period_end).toLocaleDateString("en-US", {
            year: "numeric", month: "short", day: "numeric"
          });
          throw new Error(
            `Your current ${currentSub.plan_name || currentSub.plan} plan is active until ${endDateStr}. Downgrading while active is not permitted. It will automatically downgrade to Free upon expiry.`
          );
        }
      }
    }

    const { error } = await context.orbit.rpc("change_workspace_plan", {
      _workspace_id: data.workspaceId,
      _plan_code: data.planCode,
      _interval: data.interval,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Increment a usage counter server-side. Callers should invoke this from a server fn that gates the resource. */
export const trackUsage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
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
    const { data: newVal, error } = await context.orbit.rpc("increment_usage", {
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
  .middleware([requireOrbitAuth])
  .inputValidator((input) => workspaceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "billing");
    // Invoices table lands in Phase 2. For now return empty so UI degrades gracefully.
    const { data: rows } = await context.orbit
      .from("plans")
      .select("id")
      .limit(0);
    void rows;
    void data;
    return [] as Array<{ id: string; number: string; total_cents: number; status: string; created_at: string; hosted_invoice_url: string | null }>;
  });
