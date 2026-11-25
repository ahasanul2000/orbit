import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { OrbitClient } from "@/integrations/orbit/client.server";
import type { Database } from "@/integrations/orbit/types";

export type PlatformRole = "super_admin";

const PLATFORM_ROLE_PRIORITY: PlatformRole[] = [
  "super_admin",
];

async function getPlatformRoles(
  orbit: OrbitClient<Database>,
  userId: string,
): Promise<PlatformRole[]> {
  const { data, error } = await orbit
    .from("platform_admins")
    .select("role")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  const assigned = new Set(
    (data ?? []).map((row: any) => row.role as PlatformRole),
  );
  return PLATFORM_ROLE_PRIORITY.filter((role) => assigned.has(role));
}

async function requirePlatformAdmin(
  context: { orbit: OrbitClient<Database>; userId: string },
  requiredRole?: PlatformRole,
) {
  const roles = await getPlatformRoles(context.orbit, context.userId);
  if (!roles.length || (requiredRole && !roles.includes(requiredRole))) {
    throw new Error("forbidden");
  }
  return roles;
}

/** Check if the caller is any kind of platform admin. */
export const getPlatformRole = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const roles = await getPlatformRoles(context.orbit, context.userId);
    return roles.length ? { role: roles[0], roles } : null;
  });

export const claimSuperAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.orbit.rpc("claim_super_admin");
    if (error) throw new Error(error.message);
    return data;
  });

export const getAdminStats = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const { data, error } = await context.orbit.rpc("admin_platform_stats");
    if (error) throw new Error(error.message);
    return data as {
      workspaces_total: number;
      workspaces_new_30d: number;
      users_total: number;
      users_new_30d: number;
      subs_active: number;
      subs_trialing: number;
      subs_past_due: number;
      mrr_cents: number;
      plan_breakdown: Record<string, number>;
    };
  });

export const listAdminWorkspaces = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).default(0),
      search: z.string().trim().max(120).optional(),
    }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const res = await sql(`
      SELECT w.id, w.name, w.slug, w.plan::text, w.owner_id,
             COALESCE(pr.email, u.email) AS owner_email,
             (SELECT count(*) FROM public.workspace_members m WHERE m.workspace_id = w.id) AS member_count,
             w.created_at, COALESCE(w.status, s.status::text, 'active') AS subscription_status,
             w.has_purchased_sub_system, w.active_billing_mode, w.sub_system_valid_until,
             (CASE
                WHEN w.active_billing_mode = 'subscription' THEN (
                  SELECT COALESCE(value->>'value', 'Special System License')
                  FROM public.platform_settings WHERE key = 'sub_system_name' LIMIT 1
                )
                ELSE COALESCE(p.name, initcap(COALESCE(p.code, w.plan::text, 'free')))
              END) AS plan_name
      FROM public.workspaces w
      LEFT JOIN auth.users u ON u.id = w.owner_id
      LEFT JOIN public.profiles pr ON pr.id = w.owner_id
      LEFT JOIN public.subscriptions s ON s.workspace_id = w.id
      LEFT JOIN public.plans p ON p.id = COALESCE(s.plan_id, (SELECT id FROM public.plans WHERE code = w.plan::text LIMIT 1))
      WHERE $1::text IS NULL OR w.name ILIKE '%'||$1||'%' OR pr.email ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%'
      ORDER BY w.created_at DESC
      LIMIT $2 OFFSET $3;
    `, [data.search || null, data.limit, data.offset]);
    return res.rows ?? [];
  });

export const listAdminUsers = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).default(0),
      search: z.string().trim().max(120).optional(),
    }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const res = await sql(
      `SELECT 
        u.id, 
        u.email::text, 
        pr.full_name, 
        u.created_at,
        (SELECT count(*) FROM public.workspace_members m WHERE m.user_id = u.id)::int AS workspace_count,
        EXISTS(SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = u.id) AS is_platform_admin,
        EXISTS(SELECT 1 FROM public.workspaces w WHERE w.owner_id = u.id) AS is_workspace_owner,
        (
          SELECT json_agg(json_build_object(
            'workspace_id', wm.workspace_id,
            'workspace_name', w.name,
            'member_role', wm.role,
            'role_title', wm.role_title,
            'owner_id', w.owner_id,
            'owner_name', COALESCE(op.full_name, ow.email),
            'owner_email', ow.email
          ))
          FROM public.workspace_members wm
          JOIN public.workspaces w ON wm.workspace_id = w.id
          LEFT JOIN auth.users ow ON w.owner_id = ow.id
          LEFT JOIN public.profiles op ON w.owner_id = op.id
          WHERE wm.user_id = u.id AND (wm.role != 'owner' OR w.owner_id != u.id)
        ) AS sub_user_workspaces
      FROM auth.users u
      LEFT JOIN public.profiles pr ON pr.id = u.id
      WHERE ($1::text IS NULL OR u.email ILIKE '%'||$1||'%' OR pr.full_name ILIKE '%'||$1||'%')
      ORDER BY u.created_at DESC
      LIMIT $2 OFFSET $3`,
      [data.search ? data.search : null, data.limit, data.offset],
    );
    return res.rows ?? [];
  });

export const listAdminSubscriptions = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).default(0),
    }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const res = await sql(
      `SELECT 
        w.id AS workspace_id,
        w.name AS workspace_name,
        COALESCE(pr.email, u.email) AS owner_email,
        w.has_purchased_sub_system,
        w.active_billing_mode,
        w.sub_system_valid_until,
        (CASE
           WHEN w.active_billing_mode = 'subscription' THEN 'special_sub'
           ELSE COALESCE(p.code, w.plan::text, 'free')
         END) AS plan_code,
        (CASE
           WHEN w.active_billing_mode = 'subscription' THEN (
             SELECT COALESCE(value->>'value', 'Special System License')
             FROM public.platform_settings WHERE key = 'sub_system_name' LIMIT 1
           )
           ELSE COALESCE(p.name, initcap(COALESCE(p.code, w.plan::text, 'free')))
         END) AS plan_name,
        (CASE
           WHEN w.active_billing_mode = 'subscription' THEN (
             CASE
               WHEN w.sub_system_valid_until IS NULL OR w.sub_system_valid_until < NOW() THEN 'past_due'
               ELSE 'active'
             END
           )
           ELSE COALESCE(s.status::text, w.status::text, 'active')
         END) AS status,
        (CASE
           WHEN w.active_billing_mode = 'subscription' THEN 'monthly'
           ELSE COALESCE(s.billing_interval, 'monthly')
         END) AS billing_interval,
        (CASE
           WHEN w.active_billing_mode = 'subscription' THEN w.sub_system_valid_until
           ELSE s.current_period_end
         END) AS current_period_end,
        s.trial_ends_at,
        (CASE 
           WHEN w.active_billing_mode = 'subscription' THEN (
             CASE 
               WHEN EXISTS (
                 SELECT 1 FROM public.invoices inv 
                 WHERE inv.workspace_id = w.id 
                   AND inv.gateway = 'sslcommerz' 
                   AND inv.status = 'paid'
                   AND inv.amount_cents > 0
                   AND inv.created_at >= NOW() - INTERVAL '35 days'
               ) THEN (
                 SELECT COALESCE((value->>'value')::int, 1000)
                 FROM public.platform_settings WHERE key = 'sub_system_monthly_fee' LIMIT 1
               )
               ELSE 0
             END
           )
           WHEN s.provider IS NULL OR s.provider = 'admin' OR s.provider = 'manual' THEN 0
           WHEN s.billing_interval = 'yearly' THEN (p.price_yearly_cents / 12)
           ELSE COALESCE(p.price_monthly_cents, 0)
         END)::int AS mrr_cents
      FROM public.workspaces w
      LEFT JOIN auth.users u ON u.id = w.owner_id
      LEFT JOIN public.profiles pr ON pr.id = w.owner_id
      LEFT JOIN public.subscriptions s ON s.workspace_id = w.id
      LEFT JOIN public.plans p ON p.id = COALESCE(s.plan_id, (SELECT id FROM public.plans WHERE code = w.plan::text LIMIT 1))
      WHERE w.status != 'deleted'
      ORDER BY COALESCE(s.updated_at, w.updated_at) DESC
      LIMIT $1 OFFSET $2`,
      [data.limit, data.offset]
    );
    return res.rows ?? [];
  });

export const listPlatformAdmins = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.orbit.rpc("admin_platform_admins");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const grantPlatformAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      userId: z.string().uuid(),
      role: z.enum(["super_admin"]).default("super_admin"),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.rpc("grant_platform_admin", {
      _user_id: data.userId, _role: data.role,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const revokePlatformAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      userId: z.string().uuid(),
      role: z.enum(["super_admin"]).default("super_admin"),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context, "super_admin").catch(() => {
      throw new Error("Only super admins can revoke platform owners");
    });

    const { data: owners, error: listErr } = await context.orbit
      .from("platform_admins")
      .select("user_id, created_at")
      .eq("role", data.role)
      .order("created_at", { ascending: true });

    if (!listErr && owners) {
      if (owners.length <= 1) {
        throw new Error("At least one platform owner is required. This account cannot be removed.");
      }
      if (owners[0]?.user_id === data.userId) {
        throw new Error("The primary super admin cannot be removed.");
      }
    }

    const { error } = await context.orbit.rpc("revoke_platform_admin", {
      _user_id: data.userId, _role: data.role,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Create a brand-new admin user (auth account + platform_admins row).
 * Only super admins can call this; existing non-admin users can NEVER be promoted.
 */
export const createPlatformAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      email: z.string().email(),
      password: z.string().min(8).max(72),
      fullName: z.string().trim().min(1).max(120).optional(),
      role: z.enum(["super_admin"]).default("super_admin"),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context, "super_admin").catch(() => {
      throw new Error("Only super admins can create admin users");
    });

    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    const { data: created, error: createErr } = await orbitAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName ?? data.email.split("@")[0] },
    });
    if (createErr) throw new Error(createErr.message);
    const newUserId = created.user?.id;
    if (!newUserId) throw new Error("Failed to create user");

    const { error: grantErr } = await orbitAdmin
      .from("platform_admins")
      .insert({ user_id: newUserId, role: data.role, created_by: context.userId });
    if (grantErr) {
      await orbitAdmin.auth.admin.deleteUser(newUserId).catch(() => { });
      throw new Error(grantErr.message);
    }
    return { ok: true, userId: newUserId };
  });

/* ─── new: plans / audit / workspace controls ─── */

export async function logAuditEvent(params: {
  actorId?: string | null;
  workspaceId?: string | null;
  action: string;
  target?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    await orbitAdmin.from("audit_logs").insert({
      actor_id: params.actorId || null,
      workspace_id: params.workspaceId || null,
      action: params.action,
      target: params.target || null,
      metadata: params.metadata || {},
    });
  } catch (err) {
    console.warn("[audit_log] failed to record audit event:", err);
  }
}

export const listAdminAuditLogs = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      limit: z.number().int().min(1).max(500).default(200),
      offset: z.number().int().min(0).default(0),
    }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const query = `
      SELECT 
        a.id, 
        a.workspace_id, 
        w.name AS workspace_name, 
        a.actor_id, 
        u.email AS actor_email, 
        a.action, 
        a.target, 
        a.metadata, 
        a.created_at
      FROM public.audit_logs a
      LEFT JOIN public.workspaces w ON w.id = a.workspace_id
      LEFT JOIN auth.users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC
      LIMIT $1 OFFSET $2;
    `;
    const res = await sql(query, [data.limit, data.offset]);
    return res.rows ?? [];
  });

export const listAdminPlans = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.orbit.rpc("admin_list_plans");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getGlobalTrialDays = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const { data } = await context.orbit
      .from("platform_settings")
      .select("value")
      .eq("key", "global_trial_days")
      .maybeSingle();
    const raw = (data?.value as any)?.value ?? (data?.value as any) ?? "14";
    const num = parseInt(String(raw), 10);
    return isNaN(num) ? 14 : num;
  });

export const updateGlobalTrialDays = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      trial_days: z.number().int().min(0).max(365),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { error } = await context.orbit.rpc("admin_set_platform_setting", {
      _key: "global_trial_days",
      _value: { value: String(data.trial_days) } as never,
      _is_secret: false,
    } as never);
    if (error) throw new Error(error.message);
    return { success: true, trial_days: data.trial_days };
  });

