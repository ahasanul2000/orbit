import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db.server";
import { sendPasswordResetEmail, sendUserCredentialsEmail } from "@/lib/email-service.server";
import {
  DEFAULT_HELPER_PERMISSIONS,
  type CreateHelperUserInput,
  type HelperUserPermissions,
  type UpdateHelperUserInput,
  type WorkspaceActivityDTO,
  type WorkspaceChannelDTO,
  type WorkspaceUserDTO,
} from "./types";

/** Logs a workspace activity into audit_logs */
export async function logActivity(params: {
  workspaceId: string;
  actorId: string | null;
  action: string;
  target?: string | null;
  metadata?: Record<string, any>;
}): Promise<void> {
  try {
    await sql(
      `INSERT INTO public.audit_logs (id, workspace_id, actor_id, action, target, metadata, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW())`,
      [
        params.workspaceId,
        params.actorId,
        params.action,
        params.target ?? null,
        JSON.stringify(params.metadata ?? {}),
      ],
    );
  } catch (err) {
    console.warn("[users.server] Failed to record audit log:", err);
  }
}

/** Check if requester is workspace owner */
export async function isWorkspaceOwner(workspaceId: string, userId: string): Promise<boolean> {
  const res = await sql(
    `SELECT role FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
    [workspaceId, userId],
  );
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!res.rows[0]) {
    const { isPlatformAdmin } = await import("./access.server");
    return isPlatformAdmin(userId);
  }
  return res.rows[0]?.role === "owner";
}

/** List all users in a workspace with their role title, permissions and assigned channels */
export async function listWorkspaceUsers(
  workspaceId: string,
  requesterUserId: string,
): Promise<WorkspaceUserDTO[]> {
  const isOwner = await isWorkspaceOwner(workspaceId, requesterUserId);
  if (!isOwner) {
    throw new Error("Only the workspace owner can view the user management list");
  }

  const res = await sql(
    `SELECT 
      m.id,
      m.user_id,
      m.role,
      CASE WHEN m.role = 'owner' THEN 'Owner' ELSE COALESCE(m.role_title, 'Member') END as role_title,
      COALESCE(m.permissions, '{}'::jsonb) as permissions,
      COALESCE(m.assigned_channels, '[]'::jsonb) as assigned_channels,
      m.created_at,
      u.email,
      p.full_name,
      p.avatar_url
    FROM public.workspace_members m
    JOIN auth.users u ON u.id = m.user_id
    LEFT JOIN public.profiles p ON p.id = m.user_id
    WHERE m.workspace_id = $1
    ORDER BY (m.role = 'owner') DESC, m.created_at ASC`,
    [workspaceId],
  );

  return res.rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    email: row.email,
    full_name: row.full_name,
    avatar_url: row.avatar_url,
    role: row.role,
    role_title: row.role === "owner" ? "Owner" : (row.role_title || "Member"),
    permissions: {
      ...DEFAULT_HELPER_PERMISSIONS,
      ...(row.permissions || {}),
      ...(row.role === "owner"
        ? {
            inbox: true,
            comments: true,
            ai_posts: true,
            ai_agent: true,
            common_replies: true,
            knowledge: true,
            inventory: true,
            billing: true,
            accounting: true,
            integrations: true,
          }
        : {}),
    },
    assigned_channels: Array.isArray(row.assigned_channels) ? row.assigned_channels : [],
    is_owner: row.role === "owner",
    created_at: row.created_at,
  }));
}

/** Get connected channels in the workspace for channel assignment */
export async function getWorkspaceChannels(workspaceId: string): Promise<WorkspaceChannelDTO[]> {
  const res = await sql(
    `SELECT id, provider, external_account_id, metadata, status, credentials
     FROM public.integrations
     WHERE workspace_id = $1 
       AND status = 'connected'
       AND provider != 'facebook_account'
     ORDER BY provider ASC, created_at DESC`,
    [workspaceId],
  );

  return res.rows.map((row) => {
    const meta = (row.metadata as any) || {};
    const creds = (row.credentials as any) || {};
    const displayName = meta.display_name || meta.name || row.external_account_id || row.provider;
    return {
      id: row.id,
      provider: row.provider === "messenger" ? "facebook page" : row.provider,
      external_account_id: row.external_account_id,
      display_name: displayName,
      status: row.status,
      page_id: creds.page_id || null,
    };
  });
}

/** Create a new helper user under the workspace */
export async function createHelperUser(
  input: CreateHelperUserInput,
  requesterUserId: string,
): Promise<{ ok: true; memberId: string }> {
  const isOwner = await isWorkspaceOwner(input.workspaceId, requesterUserId);
  if (!isOwner) {
    throw new Error("Only the workspace owner can create helper users");
  }

  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !input.password || !input.fullName) {
    throw new Error("Full name, email, and password are required");
  }

  // 1. Strict validation: check if email is already registered anywhere on the platform
  const existing = await sql(`SELECT id FROM auth.users WHERE lower(email) = $1 LIMIT 1`, [cleanEmail]);
  if (existing.rows.length > 0) {
    throw new Error("This email is already registered on the platform. Please use a different email address.");
  }

  // 2. Hash password with bcrypt
  const hashedPassword = await bcrypt.hash(input.password, 10);
  const userId = crypto.randomUUID();

  // 3. Create user in auth.users
  await sql(
    `INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      raw_user_meta_data, raw_app_meta_data, aud, role, is_sso_user, is_anonymous, created_at, updated_at
    ) VALUES (
      $1, '00000000-0000-0000-0000-000000000000', $2, $3, NOW(),
      $4, '{"provider":"email","providers":["email"]}', 'authenticated', 'authenticated', false, false, NOW(), NOW()
    )`,
    [
      userId,
      cleanEmail,
      hashedPassword,
      JSON.stringify({ full_name: input.fullName.trim(), name: input.fullName.trim() }),
    ],
  );

  // 4. Ensure profile row exists
  await sql(
    `INSERT INTO public.profiles (id, email, full_name, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, updated_at = NOW()`,
    [userId, cleanEmail, input.fullName.trim()],
  );

  // 5. Add to workspace_members
  const memberRes = await sql(
    `INSERT INTO public.workspace_members (
      id, workspace_id, user_id, role, role_title, permissions, assigned_channels, created_at
    ) VALUES (
      gen_random_uuid(), $1, $2, 'member', $3, $4, $5, NOW()
    ) RETURNING id`,
    [
      input.workspaceId,
      userId,
      (input.roleTitle || "Support Specialist").trim(),
      JSON.stringify(input.permissions || DEFAULT_HELPER_PERMISSIONS),
      JSON.stringify(input.assignedChannels || []),
    ],
  );

  const memberId = memberRes.rows[0].id;

  // 6. Send welcome email with login credentials
  const wsRes = await sql(`SELECT name FROM public.workspaces WHERE id = $1 LIMIT 1`, [input.workspaceId]);
  const wsName = wsRes.rows[0]?.name || "Orbit Workspace";

  // [ROLE-FIX · Ahasanul] Not awaited: a slow mail server mustn't hold the Create button.
  void sendUserCredentialsEmail({
    to: cleanEmail,
    fullName: input.fullName.trim(),
    roleTitle: (input.roleTitle || "Support Specialist").trim(),
    workspaceName: wsName,
    password: input.password,
  }).catch((err) => console.error("[users.server] Could not send credentials email:", err));

  // 7. Audit log
  await logActivity({
    workspaceId: input.workspaceId,
    actorId: requesterUserId,
    action: "user.created",
    target: `${input.fullName.trim()} (${cleanEmail})`,
    metadata: {
      role_title: input.roleTitle,
      permissions: input.permissions,
      assigned_channels_count: input.assignedChannels?.length || 0,
    },
  });

  return { ok: true, memberId };
}

/** Update an existing helper user's role title, permissions, and assigned channels */
export async function updateHelperUser(
  input: UpdateHelperUserInput,
  requesterUserId: string,
): Promise<{ ok: true }> {
  const isOwner = await isWorkspaceOwner(input.workspaceId, requesterUserId);
  if (!isOwner) {
    throw new Error("Only the workspace owner can edit users");
  }

  const memberRes = await sql(
    `SELECT m.user_id, m.role, u.email FROM public.workspace_members m
     JOIN auth.users u ON u.id = m.user_id
     WHERE m.id = $1 AND m.workspace_id = $2 LIMIT 1`,
    [input.memberId, input.workspaceId],
  );

  if (!memberRes.rows[0]) throw new Error("User not found");
  if (memberRes.rows[0].role === "owner") {
    throw new Error("Cannot modify the workspace owner permissions here");
  }

  const targetUserId = memberRes.rows[0].user_id;

  // Update profile name
  if (input.fullName) {
    await sql(`UPDATE public.profiles SET full_name = $1 WHERE id = $2`, [
      input.fullName.trim(),
      targetUserId,
    ]);
  }

  // Update workspace_members
  await sql(
    `UPDATE public.workspace_members 
     SET role_title = $1, permissions = $2, assigned_channels = $3
     WHERE id = $4 AND workspace_id = $5`,
    [
      (input.roleTitle || "Member").trim(),
      JSON.stringify(input.permissions),
      JSON.stringify(input.assignedChannels || []),
      input.memberId,
      input.workspaceId,
    ],
  );

  // Audit log
  await logActivity({
    workspaceId: input.workspaceId,
    actorId: requesterUserId,
    action: "user.updated",
    target: `${input.fullName.trim()} (${memberRes.rows[0].email})`,
    metadata: {
      role_title: input.roleTitle,
      permissions: input.permissions,
      assigned_channels_count: input.assignedChannels?.length || 0,
    },
  });

  // Broadcast real-time permission update to workspace SSE stream
  try {
    const { inboxEvents } = await import("@/lib/inbox-events.server");
    inboxEvents.emit(`inbox:${input.workspaceId}`, {
      type: "user_permissions_updated",
      userId: targetUserId,
      memberId: input.memberId,
      permissions: input.permissions,
      assignedChannels: input.assignedChannels || [],
      roleTitle: (input.roleTitle || "Member").trim(),
    });
  } catch (err) {
    console.warn("[users.server] Could not broadcast user_permissions_updated event:", err);
  }

  return { ok: true };
}

/** Delete a helper user: preserves all workspace data, frees up the email */
export async function deleteHelperUser(
  workspaceId: string,
  memberId: string,
  requesterUserId: string,
): Promise<{ ok: true }> {
  const isOwner = await isWorkspaceOwner(workspaceId, requesterUserId);
  if (!isOwner) {
    throw new Error("Only the workspace owner can delete users");
  }

  const target = await sql(
    `SELECT m.user_id, m.role, u.email, p.full_name
     FROM public.workspace_members m
     JOIN auth.users u ON u.id = m.user_id
     LEFT JOIN public.profiles p ON p.id = m.user_id
     WHERE m.id = $1 AND m.workspace_id = $2 LIMIT 1`,
    [memberId, workspaceId],
  );

  if (!target.rows[0]) throw new Error("User not found");
  if (target.rows[0].role === "owner") {
    throw new Error("Cannot delete the workspace owner");
  }

  const targetUserId = target.rows[0].user_id;
  const targetEmail = target.rows[0].email;
  const targetName = target.rows[0].full_name || targetEmail;

  // 1. Set any foreign key references with NO ACTION to NULL
  await sql(`UPDATE public.contact_segments SET created_by = NULL WHERE created_by = $1`, [targetUserId]);
  await sql(`UPDATE public.email_journeys SET created_by = NULL WHERE created_by = $1`, [targetUserId]);

  // 2. Remove from workspace_members
  await sql(`DELETE FROM public.workspace_members WHERE id = $1 AND workspace_id = $2`, [
    memberId,
    workspaceId,
  ]);

  // 3. Delete from auth.users (cascades to profiles, sessions, etc.)
  await sql(`DELETE FROM auth.users WHERE id = $1`, [targetUserId]);

  // 4. Audit log
  await logActivity({
    workspaceId,
    actorId: requesterUserId,
    action: "user.deleted",
    target: `${targetName} (${targetEmail})`,
    metadata: { deleted_user_id: targetUserId },
  });

  // Broadcast real-time user deletion to workspace SSE stream
  try {
    const { inboxEvents } = await import("@/lib/inbox-events.server");
    inboxEvents.emit(`inbox:${workspaceId}`, {
      type: "user_deleted",
      userId: targetUserId,
      memberId,
    });
  } catch (err) {
    console.warn("[users.server] Could not broadcast user_deleted event:", err);
  }

  return { ok: true };
}

/** Send password reset link to a helper user */
export async function sendUserPasswordReset(
  workspaceId: string,
  memberId: string,
  requesterUserId: string,
): Promise<{ ok: true }> {
  const isOwner = await isWorkspaceOwner(workspaceId, requesterUserId);
  if (!isOwner) {
    throw new Error("Only the workspace owner can reset passwords for team users");
  }

  const target = await sql(
    `SELECT m.user_id, u.email, p.full_name
     FROM public.workspace_members m
     JOIN auth.users u ON u.id = m.user_id
     LEFT JOIN public.profiles p ON p.id = m.user_id
     WHERE m.id = $1 AND m.workspace_id = $2 LIMIT 1`,
    [memberId, workspaceId],
  );

  if (!target.rows[0]) throw new Error("User not found");

  const targetUserId = target.rows[0].user_id;
  const targetEmail = target.rows[0].email;
  const targetName = target.rows[0].full_name || targetEmail;

  const resetToken = crypto.randomBytes(32).toString("hex");

  // Save token in auth.users
  await sql(
    `UPDATE auth.users 
     SET recovery_token = $1, recovery_sent_at = NOW() 
     WHERE id = $2`,
    [resetToken, targetUserId],
  );

  await sendPasswordResetEmail({
    to: targetEmail,
    token: resetToken,
  });

  await logActivity({
    workspaceId,
    actorId: requesterUserId,
    action: "user.password_reset",
    target: `${targetName} (${targetEmail})`,
    metadata: {},
  });

  return { ok: true };
}

/** Helper user self-account deletion */
export async function deleteMyAccount(
  userId: string,
  passwordConfirm: string,
): Promise<{ ok: true }> {
  const userRow = await sql(
    `SELECT email, encrypted_password FROM auth.users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  if (!userRow.rows[0]) throw new Error("User not found");

  const valid = await bcrypt.compare(passwordConfirm, userRow.rows[0].encrypted_password);
  if (!valid) throw new Error("Incorrect password. Please verify and try again.");

  // Check if owner of any workspace
  const ownedWs = await sql(`SELECT id, name FROM public.workspaces WHERE owner_id = $1 LIMIT 1`, [
    userId,
  ]);
  if (ownedWs.rows.length > 0) {
    throw new Error(
      "Workspace owners cannot delete account here while owning workspaces. Please delete or transfer your workspace first.",
    );
  }

  // Fetch workspaces to log activity
  const mems = await sql(
    `SELECT workspace_id FROM public.workspace_members WHERE user_id = $1`,
    [userId],
  );
  for (const m of mems.rows) {
    await logActivity({
      workspaceId: m.workspace_id,
      actorId: userId,
      action: "user.self_deleted",
      target: userRow.rows[0].email,
      metadata: {},
    });
  }

  // Clean references
  await sql(`UPDATE public.contact_segments SET created_by = NULL WHERE created_by = $1`, [userId]);
  await sql(`UPDATE public.email_journeys SET created_by = NULL WHERE created_by = $1`, [userId]);
  await sql(`DELETE FROM public.workspace_members WHERE user_id = $1`, [userId]);
  await sql(`DELETE FROM auth.users WHERE id = $1`, [userId]);

  return { ok: true };
}

/** List recent activities / audit logs in the workspace */
export async function listWorkspaceActivities(params: {
  workspaceId: string;
  requesterUserId: string;
  filterUserId?: string | null;
  limit?: number;
}): Promise<WorkspaceActivityDTO[]> {
  const isOwner = await isWorkspaceOwner(params.workspaceId, params.requesterUserId);
  if (!isOwner) {
    throw new Error("Only the workspace owner can view workspace activities");
  }

  const limit = Math.min(Math.max(params.limit || 50, 1), 150);

  let query = `
    SELECT 
      a.id,
      a.workspace_id,
      a.actor_id,
      COALESCE(p.full_name, u.email, 'Team Member') as actor_name,
      COALESCE(u.email, '') as actor_email,
      p.avatar_url as actor_avatar,
      CASE WHEN m.role = 'owner' THEN 'Owner' ELSE COALESCE(m.role_title, 'Staff') END as actor_role_title,
      a.action,
      a.target,
      a.metadata,
      a.created_at
    FROM public.audit_logs a
    JOIN public.workspace_members m ON m.workspace_id = a.workspace_id AND m.user_id = a.actor_id
    LEFT JOIN auth.users u ON u.id = a.actor_id
    LEFT JOIN public.profiles p ON p.id = a.actor_id
    LEFT JOIN public.platform_admins pa ON pa.user_id = a.actor_id
    WHERE a.workspace_id = $1 AND pa.id IS NULL
  `;
  const queryParams: any[] = [params.workspaceId];

  if (params.filterUserId) {
    queryParams.push(params.filterUserId);
    query += ` AND a.actor_id = $${queryParams.length}`;
  }

  query += ` ORDER BY a.created_at DESC LIMIT $${queryParams.length + 1}`;
  queryParams.push(limit);

  const res = await sql(query, queryParams);

  return res.rows.map((row) => ({
    id: row.id,
    workspace_id: row.workspace_id,
    actor_id: row.actor_id,
    actor_name: row.actor_name,
    actor_email: row.actor_email,
    actor_avatar: row.actor_avatar,
    actor_role_title: row.actor_role_title || "Staff",
    action: row.action,
    target: row.target,
    metadata: row.metadata || {},
    created_at: row.created_at,
  }));
}