export const getSubscriptionSystemAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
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
      const val = (r.value as any)?.value ?? (r.value as any);
      map[r.key] = val;
    }
    return {
      enabled: String(map['sub_system_enabled']) === 'true',
      name: String(map['sub_system_name'] || 'Special System License'),
      description: String(map['sub_system_description'] || 'Lifetime access license with first month subscription free.'),
      onetime_fee: parseInt(String(map['sub_system_onetime_fee'] || '5000'), 10) || 5000,
      monthly_fee: parseInt(String(map['sub_system_monthly_fee'] || '1000'), 10) || 1000,
    };
  });

export const updateSubscriptionSystemAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      enabled: z.boolean(),
      name: z.string().trim().min(1).max(120),
      description: z.string().trim().max(500).optional(),
      onetime_fee: z.number().int().min(0),
      monthly_fee: z.number().int().min(0),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const settings = [
      { key: 'sub_system_enabled', val: String(data.enabled) },
      { key: 'sub_system_name', val: data.name },
      { key: 'sub_system_description', val: data.description || '' },
      { key: 'sub_system_onetime_fee', val: String(data.onetime_fee) },
      { key: 'sub_system_monthly_fee', val: String(data.monthly_fee) },
    ];
    for (const s of settings) {
      await sql(`
        INSERT INTO public.platform_settings (key, value, is_secret, updated_at)
        VALUES ($1, $2, false, NOW())
        ON CONFLICT (key) DO UPDATE 
        SET value = $2, updated_at = NOW();
      `, [s.key, JSON.stringify({ value: s.val })]);
    }
    return { success: true, settings: data };
  });

const numOrNull = z.number().int().nullable().optional();
export const updateAdminPlan = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(500).optional().nullable(),
      is_public: z.boolean().optional(),
      price_monthly_cents: numOrNull,
      price_yearly_cents: numOrNull,
      limit_monthly_messages: numOrNull,
      limit_ai_tokens: numOrNull,
      limit_automations: numOrNull,
      limit_campaigns: numOrNull,
      limit_inventory_items: numOrNull,
      // Optional fallback fields
      limit_team_members: numOrNull,
      limit_contacts: numOrNull,
      limit_storage_mb: numOrNull,
      limit_kb_mb: numOrNull,
      limit_channels: numOrNull,
      trial_days: numOrNull,
      sort_order: numOrNull,
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const res = await sql(
      `UPDATE public.plans SET
        name = COALESCE($2::text, name),
        description = CASE WHEN ($3::text) IS NOT NULL THEN $3::text ELSE description END,
        is_public = COALESCE($4::boolean, is_public),
        price_monthly_cents = COALESCE($5::integer, price_monthly_cents),
        price_yearly_cents = COALESCE($6::integer, price_yearly_cents),
        limit_monthly_messages = COALESCE($7::integer, limit_monthly_messages),
        limit_ai_tokens = COALESCE($8::integer, limit_ai_tokens),
        limit_automations = COALESCE($9::integer, limit_automations),
        limit_campaigns = COALESCE($10::integer, limit_campaigns),
        limit_inventory_items = COALESCE($11::integer, limit_inventory_items),
        limit_storage_mb = COALESCE($12::integer, limit_storage_mb),
        limit_team_members = COALESCE($13::integer, limit_team_members),
        limit_contacts = COALESCE($14::integer, limit_contacts),
        limit_kb_mb = COALESCE($15::integer, limit_kb_mb),
        limit_channels = COALESCE($16::integer, limit_channels),
        trial_days = COALESCE($17::integer, trial_days),
        sort_order = COALESCE($18::integer, sort_order),
        updated_at = NOW()
      WHERE id = $1::uuid
      RETURNING *`,
      [
        data.id,
        data.name ?? null,
        data.description !== undefined ? data.description : null,
        data.is_public ?? null,
        data.price_monthly_cents ?? null,
        data.price_yearly_cents ?? null,
        data.limit_monthly_messages ?? null,
        data.limit_ai_tokens ?? null,
        data.limit_automations ?? null,
        data.limit_campaigns ?? null,
        data.limit_inventory_items ?? null,
        data.limit_storage_mb ?? null,
        data.limit_team_members ?? null,
        data.limit_contacts ?? null,
        data.limit_kb_mb ?? null,
        data.limit_channels ?? null,
        data.trial_days ?? null,
        data.sort_order ?? null,
      ]
    );
    return res.rows[0];
  });

export const createAdminPlan = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      code: z.string().trim().min(1).max(64),
      name: z.string().trim().min(1).max(120),
      description: z.string().trim().max(500).optional().nullable(),
      is_public: z.boolean().default(true),
      price_monthly_cents: z.number().int().min(0).default(0),
      price_yearly_cents: z.number().int().min(0).default(0),
      limit_monthly_messages: z.number().int().min(0).default(500),
      limit_ai_tokens: z.number().int().min(0).default(10000),
      limit_automations: z.number().int().min(0).default(1),
      limit_campaigns: z.number().int().min(0).default(1),
      limit_inventory_items: z.number().int().default(50),
      limit_storage_mb: z.number().int().default(100),
      currency: z.string().default("BDT"),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");

    const cleanCode = data.code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-");
    if (!cleanCode) throw new Error("Plan code must contain at least one valid character.");

    const existing = await sql(`SELECT id FROM public.plans WHERE code = $1 LIMIT 1`, [cleanCode]);
    if (existing.rows.length > 0) {
      throw new Error(`A plan with code "${cleanCode}" already exists. Please pick a different unique code.`);
    }

    const res = await sql(
      `INSERT INTO public.plans (
        code, name, description, is_public,
        price_monthly_cents, price_yearly_cents,
        limit_monthly_messages, limit_ai_tokens,
        limit_automations, limit_campaigns,
        limit_inventory_items, limit_storage_mb,
        limit_team_members, limit_contacts, limit_channels, limit_kb_mb,
        currency, features
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6,
        $7, $8,
        $9, $10,
        $11, $12,
        -1, -1, -1, -1,
        $13, '[]'::jsonb
      ) RETURNING *`,
      [
        cleanCode,
        data.name,
        data.description || null,
        data.is_public,
        data.price_monthly_cents,
        data.price_yearly_cents,
        data.limit_monthly_messages,
        data.limit_ai_tokens,
        data.limit_automations,
        data.limit_campaigns,
        data.limit_inventory_items,
        data.limit_storage_mb,
        data.currency || "BDT",
      ]
    );

    return res.rows[0];
  });

export const deleteAdminPlan = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const planRes = await sql(`SELECT id, code, name FROM public.plans WHERE id = $1 LIMIT 1`, [data.id]);
    if (planRes.rows.length === 0) throw new Error("Plan not found");
    const plan = planRes.rows[0];

    const subsRes = await sql(`SELECT id FROM public.subscriptions WHERE plan_code = $1 LIMIT 1`, [plan.code]);
    if (subsRes.rows.length > 0) {
      throw new Error(`Cannot delete plan "${plan.name}" because active subscriptions are using it. You can set it to Private instead.`);
    }

    const wsRes = await sql(`SELECT id FROM public.workspaces WHERE plan_code = $1 LIMIT 1`, [plan.code]);
    if (wsRes.rows.length > 0) {
      throw new Error(`Cannot delete plan "${plan.name}" because workspaces are assigned to it. You can set it to Private instead.`);
    }

    await sql(`DELETE FROM public.plans WHERE id = $1`, [data.id]);
    return { ok: true };
  });

export const setWorkspacePlan = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      workspaceId: z.string().uuid(),
      planCode: z.string().min(1),
      interval: z.enum(["monthly", "yearly"]).default("monthly"),
      status: z.enum(["active", "trialing", "past_due", "canceled", "incomplete"]).default("active"),
      subSystemEnabled: z.boolean().optional(),
      activeBillingMode: z.enum(["plan", "subscription"]).optional(),
      subSystemValidUntil: z.string().nullable().optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { sql } = await import("@/lib/db.server");
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    // Fetch existing workspace state prior to updates
    const prevWsRes = await sql(`
      SELECT id, plan, status, has_purchased_sub_system, active_billing_mode, sub_system_valid_until
      FROM public.workspaces
      WHERE id = $1
    `, [data.workspaceId]);
    const prevWs = prevWsRes.rows[0];

    // Fetch current subscription system package name
    const subNameRes = await sql(`
      SELECT COALESCE(value->>'value', 'Special System License') AS name
      FROM public.platform_settings 
      WHERE key = 'sub_system_name' 
      LIMIT 1;
    `);
    const subSystemName = subNameRes.rows[0]?.name || "Special System License";

    const { error } = await context.orbit.rpc("admin_set_workspace_plan", {
      _workspace_id: data.workspaceId,
      _plan_code: data.planCode,
      _interval: data.interval,
      _status: data.status,
    });
    if (error) throw new Error(error.message);

    if (data.subSystemEnabled !== undefined || data.activeBillingMode !== undefined || data.subSystemValidUntil !== undefined) {
      await sql(`
        UPDATE public.workspaces
        SET has_purchased_sub_system = COALESCE($1, has_purchased_sub_system),
            active_billing_mode = COALESCE($2, active_billing_mode),
            sub_system_valid_until = CASE 
              WHEN $3::text IS NOT NULL AND $3::text != '' THEN $3::timestamptz 
              ELSE sub_system_valid_until 
            END,
            updated_at = NOW()
        WHERE id = $4;
      `, [
        data.subSystemEnabled !== undefined ? data.subSystemEnabled : null,
        data.activeBillingMode || null,
        data.subSystemValidUntil || null,
        data.workspaceId,
      ]);
    }

    const wasSubPurchased = Boolean(prevWs?.has_purchased_sub_system);
    const isNowSubPurchased = Boolean(data.subSystemEnabled !== undefined ? data.subSystemEnabled : prevWs?.has_purchased_sub_system);
    const isSubActiveMode = (data.activeBillingMode || prevWs?.active_billing_mode) === "subscription";

    const prevDateMs = prevWs?.sub_system_valid_until ? new Date(prevWs.sub_system_valid_until).getTime() : 0;
    const newDateMs = data.subSystemValidUntil ? new Date(data.subSystemValidUntil).getTime() : 0;

    // Check if subscription was enabled/purchased for the first time by admin
    const isFirstTimeSubActivation = !wasSubPurchased && isNowSubPurchased;

    // Check if validity was extended: was already purchased/enabled and new validity date is extended
    const isSubTimeExtended = (wasSubPurchased || isNowSubPurchased) &&
      newDateMs > 0 &&
      (!prevDateMs || newDateMs > prevDateMs + 60000);

    const makeInvNumber = () =>
      `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-ADM-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    if (isFirstTimeSubActivation) {
      // 1st time subscription activation by super admin: 0 BDT invoice showing the Plan name
      await (orbitAdmin as any).from("invoices").insert({
        workspace_id: data.workspaceId,
        number: makeInvNumber(),
        gateway: "admin_manual",
        amount_cents: 0,
        currency: "BDT",
        status: "paid",
        plan_code: subSystemName,
        billing_interval: "one_time",
        paid_at: new Date().toISOString(),
        raw_payload: {
          activated_by: context.userId,
          type: "admin_manual_sub_license",
          note: `${subSystemName} activated by super admin (0 BDT)`,
        },
      });
    } else if (isSubTimeExtended) {
      // 2nd / subsequent time: admin extended subscription time -> generate 0 BDT invoice for tracking with plan_code 'S. Bills'
      await (orbitAdmin as any).from("invoices").insert({
        workspace_id: data.workspaceId,
        number: makeInvNumber(),
        gateway: "admin_manual",
        amount_cents: 0,
        currency: "BDT",
        status: "paid",
        plan_code: "S. Bills",
        billing_interval: "extension",
        paid_at: new Date().toISOString(),
        raw_payload: {
          activated_by: context.userId,
          type: "admin_manual_sub_extension",
          note: "Subscription validity extended by super admin (0 BDT)",
          valid_until: data.subSystemValidUntil,
        },
      });
    } else if (data.status === "active" && !isSubActiveMode && (prevWs?.plan !== data.planCode || prevWs?.status !== "active")) {
      // Standard plan activation / upgrade
      await (orbitAdmin as any).from("invoices").insert({
        workspace_id: data.workspaceId,
        number: makeInvNumber(),
        gateway: "admin_manual",
        amount_cents: 0,
        currency: "BDT",
        status: "paid",
        plan_code: data.planCode,
        billing_interval: data.interval,
        paid_at: new Date().toISOString(),
        raw_payload: {
          activated_by: context.userId,
          type: "admin_manual_activation",
          note: "Plan activated by super admin (0 BDT)",
        },
      });
    }

    await logAuditEvent({
      actorId: context.userId,
      workspaceId: data.workspaceId,
      action: "workspace.plan_changed",
      target: data.planCode,
      metadata: { plan: data.planCode, interval: data.interval, status: data.status },
    });

    return { ok: true };
  });

export const setWorkspaceStatus = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      workspaceId: z.string().uuid(),
      status: z.enum(["active", "canceled", "paused", "trialing"]),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context, "super_admin");
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    // 1. Update status directly on workspaces table
    const wsStatus = data.status === "active" ? "active" : "inactive";
    await (orbitAdmin as any)
      .from("workspaces")
      .update({
        status: wsStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.workspaceId);

    // 2. Fetch workspace plan
    const { data: ws } = await (orbitAdmin as any)
      .from("workspaces")
      .select("plan")
      .eq("id", data.workspaceId)
      .single();
    const planCode = ws?.plan || "free";

    // 3. Find plan_id from plans table
    const { data: planRow } = await (orbitAdmin as any)
      .from("plans")
      .select("id")
      .eq("code", planCode)
      .maybeSingle();

    // 4. Update status on subscriptions table
    const { data: sub } = await orbitAdmin
      .from("subscriptions")
      .select("id")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();

    if (sub) {
      const { error } = await (orbitAdmin as any)
        .from("subscriptions")
        .update({
          status: data.status,
          provider: "admin",
          updated_at: new Date().toISOString(),
        })
        .eq("workspace_id", data.workspaceId);
      if (error) throw new Error(error.message);
    } else if (planRow?.id) {
      const { error } = await (orbitAdmin as any)
        .from("subscriptions")
        .insert({
          workspace_id: data.workspaceId,
          plan: planCode,
          plan_id: planRow.id,
          status: data.status,
          billing_interval: "monthly",
          provider: "admin",
          updated_at: new Date().toISOString(),
        });
      if (error) throw new Error(error.message);
    }

    // 5. If activating, create a 0 BDT invoice so accounting is balanced
    if (data.status === "active") {
      const invNumber = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-ADM-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      await (orbitAdmin as any).from("invoices").insert({
        workspace_id: data.workspaceId,
        number: invNumber,
        gateway: "admin_manual",
        amount_cents: 0,
        currency: "BDT",
        status: "paid",
        plan_code: planCode,
        billing_interval: "monthly",
        paid_at: new Date().toISOString(),
        raw_payload: {
          activated_by: context.userId,
          type: "admin_manual_activation",
          note: "Workspace activated by super admin (0 BDT)",
        },
      });
    }

    await logAuditEvent({
      actorId: context.userId,
      workspaceId: data.workspaceId,
      action: `workspace.status_${data.status}`,
      target: ws?.name || data.workspaceId,
      metadata: { status: data.status, plan: planCode },
    });

    return { ok: true, status: data.status };
  });

export const deleteWorkspace = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ workspaceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.rpc("admin_delete_workspace", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw new Error(error.message);

    await logAuditEvent({
      actorId: context.userId,
      workspaceId: data.workspaceId,
      action: "workspace.deleted",
      target: data.workspaceId,
    });

    return { ok: true };
  });

export const deleteAdminUser = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ userId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context, "super_admin");
    const { sql } = await import("@/lib/db.server");

    if (data.userId === context.userId) {
      throw new Error("You cannot delete your own account from the admin panel");
    }

    const adminCheck = await sql(
      `SELECT 1 FROM public.platform_admins WHERE user_id = $1 LIMIT 1`,
      [data.userId],
    );
    if (adminCheck.rows.length > 0) {
      throw new Error("Cannot delete platform administrators");
    }

    const userRes = await sql(
      `SELECT u.email, p.full_name FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE u.id = $1 LIMIT 1`,
      [data.userId],
    );
    if (!userRes.rows[0]) {
      throw new Error("User not found");
    }
    const targetEmail = userRes.rows[0].email;
    const targetName = userRes.rows[0].full_name || targetEmail;

    // Check workspaces this user belongs to for real-time SSE notification
    const memberWsRes = await sql(
      `SELECT workspace_id FROM public.workspace_members WHERE user_id = $1`,
      [data.userId],
    );

    // If user owns workspaces, cascade delete those workspaces
    const ownedWs = await sql(
      `SELECT id FROM public.workspaces WHERE owner_id = $1`,
      [data.userId],
    );
    for (const ws of ownedWs.rows) {
      await context.orbit.rpc("admin_delete_workspace", { _workspace_id: ws.id });
    }

    // Set foreign keys with NO ACTION to NULL
    await sql(`UPDATE public.contact_segments SET created_by = NULL WHERE created_by = $1`, [data.userId]);
    await sql(`UPDATE public.email_journeys SET created_by = NULL WHERE created_by = $1`, [data.userId]);
    await sql(`UPDATE public.platform_admins SET created_by = NULL WHERE created_by = $1`, [data.userId]);

    // Remove workspace memberships
    await sql(`DELETE FROM public.workspace_members WHERE user_id = $1`, [data.userId]);

    // Delete from auth.users (cascades to profiles, sessions, etc.)
    await sql(`DELETE FROM auth.users WHERE id = $1`, [data.userId]);

    // Broadcast real-time deletion
    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      for (const row of memberWsRes.rows) {
        inboxEvents.emit(`inbox:${row.workspace_id}`, {
          type: "user_deleted",
          userId: data.userId,
        });
      }
    } catch (err) {
      console.warn("[deleteAdminUser] could not broadcast event:", err);
    }

    // Log admin audit
    await logAuditEvent({
      actorId: context.userId,
      action: "user.deleted",
      target: `${targetName} (${targetEmail})`,
      metadata: { deleted_user_id: data.userId, email: targetEmail },
    });

    return { ok: true };
  });

export const getWorkspaceDetail = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ workspaceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit.rpc("admin_workspace_detail", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw new Error(error.message);
    return row as {
      workspace: { id: string; name: string; slug: string; plan: string; created_at: string };
      owner: { email: string | null; full_name: string | null };
      subscription: { status: string; billing_interval: string | null; current_period_end: string | null; trial_ends_at: string | null } | null;
      plan: { code: string; name: string; price_monthly_cents: number } | null;
      members: Array<{ user_id: string; role: string; email: string | null; full_name: string | null }>;
      counts: { contacts: number; conversations: number; messages: number; agents: number };
      usage: Array<{ metric: string; value: number; period_start: string }>;
    };
  });

/* ─── analytics ─── */

export const getRevenueTrend = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ months: z.number().int().min(3).max(24).default(12) }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.orbit.rpc("admin_revenue_trend", { _months: data.months });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Array<{ month: string; mrr_cents: number; active_subs: number; new_subs: number; churned_subs: number }>;
  });

export const getGrowthDaily = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ days: z.number().int().min(7).max(90).default(30) }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.orbit.rpc("admin_growth_daily", { _days: data.days });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Array<{ day: string; new_workspaces: number; new_users: number }>;
  });

export const getAiCostLeaderboard = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.orbit.rpc("admin_ai_cost_leaderboard", { _limit: 20 });
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<{ workspace_id: string; workspace_name: string; tokens: number; messages: number; est_cost_cents: number }>;
  });

/* ─── system health ─── */

export interface SystemHealthDTO {
  db_size_bytes: number;
  table_sizes: Record<string, number>;
  webhooks_24h: { total: number; failed: number };
  automation_runs_24h: { total: number; failed: number };
  messages_24h: number;
  signups_24h: number;
  active_users_24h: number;
  database: {
    status: "healthy" | "degraded" | "down";
    version: string;
    size_bytes: number;
    active_connections: number;
    cache_hit_ratio: number;
    ping_ms: number;
  };
  server: {
    status: "healthy";
    uptime_seconds: number;
    node_version: string;
    memory_heap_used: number;
    memory_heap_total: number;
    memory_rss: number;
  };
  activity_24h: {
    messages_total: number;
    messages_inbound: number;
    messages_outbound: number;
    messages_ai: number;
    active_conversations: number;
    active_users: number;
    signups: number;
    total_users: number;
    total_workspaces: number;
    ai_tokens: number;
    ai_cost_usd: number;
  };
  webhooks_telemetry_24h: {
    channel_inbound: number;
    custom_webhooks: number;
    failed: number;
    total: number;
    success_rate: number;
  };
  channels_summary: Array<{
    provider: string;
    total: number;
    connected: number;
    suspended: number;
    error: number;
  }>;
  table_details: Array<{
    table_name: string;
    row_count: number;
    total_bytes: number;
    table_bytes: number;
    index_bytes: number;
  }>;
}

export const getSystemHealth = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }): Promise<SystemHealthDTO> => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");

    const t0 = Date.now();
    await sql("SELECT 1");
    const pingMs = Date.now() - t0;

    // Database metadata
    const [verRes, sizeRes, connRes, cacheRes] = await Promise.all([
      sql("SELECT version()"),
      sql("SELECT pg_database_size(current_database()) as sz"),
      sql("SELECT count(*) as count FROM pg_stat_activity WHERE datname = current_database()"),
      sql(`
        SELECT round(sum(heap_blks_hit) / nullif(sum(heap_blks_hit) + sum(heap_blks_read), 0) * 100, 2) as ratio
        FROM pg_statio_user_tables
      `),
    ]);

    const rawVer = (verRes.rows[0]?.version as string) || "";
    const dbVersion = rawVer.split(" on ")[0] || "PostgreSQL 18";
    const dbSizeBytes = parseInt((sizeRes.rows[0]?.sz as string) || "0", 10);
    const activeConnections = parseInt((connRes.rows[0]?.count as string) || "1", 10);
    const cacheHitRatio = parseFloat((cacheRes.rows[0]?.ratio as string) || "99.99");

    // 24h Activity queries in parallel
    const [msgRes, convRes, userRes, wsRes, whRes, autoRes, aiRes, integRes, tablesRes] = await Promise.all([
      sql(`
        SELECT
          count(*) as total_24h,
          count(*) FILTER (WHERE direction = 'inbound') as inbound_24h,
          count(*) FILTER (WHERE direction = 'outbound') as outbound_24h,
          count(*) FILTER (WHERE is_ai = true) as ai_24h
        FROM messages
        WHERE created_at > now() - interval '24 hours'
      `),
      sql(`
        SELECT count(DISTINCT conversation_id) as active_convs
        FROM messages
        WHERE created_at > now() - interval '24 hours'
      `),
      sql(`
        SELECT
          count(*) as total,
          count(*) FILTER (WHERE created_at > now() - interval '24 hours') as signups_24h,
          count(*) FILTER (WHERE last_sign_in_at > now() - interval '24 hours' OR created_at > now() - interval '24 hours') as active_24h
        FROM auth.users
      `),
      sql("SELECT count(*) as total FROM workspaces"),
      sql(`
        SELECT
          count(*) as total,
          count(*) FILTER (WHERE status = 'failed') as failed
        FROM webhook_deliveries
        WHERE created_at > now() - interval '24 hours'
      `),
      sql(`
        SELECT
          count(*) as total,
          count(*) FILTER (WHERE status = 'failed') as failed
        FROM automation_runs
        WHERE (started_at > now() - interval '24 hours' OR created_at > now() - interval '24 hours')
      `),
      sql(`
        SELECT
          COALESCE(sum(input_tokens + output_tokens), 0) as tokens_24h,
          COALESCE(sum(cost_usd), 0) as cost_24h
        FROM ai_usage
        WHERE created_at > now() - interval '24 hours'
      `),
      sql(`
        SELECT
          provider,
          count(*) as total,
          count(*) FILTER (WHERE status = 'connected') as connected,
          count(*) FILTER (WHERE status = 'suspended') as suspended,
          count(*) FILTER (WHERE status = 'error') as error
        FROM integrations
        WHERE provider != 'facebook_account'
        GROUP BY provider
        ORDER BY count(*) DESC
      `),
      sql(`
        SELECT
          st.relname as table_name,
          st.n_live_tup as row_count,
          pg_total_relation_size(c.oid) as total_bytes,
          pg_relation_size(c.oid) as table_bytes,
          pg_indexes_size(c.oid) as index_bytes
        FROM pg_stat_user_tables st
        JOIN pg_class c ON c.relname = st.relname
        WHERE st.schemaname = 'public'
        ORDER BY pg_total_relation_size(c.oid) DESC
        LIMIT 15
      `),
    ]);

    const msgRow = msgRes.rows[0] || {};
    const messagesTotal24h = parseInt((msgRow.total_24h as string) || "0", 10);
    const messagesInbound24h = parseInt((msgRow.inbound_24h as string) || "0", 10);
    const messagesOutbound24h = parseInt((msgRow.outbound_24h as string) || "0", 10);
    const messagesAi24h = parseInt((msgRow.ai_24h as string) || "0", 10);

    const activeConversations24h = parseInt((convRes.rows[0]?.active_convs as string) || "0", 10);

    const userRow = userRes.rows[0] || {};
    const totalUsers = parseInt((userRow.total as string) || "0", 10);
    const signups24h = parseInt((userRow.signups_24h as string) || "0", 10);
    const activeUsers24h = parseInt((userRow.active_24h as string) || "0", 10);

    const totalWorkspaces = parseInt((wsRes.rows[0]?.total as string) || "0", 10);

    const whRow = whRes.rows[0] || {};
    const customWebhooks24h = parseInt((whRow.total as string) || "0", 10);
    const failedWebhooks24h = parseInt((whRow.failed as string) || "0", 10);
    const totalWebhooks24h = messagesInbound24h + customWebhooks24h;
    const webhookSuccessRate = totalWebhooks24h > 0
      ? Math.max(0, 100 - (failedWebhooks24h / totalWebhooks24h) * 100)
      : 100;

    const autoRow = autoRes.rows[0] || {};
    const autoTotal24h = parseInt((autoRow.total as string) || "0", 10);
    const autoFailed24h = parseInt((autoRow.failed as string) || "0", 10);

    const aiRow = aiRes.rows[0] || {};
    const aiTokens24h = parseInt((aiRow.tokens_24h as string) || "0", 10);
    const aiCostUsd24h = parseFloat((aiRow.cost_24h as string) || "0");

    const channelsSummary = (integRes.rows || []).map((r: any) => ({
      provider: String(r.provider),
      total: parseInt(String(r.total || "0"), 10),
      connected: parseInt(String(r.connected || "0"), 10),
      suspended: parseInt(String(r.suspended || "0"), 10),
      error: parseInt(String(r.error || "0"), 10),
    }));

    const tableDetails = (tablesRes.rows || []).map((r: any) => ({
      table_name: String(r.table_name),
      row_count: parseInt(String(r.row_count || "0"), 10),
      total_bytes: parseInt(String(r.total_bytes || "0"), 10),
      table_bytes: parseInt(String(r.table_bytes || "0"), 10),
      index_bytes: parseInt(String(r.index_bytes || "0"), 10),
    }));

    const tableSizesMap: Record<string, number> = {};
    for (const t of tableDetails) {
      tableSizesMap[t.table_name] = t.total_bytes;
    }

    const mem = process.memoryUsage();

    return {
      db_size_bytes: dbSizeBytes,
      table_sizes: tableSizesMap,
      webhooks_24h: {
        total: totalWebhooks24h,
        failed: failedWebhooks24h,
      },
      automation_runs_24h: {
        total: autoTotal24h,
        failed: autoFailed24h,
      },
      messages_24h: messagesTotal24h,
      signups_24h: signups24h,
      active_users_24h: activeUsers24h,
      database: {
        status: pingMs < 2500 ? "healthy" : "degraded",
        version: dbVersion,
        size_bytes: dbSizeBytes,
        active_connections: activeConnections,
        cache_hit_ratio: cacheHitRatio,
        ping_ms: pingMs,
      },
      server: {
        status: "healthy",
        uptime_seconds: Math.floor(process.uptime()),
        node_version: process.version,
        memory_heap_used: mem.heapUsed,
        memory_heap_total: mem.heapTotal,
        memory_rss: mem.rss,
      },
      activity_24h: {
        messages_total: messagesTotal24h,
        messages_inbound: messagesInbound24h,
        messages_outbound: messagesOutbound24h,
        messages_ai: messagesAi24h,
        active_conversations: activeConversations24h,
        active_users: activeUsers24h,
        signups: signups24h,
        total_users: totalUsers,
        total_workspaces: totalWorkspaces,
        ai_tokens: aiTokens24h,
        ai_cost_usd: aiCostUsd24h,
      },
      webhooks_telemetry_24h: {
        channel_inbound: messagesInbound24h,
        custom_webhooks: customWebhooks24h,
        failed: failedWebhooks24h,
        total: totalWebhooks24h,
        success_rate: webhookSuccessRate,
      },
      channels_summary: channelsSummary,
      table_details: tableDetails,
    };
  });

/* ─── invoices / refunds ─── */

export const listAdminInvoices = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).default(0),
      status: z.string().optional(),
    }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const query = `
      SELECT 
        i.id,
        i.workspace_id,
        w.name AS workspace_name,
        COALESCE(u.email, pr.email) AS user_email,
        i.number,
        i.status,
        i.amount_cents,
        i.currency,
        i.created_at,
        COALESCE(i.plan_code, s.plan::text, 'free') AS plan_code,
        (CASE
           WHEN i.plan_code = 'S. Bills' OR i.plan_code = 'special_sub_monthly' THEN 'S. Bills'
           WHEN i.plan_code = 'special_sub_onetime' 
             OR i.plan_code = 'special_sub'
             OR i.plan_code = (SELECT value->>'value' FROM public.platform_settings WHERE key = 'sub_system_name' LIMIT 1) THEN (
             SELECT COALESCE(value->>'value', 'Special System License')
             FROM public.platform_settings WHERE key = 'sub_system_name' LIMIT 1
           )
           ELSE COALESCE(p.name, initcap(COALESCE(i.plan_code, s.plan::text, 'free')))
         END) AS plan_name
      FROM public.invoices i
      LEFT JOIN public.workspaces w ON w.id = i.workspace_id
      LEFT JOIN auth.users u ON u.id = w.owner_id
      LEFT JOIN public.profiles pr ON pr.id = w.owner_id
      LEFT JOIN public.subscriptions s ON s.workspace_id = i.workspace_id
      LEFT JOIN public.plans p ON p.code = COALESCE(i.plan_code, s.plan::text)
      WHERE ($1::text IS NULL OR i.status = $1)
      ORDER BY i.created_at DESC
      LIMIT $2 OFFSET $3;
    `;
    const res = await sql(query, [data.status || null, data.limit, data.offset]);
    return res.rows ?? [];
  });

export const refundInvoice = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ invoiceId: z.string().uuid(), reason: z.string().max(500).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context, "super_admin");
    const { error } = await context.orbit.rpc("admin_refund_invoice", {
      _invoice_id: data.invoiceId, _reason: data.reason ?? null,
    } as never);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ─── coupons ─── */

export const listAdminCoupons = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.orbit.rpc("admin_list_coupons");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const upsertCoupon = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid().nullable().optional(),
      code: z.string().trim().min(2).max(60),
      description: z.string().max(300).optional(),
      discount_percent: z.number().int().min(1).max(100).nullable().optional(),
      discount_cents: z.number().int().min(0).nullable().optional(),
      duration: z.enum(["once", "forever", "repeating"]).default("once"),
      duration_months: z.number().int().min(1).max(60).nullable().optional(),
      max_redemptions: z.number().int().min(1).nullable().optional(),
      valid_until: z.string().datetime().nullable().optional(),
      active: z.boolean().default(true),
      applies_to_plans: z.array(z.string()).default([]),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit.rpc("admin_upsert_coupon", {
      _id: data.id ?? null,
      _code: data.code,
      _description: data.description ?? null,
      _discount_percent: data.discount_percent ?? null,
      _discount_cents: data.discount_cents ?? null,
      _duration: data.duration,
      _duration_months: data.duration_months ?? null,
      _max_redemptions: data.max_redemptions ?? null,
      _valid_until: data.valid_until ?? null,
      _active: data.active,
      _applies_to_plans: data.applies_to_plans,
    } as never);
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.rpc("admin_delete_coupon", { _id: data.id });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ─── announcements ─── */

export const listAdminAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.orbit.rpc("admin_list_announcements");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const upsertAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid().nullable().optional(),
      title: z.string().trim().min(1).max(200),
      body: z.string().trim().min(1).max(2000),
      level: z.enum(["info", "warning", "critical", "success"]).default("info"),
      published: z.boolean().default(true),
      dismissible: z.boolean().default(true),
      ends_at: z.string().datetime().nullable().optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit.rpc("admin_upsert_announcement", {
      _id: data.id ?? null,
      _title: data.title,
      _body: data.body,
      _level: data.level,
      _published: data.published,
      _dismissible: data.dismissible,
      _ends_at: data.ends_at ?? null,
    } as never);
    if (error) throw new Error(error.message);

    await logAuditEvent({
      actorId: context.userId,
      action: data.id ? "announcement.updated" : "announcement.created",
      target: data.title,
      metadata: { level: data.level, published: data.published },
    });

    return row;
  });

export const deleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.rpc("admin_delete_announcement", { _id: data.id });
    if (error) throw new Error(error.message);

    await logAuditEvent({
      actorId: context.userId,
      action: "announcement.deleted",
      target: data.id,
    });

    return { ok: true };
  });

export const getActiveAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async () => {
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    const nowIso = new Date().toISOString();
    const { data, error } = await orbitAdmin
      .from("platform_announcements")
      .select("id, title, body, level, dismissible, ends_at, created_at")
      .eq("published", true)
      .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error) {
      console.warn("[getActiveAnnouncements] error:", error.message);
      return [];
    }
    return data ?? [];
  });

/* ─── feature flags per workspace ─── */

export const listWorkspaceFlags = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => z.object({ workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.orbit.rpc("admin_list_workspace_flags", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Array<{ id: string; flag_key: string; enabled: boolean; notes: string | null; updated_at: string }>;
  });

export const setWorkspaceFlag = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      workspaceId: z.string().uuid(),
      flagKey: z.string().trim().min(1).max(60),
      enabled: z.boolean().default(true),
      notes: z.string().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.rpc("admin_set_workspace_flag", {
      _workspace_id: data.workspaceId,
      _flag_key: data.flagKey,
      _enabled: data.enabled,
      _notes: data.notes ?? null,
    } as never);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteWorkspaceFlag = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.rpc("admin_delete_workspace_flag", { _id: data.id });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ─── Platform settings (Meta OAuth app config) ─── */

// Every provider stores a key, a base URL and an on/off flag. Listed here so
// the settings reader returns them; a key missing from that filter would be
// saved but never read back, and the card would always look unconfigured.
// [AI-POSTS · Ahasanul] ai_openrouter: the OpenRouter gateway card.
const AI_PROVIDER_PREFIXES = [
  "ai_google",
  "ai_openai",
  "ai_anthropic",
  "ai_deepseek",
  "ai_openrouter",
] as const;
const AI_PROVIDER_SETTING_KEYS = AI_PROVIDER_PREFIXES.flatMap((p) => [
  `${p}_api_key`,
  `${p}_base_url`,
  `${p}_enabled`,
  `${p}_models`,
]);

export const listPlatformSettings = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const { data, error } = await context.orbit
      .from("platform_settings")
      .select("key, value, is_secret, updated_at, updated_by");
    if (error) throw new Error(error.message);
    const editorIds = Array.from(new Set((data ?? []).map((r: any) => r.updated_by).filter(Boolean))) as string[];
    const editors: Record<string, { email: string | null; full_name: string | null }> = {};
    if (editorIds.length) {
      const { data: profs } = await context.orbit
        .from("profiles").select("id, email, full_name").in("id", editorIds);
      for (const p of profs ?? []) editors[(p as any).id] = { email: (p as any).email, full_name: (p as any).full_name };
    }
    const map: Record<string, { value: string | null; is_secret: boolean; updated_at: string | null; updated_by: string | null; updated_by_email: string | null; updated_by_name: string | null }> = {};
    for (const r of data ?? []) {
      const uid = (r as any).updated_by as string | null;
      map[r.key] = {
        value: (r.value as any)?.value ?? null,
        is_secret: r.is_secret,
        updated_at: r.updated_at,
        updated_by: uid,
        updated_by_email: uid ? editors[uid]?.email ?? null : null,
        updated_by_name: uid ? editors[uid]?.full_name ?? null : null,
      };
    }
    return map;
  });


async function syncGoogleOAuthToGoTrue(orbit: OrbitClient<Database>) {
  try {
    const fs = await import("node:fs");
    const cp = await import("node:child_process");
    const envPath = "/root/orbit-backend/.env";
    if (!fs.existsSync(envPath)) return;

    const { data: rows } = await orbit
      .from("platform_settings")
      .select("key, value")
      .in("key", ["google_oauth_client_id", "google_oauth_client_secret"]);

    let clientId = "";
    let clientSecret = "";
    for (const r of rows ?? []) {
      const val = typeof r.value === "object" && r.value !== null ? (r.value as any).value : r.value;
      if (r.key === "google_oauth_client_id") clientId = String(val ?? "").trim();
      if (r.key === "google_oauth_client_secret") clientSecret = String(val ?? "").trim();
    }

    let envContent = fs.readFileSync(envPath, "utf-8");
    envContent = envContent
      .split("\n")
      .filter((line) => !line.startsWith("GOOGLE_OAUTH_"))
      .join("\n")
      .trim();

    if (clientId && clientSecret) {
      envContent += `\nGOOGLE_OAUTH_ENABLED=true\nGOOGLE_OAUTH_CLIENT_ID=${clientId}\nGOOGLE_OAUTH_CLIENT_SECRET=${clientSecret}\n`;
    } else {
      envContent += `\nGOOGLE_OAUTH_ENABLED=false\nGOOGLE_OAUTH_CLIENT_ID=\nGOOGLE_OAUTH_CLIENT_SECRET=\n`;
    }

    fs.writeFileSync(envPath, envContent, "utf-8");
    cp.execSync("cd /root/orbit-backend && docker compose up -d auth", { timeout: 15000 });
  } catch (err) {
    console.error("[syncGoogleOAuthToGoTrue] Failed to sync to GoTrue container:", err);
  }
}

export const setPlatformSetting = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      key: z.string().trim().min(1).max(100),
      value: z.string().trim().max(2000),
      is_secret: z.boolean().default(false),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);

    let metaChanged = false;
    if (data.key === "meta_app_id" || data.key === "meta_app_secret") {
      const { data: existing } = await context.orbit
        .from("platform_settings")
        .select("value")
        .eq("key", data.key)
        .maybeSingle();

      const existingRaw = existing?.value;
      const existingVal =
        typeof existingRaw === "object" && existingRaw !== null
          ? (existingRaw as any).value
          : typeof existingRaw === "string"
            ? existingRaw
            : null;

      if (existingVal && existingVal.trim() !== data.value.trim()) {
        metaChanged = true;
      }
    }

    const { error } = await context.orbit.rpc("admin_set_platform_setting", {
      _key: data.key,
      _value: { value: data.value } as never,
      _is_secret: data.is_secret,
    } as never);
    if (error) throw new Error(error.message);

    // Provider credentials are cached for half a minute to spare the database
    // on a busy inbox. Clear it here so a key or switch takes effect at once
    // rather than after the admin has wondered whether the save worked.
    if (data.key.startsWith("ai_")) {
      const { invalidateAiCredentialCache } = await import("@/lib/ai-provider.server");
      invalidateAiCredentialCache();
    }

    if (metaChanged) {
      const { orbitAdmin } = await import("@/integrations/orbit/client.server");
      // Disconnect all connected Meta accounts/channels across all workspaces
      await orbitAdmin
        .from("integrations")
        .update({
          status: "disconnected",
          last_error:
            "Platform Meta credentials were updated by administrator. Please reconnect your account.",
        })
        .in("provider", ["facebook_account", "whatsapp", "messenger", "instagram"])
        .eq("status", "connected");

      // Auto-subscribe the new Meta App to webhooks (Page: messages, feed)
      try {
        const { loadMetaAppConfig, getMetaWebhookVerifyToken } = await import("@/lib/meta-oauth.server");
        const cfg = await loadMetaAppConfig();
        const verifyToken = await getMetaWebhookVerifyToken();
        if (cfg.app_id && cfg.app_secret) {
          const appToken = `${cfg.app_id}|${cfg.app_secret}`;
          const body = new URLSearchParams({
            object: "page",
            callback_url: `https://orbitchatbot.com/api/public/webhooks/messenger`,
            fields: "messages,messaging_postbacks,message_echoes,message_reads,message_deliveries,message_reactions,messaging_referrals,feed",
            verify_token: verifyToken,
            access_token: appToken,
          });
          await fetch(`https://graph.facebook.com/v21.0/${cfg.app_id}/subscriptions`, {
            method: "POST",
            body,
          });
        }
      } catch (subErr) {
        console.warn("[setPlatformSetting] Auto-subscribe meta app failed:", subErr);
      }

      try {
        await orbitAdmin.from("audit_logs").insert({
          actor_id: context.userId,
          action: "meta_credentials_rotated",
          target: "integrations",
          metadata: {
            setting: data.key,
            reason:
              "Platform Meta app credentials changed — disconnected user accounts and auto-subscribed new app",
          },
        });
      } catch { }
    }

    if (data.key === "google_oauth_client_id" || data.key === "google_oauth_client_secret") {
      await syncGoogleOAuthToGoTrue(context.orbit);
    }

    return { ok: true, metaChanged };
  });

export const rotateMetaWebhookVerifyToken = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const token = randomBytes(24).toString("hex");
    const { error } = await context.orbit.rpc("admin_set_platform_setting", {
      _key: "meta_webhook_verify_token",
      _value: { value: token } as never,
      _is_secret: false,
    } as never);
    if (error) throw new Error(error.message);
    return { token };
  });

/* ─── Email admin overview (across all workspaces) ─── */

export const getEmailAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);

    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    const [sendersRes, suppRes, recentSuppRes, recentSendersRes, campaignsRes] = await Promise.all([
      orbitAdmin.from("workspace_email_senders").select("id, verification_status", { count: "exact", head: false }),
      orbitAdmin.from("email_suppressions").select("reason", { count: "exact", head: false }),
      orbitAdmin.from("email_suppressions")
        .select("id, email, reason, created_at, workspace_id")
        .order("created_at", { ascending: false }).limit(10),
      orbitAdmin.from("workspace_email_senders")
        .select("id, from_email, from_name, verification_status, last_verified_at, created_at, workspace_id")
        .order("created_at", { ascending: false }).limit(10),
      orbitAdmin.from("campaigns")
        .select("id, sent_count, opened_count, clicked_count, status, sent_at")
        .eq("channel", "email")
        .gte("sent_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()),
    ]);

    const senders = (sendersRes.data ?? []) as Array<{ verification_status: string | null }>;
    const verifiedCount = senders.filter((s) => s.verification_status === "verified").length;

    const reasonCounts: Record<string, number> = {};
    for (const r of (suppRes.data ?? []) as Array<{ reason: string | null }>) {
      const key = r.reason ?? "unknown";
      reasonCounts[key] = (reasonCounts[key] ?? 0) + 1;
    }

    const camps = (campaignsRes.data ?? []) as Array<{
      sent_count: number | null; opened_count: number | null; clicked_count: number | null;
    }>;
    const totals = camps.reduce(
      (acc, c) => {
        acc.sent += c.sent_count ?? 0;
        acc.opened += c.opened_count ?? 0;
        acc.clicked += c.clicked_count ?? 0;
        return acc;
      },
      { sent: 0, opened: 0, clicked: 0 },
    );

    return {
      senders_total: sendersRes.count ?? senders.length,
      senders_verified: verifiedCount,
      suppressions_total: suppRes.count ?? 0,
      suppressions_by_reason: reasonCounts,
      recent_suppressions: (recentSuppRes.data ?? []) as Array<{
        id: string; email: string; reason: string; created_at: string; workspace_id: string;
      }>,
      recent_senders: (recentSendersRes.data ?? []) as Array<{
        id: string; from_email: string; from_name: string | null;
        verification_status: string; last_verified_at: string | null;
        created_at: string; workspace_id: string;
      }>,
      last_30d: {
        campaigns: camps.length,
        sent: totals.sent,
        opened: totals.opened,
        clicked: totals.clicked,
        open_rate: totals.sent ? totals.opened / totals.sent : 0,
        click_rate: totals.sent ? totals.clicked / totals.sent : 0,
      },
    };
  });

/* ─── Social channels admin overview (across all workspaces) ─── */

export const getSocialAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);

    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    const [allRes, recentRes] = await Promise.all([
      orbitAdmin
        .from("integrations")
        .select("id, provider, status")
        .neq("provider", "facebook_account"),
      orbitAdmin
        .from("integrations")
        .select("id, provider, status, external_account_id, metadata, last_error, connected_at, workspace_id")
        .neq("provider", "facebook_account")
        .order("connected_at", { ascending: false, nullsFirst: false })
        .limit(10),
    ]);

    const rows = (allRes.data ?? []) as Array<{ provider: string; status: string }>;
    const providers = ["whatsapp", "messenger", "instagram", "webchat", "tiktok"] as const;
    const by_provider: Record<string, { total: number; connected: number; error: number }> = {};
    for (const p of providers) by_provider[p] = { total: 0, connected: 0, error: 0 };
    for (const r of rows) {
      const bucket = by_provider[r.provider] ?? (by_provider[r.provider] = { total: 0, connected: 0, error: 0 });
      bucket.total += 1;
      if (r.status === "connected") bucket.connected += 1;
      if (r.status === "error") bucket.error += 1;
    }

    return {
      total: rows.length,
      connected: rows.filter((r) => r.status === "connected").length,
      errors: rows.filter((r) => r.status === "error").length,
      by_provider,
      recent: (recentRes.data ?? []).map((r: any) => ({
        id: r.id as string,
        provider: r.provider as string,
        status: r.status as string,
        external_account_id: (r.external_account_id ?? null) as string | null,
        display_name: (r.metadata?.display_name ?? null) as string | null,
        last_error: (r.last_error ?? null) as string | null,
        connected_at: (r.connected_at ?? null) as string | null,
        workspace_id: r.workspace_id as string,
      })),
    };
  });

/* ─── Test email provider connection & send ─── */

const providerTestInput = z.object({
  provider: z.enum([
    "resend", "sendgrid", "mailgun", "postmark", "ses", "brevo", "mailtrap", "smtp",
  ]),
  to: z.string().email().max(200),
  subject: z.string().max(200).optional(),
});

async function loadProviderSettings(provider: string): Promise<Record<string, string>> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const prefix = `email_${provider}_`;
  const { data, error } = await orbitAdmin
    .from("platform_settings")
    .select("key, value")
    .like("key", `${prefix}%`);
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const r of data ?? []) {
    const short = (r.key as string).slice(prefix.length);
    const v = (r.value as any)?.value;
    if (typeof v === "string" && v.length) out[short] = v;
  }
  return out;
}

async function loadGlobalDefaults(): Promise<Record<string, string>> {
  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { data } = await orbitAdmin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["email_reply_to", "email_default_from_name", "email_default_from_address"]);
  const out: Record<string, string> = {};
  for (const r of data ?? []) {
    const v = (r.value as any)?.value;
    if (typeof v === "string" && v.length) out[r.key as string] = v;
  }
  return out;
}

export const testEmailProvider = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((d) => providerTestInput.parse(d))
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);

    const cfg = await loadProviderSettings(data.provider);
    const globals = await loadGlobalDefaults();

    const fromName =
      cfg.from_name || globals.email_default_from_name || "Orbit";
    const fromAddress =
      cfg.from_address || globals.email_default_from_address;
    const replyTo = globals.email_reply_to;
    const subject = data.subject || `Orbit test — ${data.provider}`;
    const text = `This is a connection test from Orbit Super Admin.\n\nProvider: ${data.provider}\nSent: ${new Date().toISOString()}`;
    const html = `<p>${text.replace(/\n/g, "<br/>")}</p>`;

    if (!fromAddress) {
      return {
        ok: false, provider: data.provider, status: "misconfigured",
        message: "Missing default from address. Save credentials with a from_address first.",
      };
    }

    const t0 = Date.now();

    async function ok(extra: Record<string, unknown> = {}) {
      return { ok: true, provider: data.provider, status: "sent", recipient: data.to, latency_ms: Date.now() - t0, from: `${fromName} <${fromAddress}>`, ...extra };
    }
    async function fail(status: number, body: string) {
      return { ok: false, provider: data.provider, status: "failed", http_status: status, error: body.slice(0, 500), latency_ms: Date.now() - t0 };
    }

    try {
      switch (data.provider) {
        case "resend": {
          if (!cfg.api_key) throw new Error("Missing api_key");
          const r = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${cfg.api_key}`, "Content-Type": "application/json" },
            body: JSON.stringify({ from: `${fromName} <${fromAddress}>`, to: [data.to], subject, html, text, reply_to: replyTo }),
          });
          const body = await r.text();
          if (!r.ok) return fail(r.status, body);
          const id = (() => { try { return JSON.parse(body).id; } catch { return null; } })();
          return ok({ message_id: id });
        }
        case "sendgrid": {
          if (!cfg.api_key) throw new Error("Missing api_key");
          const r = await fetch("https://api.sendgrid.com/v3/mail/send", {
            method: "POST",
            headers: { Authorization: `Bearer ${cfg.api_key}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              personalizations: [{ to: [{ email: data.to }] }],
              from: { email: fromAddress, name: fromName },
              reply_to: replyTo ? { email: replyTo } : undefined,
              subject,
              content: [{ type: "text/plain", value: text }, { type: "text/html", value: html }],
            }),
          });
          if (!r.ok) return fail(r.status, await r.text());
          return ok({ message_id: r.headers.get("x-message-id") });
        }
        case "mailgun": {
          if (!cfg.api_key || !cfg.domain) throw new Error("Missing api_key or domain");
          const base = (cfg.region || "us").toLowerCase().startsWith("eu")
            ? "https://api.eu.mailgun.net" : "https://api.mailgun.net";
          const form = new URLSearchParams();
          form.set("from", `${fromName} <${fromAddress}>`);
          form.set("to", data.to);
          form.set("subject", subject);
          form.set("text", text);
          form.set("html", html);
          if (replyTo) form.set("h:Reply-To", replyTo);
          const r = await fetch(`${base}/v3/${encodeURIComponent(cfg.domain)}/messages`, {
            method: "POST",
            headers: { Authorization: `Basic ${btoa(`api:${cfg.api_key}`)}` },
            body: form,
          });
          const body = await r.text();
          if (!r.ok) return fail(r.status, body);
          const id = (() => { try { return JSON.parse(body).id; } catch { return null; } })();
          return ok({ message_id: id });
        }
        case "postmark": {
          if (!cfg.server_token) throw new Error("Missing server_token");
          const r = await fetch("https://api.postmarkapp.com/email", {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              "X-Postmark-Server-Token": cfg.server_token,
            },
            body: JSON.stringify({
              From: `${fromName} <${fromAddress}>`,
              To: data.to,
              Subject: subject,
              TextBody: text,
              HtmlBody: html,
              ReplyTo: replyTo,
              MessageStream: cfg.message_stream || "outbound",
            }),
          });
          const body = await r.text();
          if (!r.ok) return fail(r.status, body);
          const id = (() => { try { return JSON.parse(body).MessageID; } catch { return null; } })();
          return ok({ message_id: id });
        }
        case "brevo": {
          if (!cfg.api_key) throw new Error("Missing api_key");
          const r = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: { "api-key": cfg.api_key, "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              sender: { email: fromAddress, name: fromName },
              to: [{ email: data.to }],
              subject, htmlContent: html, textContent: text,
              replyTo: replyTo ? { email: replyTo } : undefined,
            }),
          });
          const body = await r.text();
          if (!r.ok) return fail(r.status, body);
          const id = (() => { try { return JSON.parse(body).messageId; } catch { return null; } })();
          return ok({ message_id: id });
        }
        case "mailtrap": {
          if (!cfg.api_token) throw new Error("Missing api_token");
          const url = cfg.inbox_id
            ? `https://sandbox.api.mailtrap.io/api/send/${encodeURIComponent(cfg.inbox_id)}`
            : "https://send.api.mailtrap.io/api/send";
          const r = await fetch(url, {
            method: "POST",
            headers: { Authorization: `Bearer ${cfg.api_token}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              from: { email: fromAddress, name: fromName },
              to: [{ email: data.to }],
              subject, text, html,
            }),
          });
          const body = await r.text();
          if (!r.ok) return fail(r.status, body);
          return ok();
        }
        case "ses": {
          return {
            ok: false, provider: "ses", status: "unsupported",
            message: "Amazon SES test-send from the browser runtime isn't supported yet. Credentials are stored — production sending uses the server SDK.",
          };
        }
        case "smtp": {
          const nodemailer = (await import("nodemailer")).default;
          const host = cfg.host || (process.platform === "linux" ? "127.0.0.1" : (process.env.SMTP_HOST || "66.29.143.196"));
          const port = Number(cfg.port || (process.platform === "linux" ? 25 : (process.env.SMTP_PORT || 25)));
          const secure = cfg.secure === "ssl" || port === 465;
          const auth = (cfg.username && cfg.password) ? { user: cfg.username, pass: cfg.password } : undefined;

          const transporter = nodemailer.createTransport({
            host,
            port,
            secure,
            ...(auth ? { auth } : {}),
            tls: { rejectUnauthorized: false },
          });

          const info = await transporter.sendMail({
            from: `${fromName} <${fromAddress}>`,
            to: data.to,
            subject,
            text,
            html,
            ...(replyTo ? { replyTo } : {}),
          });

          return ok({ message_id: info.messageId });
        }
      }
    } catch (e: any) {
      return { ok: false, provider: data.provider, status: "error", error: e?.message ?? String(e), latency_ms: Date.now() - t0 };
    }
  });

/* ─── Meta integration diagnostics ─── */

type Check = { name: string; ok: boolean; detail: string; latency_ms?: number };

async function timedFetch(url: string, init?: RequestInit): Promise<{ res: Response | null; ms: number; err?: string }> {
  const t = Date.now();
  try {
    const res = await fetch(url, init);
    return { res, ms: Date.now() - t };
  } catch (e: any) {
    return { res: null, ms: Date.now() - t, err: e?.message ?? String(e) };
  }
}

export const runMetaIntegrationDiagnostics = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input: unknown) => z.object({ origin: z.string().url() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);

    const { data: rows } = await context.orbit
      .from("platform_settings")
      .select("key, value")
      .in("key", ["meta_app_id", "meta_app_secret", "meta_config_id", "meta_webhook_verify_token"]);
    const s: Record<string, string | null> = {};
    for (const r of rows ?? []) s[r.key] = (r.value as any)?.value ?? null;

    const checks: Check[] = [];
    const origin = data.origin.replace(/\/$/, "");

    // 1) Config presence
    checks.push({ name: "Meta App ID saved", ok: !!s.meta_app_id, detail: s.meta_app_id ? `Present (${s.meta_app_id})` : "Missing — Super Admin → Meta app config e save koro" });
    checks.push({ name: "Meta App Secret saved", ok: !!s.meta_app_secret, detail: s.meta_app_secret ? "Present (hidden)" : "Missing" });
    checks.push({ name: "Webhook verify token saved", ok: !!s.meta_webhook_verify_token, detail: s.meta_webhook_verify_token ? `Present (${s.meta_webhook_verify_token.slice(0, 8)}…)` : "Missing" });
    checks.push({ name: "WhatsApp Embedded Signup config_id", ok: !!s.meta_config_id, detail: s.meta_config_id ? `Present (${s.meta_config_id})` : "Optional — na thakleo WhatsApp standard OAuth kaj korbe" });

    // 2) Webhook verify roundtrip for all 3 providers
    const token = s.meta_webhook_verify_token ?? "";
    const challenge = `orbit-${Math.random().toString(36).slice(2, 10)}`;
    const providers = ["whatsapp", "messenger", "instagram"] as const;
    for (const p of providers) {
      const url = `${origin}/api/public/webhooks/${p}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(token)}&hub.challenge=${challenge}`;
      const { res, ms, err } = await timedFetch(url);
      if (err || !res) {
        checks.push({ name: `Webhook GET /${p}`, ok: false, detail: `Network error: ${err ?? "no response"}`, latency_ms: ms });
        continue;
      }
      const body = await res.text();
      const ok = res.status === 200 && body === challenge;
      checks.push({
        name: `Webhook GET /${p}`,
        ok,
        detail: ok
          ? `200 OK, challenge echoed`
          : `HTTP ${res.status} — body: ${body.slice(0, 80)}${!token ? " (verify token missing)" : ""}`,
        latency_ms: ms,
      });
    }

    // 3) Also test the unified /webhooks/meta/:provider route
    {
      const url = `${origin}/api/public/webhooks/meta/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(token)}&hub.challenge=${challenge}`;
      const { res, ms, err } = await timedFetch(url);
      const body = res ? await res.text() : "";
      const ok = !!res && res.status === 200 && body === challenge;
      checks.push({
        name: "Webhook GET /meta/whatsapp (unified)",
        ok,
        detail: err ? `Network error: ${err}` : ok ? "200 OK, challenge echoed" : `HTTP ${res?.status} — ${body.slice(0, 80)}`,
        latency_ms: ms,
      });
    }

    // 4) OAuth callback route reachability (should return 400 HTML "Missing code or state")
    {
      const url = `${origin}/api/public/oauth/meta/callback`;
      const { res, ms, err } = await timedFetch(url);
      const body = res ? await res.text() : "";
      const reachable = !!res && (res.status === 400 || res.status === 302);
      checks.push({
        name: "OAuth callback reachable",
        ok: reachable,
        detail: err
          ? `Network error: ${err}`
          : reachable
            ? `HTTP ${res!.status} — endpoint live (expected 400 for empty call)`
            : `HTTP ${res?.status} — unexpected: ${body.slice(0, 80)}`,
        latency_ms: ms,
      });
    }

    // 5) Meta app credentials — validate via Graph API app access token
    if (s.meta_app_id && s.meta_app_secret) {
      const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(s.meta_app_id)}?access_token=${encodeURIComponent(s.meta_app_id + "|" + s.meta_app_secret)}&fields=id,name,namespace,category`;
      const { res, ms, err } = await timedFetch(url);
      if (err || !res) {
        checks.push({ name: "Meta Graph API credential check", ok: false, detail: `Network error: ${err ?? "no response"}`, latency_ms: ms });
      } else {
        const j = await res.json().catch(() => null as any);
        if (res.ok && j?.id === s.meta_app_id) {
          checks.push({
            name: "Meta Graph API credential check",
            ok: true,
            detail: `Valid — app "${j.name ?? "?"}" (category: ${j.category ?? "?"})`,
            latency_ms: ms,
          });
        } else {
          checks.push({
            name: "Meta Graph API credential check",
            ok: false,
            detail: `HTTP ${res.status} — ${j?.error?.message ?? "invalid App ID / Secret"}`,
            latency_ms: ms,
          });
        }
      }
    } else {
      checks.push({ name: "Meta Graph API credential check", ok: false, detail: "Skipped — App ID/Secret missing" });
    }

    const pass = checks.filter((c) => c.ok).length;
    const total = checks.length;
    return {
      ok: pass === total,
      summary: `${pass}/${total} checks passed`,
      redirect_uri: `${origin}/api/public/oauth/meta/callback`,
      webhook_urls: providers.map((p) => `${origin}/api/public/webhooks/${p}`),
      checks,
      ran_at: new Date().toISOString(),
    };
  });

/* ─── Web chat admin widgets list ─── */

export type AdminWebChatWidgetRow = {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  owner_email: string | null;
  status: string;
  site_key: string;
  website_url: string;
  allowed_hostname: string;
  display_name: string;
  primary_color: string;
  created_at: string;
  updated_at: string;
};

export const listAdminWebChatWidgets = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    const { data: rows, error } = await orbitAdmin
      .from("integrations")
      .select(`
        id,
        workspace_id,
        status,
        external_account_id,
        metadata,
        created_at,
        updated_at,
        workspace:workspaces(id, name, slug, owner_id)
      `)
      .eq("provider", "webchat")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    const ownerIds = Array.from(
      new Set(
        (rows ?? [])
          .map((r: any) => r.workspace?.owner_id)
          .filter(Boolean),
      ),
    );

    const ownerMap: Record<string, string> = {};
    if (ownerIds.length) {
      const { data: profiles } = await orbitAdmin
        .from("profiles")
        .select("id, email")
        .in("id", ownerIds);
      for (const p of profiles ?? []) {
        ownerMap[p.id] = p.email;
      }
    }

    const items: AdminWebChatWidgetRow[] = (rows ?? []).map((r: any) => {
      const meta = (r.metadata as Record<string, any>) ?? {};
      const ws = r.workspace as Record<string, any> | null;
      return {
        id: r.id,
        workspace_id: r.workspace_id,
        workspace_name: ws?.name ?? "Unknown workspace",
        workspace_slug: ws?.slug ?? "",
        owner_email: ws?.owner_id ? ownerMap[ws.owner_id] ?? null : null,
        status: r.status,
        site_key: r.external_account_id ?? "",
        website_url: meta.website_url ?? "",
        allowed_hostname: meta.allowed_hostname ?? "",
        display_name: meta.display_name ?? "Chat",
        primary_color: meta.primary_color ?? "#0f172a",
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
    });

    return items;
  });

/** Per-provider status for the Model API keys screen: whether a key exists,
 *  whether it came from Settings or the server environment, and whether the
 *  provider is switched on. The key itself is never returned. */
export const getAiProviderStatus = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const { aiProviderStatus } = await import("@/lib/ai-provider.server");
    return aiProviderStatus();
  });

/** Calls every model a provider offers and records which ones answered, so
 *  the agent list can be built from what works rather than what is
 *  documented. Returns the per-model result for the admin to see. */
export const verifyAiProviderModels = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    // [AI-POSTS · Ahasanul] "openrouter" checks every model through the gateway.
    z
      .object({
        provider: z.enum(["gemini", "openai", "anthropic", "deepseek", "qwen", "openrouter"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { probeProviderModels, invalidateAiCredentialCache, PROVIDER_DEFS } = await import(
      "@/lib/ai-provider.server"
    );

    const results = await probeProviderModels(data.provider);
    const working = results.filter((r) => r.ok).map((r) => r.model);

    const { error } = await context.orbit.rpc("admin_set_platform_setting", {
      _key: `${PROVIDER_DEFS[data.provider].settingPrefix}_models`,
      _value: { value: working.join(",") } as never,
      _is_secret: false,
    } as never);
    if (error) throw new Error(error.message);
    invalidateAiCredentialCache();

    return { results, working };
  });

/* ─── Email marketing administration & audit logs ─── */

export const listAdminEmailDeliveryLogs = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().min(0).default(0),
        search: z.string().optional(),
        status: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");

    const conditions: string[] = [];
    const params: any[] = [];

    if (data.status && data.status !== "all") {
      params.push(data.status);
      conditions.push(`r.status = $${params.length}`);
    }

    if (data.search && data.search.trim()) {
      params.push(`%${data.search.trim().toLowerCase()}%`);
      const pIdx = params.length;
      conditions.push(`(
        LOWER(COALESCE(r.recipient_email, '')) LIKE $${pIdx}
        OR LOWER(COALESCE(c.name, '')) LIKE $${pIdx}
        OR LOWER(COALESCE(c.subject, '')) LIKE $${pIdx}
        OR LOWER(COALESCE(w.name, '')) LIKE $${pIdx}
      )`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const countRes = await sql<{ count: string }>(
      `SELECT COUNT(*)::text as count
       FROM campaign_recipients r
       LEFT JOIN workspaces w ON w.id = r.workspace_id
       LEFT JOIN campaigns c ON c.id = r.campaign_id
       ${whereClause}`,
      params,
    );
    const total = parseInt(countRes.rows[0]?.count ?? "0", 10);

    const qParams = [...params];
    qParams.push(data.limit);
    const limitIdx = qParams.length;
    qParams.push(data.offset);
    const offsetIdx = qParams.length;

    const rowsRes = await sql<{
      id: string;
      workspace_id: string;
      campaign_id: string;
      recipient_email: string | null;
      recipient_phone: string | null;
      status: string;
      error: string | null;
      provider_message_id: string | null;
      sent_at: string | null;
      delivered_at: string | null;
      opened_at: string | null;
      clicked_at: string | null;
      bounced_at: string | null;
      created_at: string;
      workspace_name: string | null;
      campaign_name: string | null;
      campaign_subject: string | null;
    }>(
      `SELECT r.id, r.workspace_id, r.campaign_id, r.recipient_email, r.recipient_phone,
              r.status, r.error, r.provider_message_id, r.sent_at, r.delivered_at,
              r.opened_at, r.clicked_at, r.bounced_at, r.created_at,
              w.name as workspace_name, c.name as campaign_name, c.subject as campaign_subject
       FROM campaign_recipients r
       LEFT JOIN workspaces w ON w.id = r.workspace_id
       LEFT JOIN campaigns c ON c.id = r.campaign_id
       ${whereClause}
       ORDER BY r.created_at DESC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      qParams,
    );

    return {
      total,
      rows: rowsRes.rows,
      limit: data.limit,
      offset: data.offset,
    };
  });

export const toggleWorkspaceEmailMarketing = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        disabled: z.boolean(),
        notes: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    const { error } = await orbitAdmin
      .from("workspace_feature_flags")
      .upsert(
        {
          workspace_id: data.workspaceId,
          flag_key: "disable_email_marketing",
          enabled: data.disabled,
          notes: data.notes || (data.disabled ? "Email marketing suspended by Super Admin" : "Active"),
          updated_at: new Date().toISOString(),
        } as never,
        { onConflict: "workspace_id,flag_key" },
      );

    if (error) throw new Error((error as { message: string }).message);
    return { success: true, disabled: data.disabled };
  });

/* ─── Super Admin Broadcast Emails ─── */

export const previewAdminBroadcastAudience = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        targetAudience: z.enum(["all_users", "workspace_owners", "paid_users", "free_users", "custom"]),
        customEmails: z.array(z.string()).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");

    let count = 0;
    let sample: Array<{ email: string; name?: string | null }> = [];

    if (data.targetAudience === "custom") {
      const cleaned = (data.customEmails ?? []).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@"));
      count = cleaned.length;
      sample = cleaned.slice(0, 10).map((e) => ({ email: e, name: e.split("@")[0] }));
    } else if (data.targetAudience === "workspace_owners") {
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT u.email, COALESCE(w.name, u.raw_user_meta_data->>'full_name') as name
        FROM workspaces w
        JOIN auth.users u ON u.id = w.owner_id
        WHERE u.email IS NOT NULL AND u.email != ''
        ORDER BY u.email ASC
      `);
      count = res.rows.length;
      sample = res.rows.slice(0, 10);
    } else if (data.targetAudience === "paid_users") {
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT u.email, COALESCE(w.name, u.raw_user_meta_data->>'full_name') as name
        FROM workspaces w
        JOIN auth.users u ON u.id = w.owner_id
        WHERE u.email IS NOT NULL AND u.email != ''
          AND w.plan NOT IN ('free', 'starter')
          AND w.subscription_status = 'active'
        ORDER BY u.email ASC
      `);
      count = res.rows.length;
      sample = res.rows.slice(0, 10);
    } else if (data.targetAudience === "free_users") {
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT u.email, COALESCE(w.name, u.raw_user_meta_data->>'full_name') as name
        FROM workspaces w
        JOIN auth.users u ON u.id = w.owner_id
        WHERE u.email IS NOT NULL AND u.email != ''
          AND (w.plan IN ('free', 'starter') OR w.plan IS NULL)
        ORDER BY u.email ASC
      `);
      count = res.rows.length;
      sample = res.rows.slice(0, 10);
    } else {
      // all_users
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT email, (raw_user_meta_data->>'full_name') as name
        FROM auth.users
        WHERE email IS NOT NULL AND email != ''
        ORDER BY email ASC
      `);
      count = res.rows.length;
      sample = res.rows.slice(0, 10);
    }

    return { count, sample };
  });

export const sendAdminBroadcast = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        subject: z.string().min(1).max(250),
        previewText: z.string().max(250).optional(),
        bodyHtml: z.string().min(1).max(100_000),
        bodyText: z.string().max(100_000).optional(),
        targetAudience: z.enum(["all_users", "workspace_owners", "paid_users", "free_users", "custom"]),
        customEmails: z.array(z.string()).optional(),
        fromName: z.string().max(100).default("Orbit Chatbot"),
        fromEmail: z.string().email().default("noreply@orbitchatbot.com"),
        replyTo: z.string().email().default("support@orbitchatbot.com"),
        isTest: z.boolean().default(false),
        testEmail: z.string().email().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    const { sendSystemMail } = await import("@/lib/email-service.server");
    const { loadActiveProvider, sendEmailViaActiveProvider } = await import("@/lib/email-dispatch.server");

    // 1. If it's a test send
    if (data.isTest) {
      const recipient = data.testEmail || context.claims.email; // [INVENTORY-FIX · Ahasanul] context has no `user`
      if (!recipient) throw new Error("No test email recipient provided");

      let sent = false;
      let errStr = "";
      const activeProvider = await loadActiveProvider();
      if (activeProvider) {
        const provRes = await sendEmailViaActiveProvider({
          to: recipient,
          subject: `[TEST] ${data.subject}`,
          html: data.bodyHtml,
          text: data.bodyText,
          fromName: data.fromName,
          fromEmail: data.fromEmail,
          replyTo: data.replyTo,
        });
        sent = provRes.ok;
        if (!sent) errStr = provRes.error || "Provider send failed";
      }

      if (!sent) {
        const sysRes = await sendSystemMail({
          to: recipient,
          subject: `[TEST] ${data.subject}`,
          html: data.bodyHtml,
          text: data.bodyText,
          from: data.fromName ? `"${data.fromName}" <${data.fromEmail}>` : data.fromEmail,
        });
        sent = sysRes.success;
        if (!sent) errStr = sysRes.error || "System mail send failed";
      }

      if (!sent) throw new Error(`Test send failed: ${errStr}`);
      return { ok: true, isTest: true, sent: 1, failed: 0 };
    }

    // 2. Global Emergency Kill-Switch check
    const { data: emergencySetting } = await context.orbit
      .from("platform_settings")
      .select("value")
      .eq("key", "email_global_emergency_pause")
      .maybeSingle();
    const rawEmergency = (emergencySetting?.value as { value?: unknown } | null)?.value;
    if (rawEmergency === "true" || rawEmergency === true) {
      throw new Error("All outbound emails are currently paused by Super Admin emergency kill-switch.");
    }

    // 3. Resolve audience recipients
    let recipients: Array<{ email: string; name?: string | null }> = [];
    if (data.targetAudience === "custom") {
      const cleaned = (data.customEmails ?? []).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@"));
      recipients = cleaned.map((e) => ({ email: e, name: e.split("@")[0] }));
    } else if (data.targetAudience === "workspace_owners") {
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT u.email, COALESCE(w.name, u.raw_user_meta_data->>'full_name') as name
        FROM workspaces w
        JOIN auth.users u ON u.id = w.owner_id
        WHERE u.email IS NOT NULL AND u.email != ''
      `);
      recipients = res.rows;
    } else if (data.targetAudience === "paid_users") {
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT u.email, COALESCE(w.name, u.raw_user_meta_data->>'full_name') as name
        FROM workspaces w
        JOIN auth.users u ON u.id = w.owner_id
        WHERE u.email IS NOT NULL AND u.email != ''
          AND w.plan NOT IN ('free', 'starter')
          AND w.subscription_status = 'active'
      `);
      recipients = res.rows;
    } else if (data.targetAudience === "free_users") {
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT u.email, COALESCE(w.name, u.raw_user_meta_data->>'full_name') as name
        FROM workspaces w
        JOIN auth.users u ON u.id = w.owner_id
        WHERE u.email IS NOT NULL AND u.email != ''
          AND (w.plan IN ('free', 'starter') OR w.plan IS NULL)
      `);
      recipients = res.rows;
    } else {
      // all_users
      const res = await sql<{ email: string; name: string | null }>(`
        SELECT DISTINCT email, (raw_user_meta_data->>'full_name') as name
        FROM auth.users
        WHERE email IS NOT NULL AND email != ''
      `);
      recipients = res.rows;
    }

    if (!recipients.length) {
      throw new Error("No recipients found for the selected audience.");
    }

    // 4. Suppressions check
    const { rows: sups } = await sql<{ email: string }>("SELECT LOWER(email) as email FROM email_suppressions");
    const suppressedSet = new Set(sups.map((s) => s.email));
    const finalRecipients = recipients.filter((r) => !suppressedSet.has(r.email.toLowerCase()));

    if (!finalRecipients.length) {
      throw new Error("All recipients in this audience are suppressed or unsubscribed.");
    }

    // 5. Create broadcast record in DB
    const ins = await sql<{ id: string }>(
      `
      INSERT INTO admin_email_broadcasts
        (subject, preview_text, body_html, body_text, target_audience, from_name, from_email, reply_to, status, recipient_count, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'sending', $9, $10)
      RETURNING id
    `,
      [
        data.subject,
        data.previewText ?? null,
        data.bodyHtml,
        data.bodyText ?? null,
        data.targetAudience,
        data.fromName,
        data.fromEmail,
        data.replyTo,
        finalRecipients.length,
        context.userId, // [INVENTORY-FIX · Ahasanul] context has no `user`
      ],
    );
    const broadcastId = ins.rows[0]?.id;

    // 6. Send loop
    const activeProvider = await loadActiveProvider();
    let sentCount = 0;
    let failedCount = 0;

    for (const r of finalRecipients) {
      let ok = false;
      const personalizedHtml = data.bodyHtml
        .replace(/\{\{\s*name\s*\}\}/gi, r.name || "Customer")
        .replace(/\{\{\s*email\s*\}\}/gi, r.email);

      if (activeProvider) {
        try {
          const pr = await sendEmailViaActiveProvider({
            to: r.email,
            subject: data.subject,
            html: personalizedHtml,
            text: data.bodyText,
            fromName: data.fromName,
            fromEmail: data.fromEmail,
            replyTo: data.replyTo,
          });
          ok = pr.ok;
        } catch {
          ok = false;
        }
      }

      if (!ok) {
        try {
          const sr = await sendSystemMail({
            to: r.email,
            subject: data.subject,
            html: personalizedHtml,
            text: data.bodyText,
            from: data.fromName ? `"${data.fromName}" <${data.fromEmail}>` : data.fromEmail,
          });
          ok = sr.success;
        } catch {
          ok = false;
        }
      }

      if (ok) sentCount++;
      else failedCount++;

      // Minimal delay to prevent socket exhaustion
      await new Promise((resolve) => setTimeout(resolve, 80));
    }

    // 7. Update broadcast record
    if (broadcastId) {
      await sql(
        `
        UPDATE admin_email_broadcasts
        SET status = 'sent', sent_count = $1, failed_count = $2
        WHERE id = $3
      `,
        [sentCount, failedCount, broadcastId],
      );
    }

    return {
      ok: true,
      broadcastId,
      recipientCount: finalRecipients.length,
      sent: sentCount,
      failed: failedCount,
    };
  });

export const listAdminBroadcasts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        limit: z.number().int().min(1).max(100).default(30),
        offset: z.number().int().min(0).default(0),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");

    const countRes = await sql<{ count: string }>("SELECT COUNT(*)::text as count FROM admin_email_broadcasts");
    const total = parseInt(countRes.rows[0]?.count ?? "0", 10);

    const rowsRes = await sql<{
      id: string;
      subject: string;
      preview_text: string | null;
      target_audience: string;
      from_name: string | null;
      from_email: string | null;
      status: string;
      recipient_count: number;
      sent_count: number;
      failed_count: number;
      created_at: string;
    }>(
      `
      SELECT id, subject, preview_text, target_audience, from_name, from_email,
             status, recipient_count, sent_count, failed_count, created_at
      FROM admin_email_broadcasts
      ORDER BY created_at DESC
      LIMIT $1 OFFSET $2
    `,
      [data.limit, data.offset],
    );

    return {
      total,
      rows: rowsRes.rows,
      limit: data.limit,
      offset: data.offset,
    };
  });

export type AdminConnectedChannelRow = {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  owner_email: string | null;
  provider: string;
  status: string;
  is_suspended: boolean;
  suspend_reason: string | null;
  suspended_at: string | null;
  suspended_by_user_id: string | null;
  external_account_id: string | null;
  display_name: string;
  created_at: string;
  connected_at: string | null;
  updated_at: string | null;
  last_error: string | null;
  metadata: Record<string, any>;
};

export const listAdminConnectedChannels = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        search: z.string().optional(),
        provider: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(200),
        offset: z.number().int().min(0).default(0),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");

    const cte = `
      WITH all_channels AS (
        SELECT 
          i.id,
          i.workspace_id,
          w.name AS workspace_name,
          w.slug AS workspace_slug,
          COALESCE(u.email, p.email) AS owner_email,
          i.provider,
          i.status,
          (i.status = 'suspended' OR (i.metadata->>'suspended_by_admin')::boolean IS TRUE) AS is_suspended,
          i.external_account_id,
          i.metadata,
          i.last_error,
          i.connected_at,
          i.created_at,
          i.updated_at
        FROM integrations i
        LEFT JOIN workspaces w ON w.id = i.workspace_id
        LEFT JOIN auth.users u ON u.id = w.owner_id
        LEFT JOIN profiles p ON p.id = w.owner_id
        WHERE i.provider != 'facebook_account'

        UNION ALL

        SELECT
          y.id,
          y.workspace_id,
          w.name AS workspace_name,
          w.slug AS workspace_slug,
          COALESCE(u.email, p.email) AS owner_email,
          'youtube' AS provider,
          y.status,
          (y.status = 'suspended') AS is_suspended,
          y.channel_id AS external_account_id,
          jsonb_build_object(
            'display_name', y.title,
            'custom_url', y.custom_url,
            'thumbnail_url', y.thumbnail_url,
            'subscriber_count', y.subscriber_count,
            'video_count', y.video_count,
            'auto_reply_enabled', y.auto_reply_enabled
          ) AS metadata,
          NULL AS last_error,
          y.created_at AS connected_at,
          y.created_at,
          y.updated_at
        FROM youtube_channels y
        LEFT JOIN workspaces w ON w.id = y.workspace_id
        LEFT JOIN auth.users u ON u.id = w.owner_id
        LEFT JOIN profiles p ON p.id = w.owner_id
      )
    `;

    const conditions: string[] = [];
    const params: any[] = [];
    let pIdx = 1;

    if (data.provider && data.provider !== "all") {
      conditions.push(`provider = $${pIdx++}`);
      params.push(data.provider);
    }

    if (data.status && data.status !== "all") {
      if (data.status === "connected") {
        conditions.push(`status = 'connected' AND is_suspended = FALSE`);
      } else if (data.status === "suspended") {
        conditions.push(`is_suspended = TRUE`);
      } else if (data.status === "disconnected") {
        conditions.push(`status = 'disconnected'`);
      } else if (data.status === "error") {
        conditions.push(`status = 'error'`);
      }
    }

    if (data.search && data.search.trim()) {
      const q = `%${data.search.trim()}%`;
      conditions.push(`(
        workspace_name ILIKE $${pIdx} OR
        workspace_slug ILIKE $${pIdx} OR
        owner_email ILIKE $${pIdx} OR
        external_account_id ILIKE $${pIdx} OR
        COALESCE(metadata->>'display_name', metadata->>'user_name', '') ILIKE $${pIdx}
      )`);
      params.push(q);
      pIdx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countQuery = `
      ${cte}
      SELECT COUNT(*)::text AS count FROM all_channels ${whereClause}
    `;
    const countRes = await sql<{ count: string }>(countQuery, params);
    const total = parseInt(countRes.rows[0]?.count ?? "0", 10);

    const query = `
      ${cte}
      SELECT * FROM all_channels
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${pIdx++} OFFSET $${pIdx++}
    `;
    const queryParams = [...params, data.limit, data.offset];
    const res = await sql(query, queryParams);

    const rows: AdminConnectedChannelRow[] = res.rows.map((r: any) => {
      const meta = (r.metadata as Record<string, any>) || {};
      const isSuspended = r.is_suspended === true || r.status === "suspended" || meta.suspended_by_admin === true;
      const displayName =
        meta.display_name ||
        meta.user_name ||
        meta.website_url ||
        meta.name ||
        r.external_account_id ||
        "Unnamed Channel";

      return {
        id: r.id,
        workspace_id: r.workspace_id,
        workspace_name: r.workspace_name ?? "Unknown Workspace",
        workspace_slug: r.workspace_slug ?? "",
        owner_email: r.owner_email ?? null,
        provider: r.provider,
        status: r.status,
        is_suspended: isSuspended,
        suspend_reason: meta.suspend_reason ?? null,
        suspended_at: meta.suspended_at ?? null,
        suspended_by_user_id: meta.suspended_by_user_id ?? null,
        external_account_id: r.external_account_id ?? null,
        display_name: displayName,
        created_at: r.created_at,
        connected_at: r.connected_at ?? null,
        updated_at: r.updated_at ?? null,
        last_error: r.last_error ?? null,
        metadata: meta,
      };
    });

    return {
      total,
      rows,
      limit: data.limit,
      offset: data.offset,
    };
  });

export const toggleChannelSuspension = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        integrationId: z.string().uuid(),
        suspend: z.boolean(),
        reason: z.string().max(500).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);
    const { orbitAdmin } = await import("@/integrations/orbit/client.server");

    const { data: existing, error: fetchErr } = await orbitAdmin
      .from("integrations")
      .select("id, workspace_id, provider, status, external_account_id, metadata")
      .eq("id", data.integrationId)
      .single();

    if (fetchErr || !existing) {
      // Check if it's a YouTube channel
      const { sql } = await import("@/lib/db.server");
      const ytRes = await sql<{ id: string; status: string }>(
        "SELECT id, status FROM public.youtube_channels WHERE id = $1",
        [data.integrationId],
      );
      if (ytRes.rows.length === 0) {
        throw new Error("Integration not found");
      }
      const newYtStatus = data.suspend ? "suspended" : "connected";
      await sql(
        "UPDATE public.youtube_channels SET status = $1, auto_reply_enabled = $2, updated_at = NOW() WHERE id = $3",
        [newYtStatus, !data.suspend, data.integrationId],
      );
      return { ok: true, status: newYtStatus };
    }

    const currentMeta = (existing.metadata as Record<string, any>) || {};
    const updatedMeta = {
      ...currentMeta,
      suspended_by_admin: data.suspend,
      suspend_reason: data.suspend ? (data.reason?.trim() || "Policy or security compliance violation") : null,
      suspended_at: data.suspend ? new Date().toISOString() : null,
      suspended_by_user_id: data.suspend ? context.userId : null,
      resumed_at: !data.suspend ? new Date().toISOString() : null,
    };

    const newStatus = data.suspend ? "suspended" : "connected";

    const { error: updateErr } = await orbitAdmin
      .from("integrations")
      .update({
        status: newStatus,
        metadata: updatedMeta,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.integrationId);

    if (updateErr) throw new Error(updateErr.message);

    return { ok: true, status: newStatus };
  });

export const saveYoutubeCredentials = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({
      jsonContent: z.string().min(1, "JSON file content cannot be empty"),
      fileName: z.string().default("client_secret.json"),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePlatformAdmin(context);

    let parsed: any;
    try {
      parsed = JSON.parse(data.jsonContent);
    } catch {
      throw new Error("Invalid JSON file format. Please upload a valid OAuth Client JSON file from Google Cloud.");
    }

    // Google Cloud OAuth client credentials JSON can be wrapped in "web", "installed", or at top level
    const root = parsed.web || parsed.installed || parsed;
    const clientId = String(root.client_id || "").trim();
    const clientSecret = String(root.client_secret || "").trim();
    const projectId = String(root.project_id || "").trim();

    if (!clientId || !clientSecret) {
      throw new Error("Missing client_id or client_secret in uploaded JSON. Please ensure you downloaded the OAuth 2.0 Web Client credentials from Google Cloud Console.");
    }

    const { sql } = await import("@/lib/db.server");
    const uid = context.userId || null;

    const items = [
      { key: "youtube_oauth_client_id", val: clientId, secret: false },
      { key: "youtube_oauth_client_secret", val: clientSecret, secret: true },
      { key: "youtube_oauth_project_id", val: projectId, secret: false },
      { key: "youtube_oauth_json_filename", val: data.fileName, secret: false },
      { key: "youtube_oauth_uploaded_at", val: new Date().toISOString(), secret: false },
    ];

    for (const item of items) {
      await sql(
        `INSERT INTO public.platform_settings (key, value, is_secret, updated_at, updated_by)
         VALUES ($1, $2, $3, NOW(), $4)
         ON CONFLICT (key) DO UPDATE
         SET value = $2, is_secret = $3, updated_at = NOW(), updated_by = $4`,
        [item.key, JSON.stringify({ value: item.val }), item.secret, uid]
      );
    }

    return {
      success: true,
      clientId,
      projectId,
      fileName: data.fileName,
    };
  });

export const removeYoutubeCredentials = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context);
    const { sql } = await import("@/lib/db.server");
    await sql(
      `DELETE FROM public.platform_settings
       WHERE key IN (
         'youtube_oauth_client_id',
         'youtube_oauth_client_secret',
         'youtube_oauth_project_id',
         'youtube_oauth_json_filename',
         'youtube_oauth_uploaded_at'
       )`
    );
    return { success: true };
  });




