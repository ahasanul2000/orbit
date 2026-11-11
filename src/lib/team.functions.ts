import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

export const listMembers = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("workspace_members")
      .select("id, role, department, created_at, user_id")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    const memberList = rows ?? [];
    const userIds = memberList.map((m) => m.user_id);
    let profilesById: Record<string, { id: string; email: string | null; full_name: string | null; avatar_url: string | null; title: string | null }> = {};
    if (userIds.length) {
      const { data: profs } = await context.orbit
        .from("profiles")
        .select("id, email, full_name, avatar_url, title")
        .in("id", userIds);
      for (const p of profs ?? []) profilesById[p.id] = p;
    }
    return memberList.map((m) => ({ ...m, profile: profilesById[m.user_id] ?? null }));
  });

export const listInvitations = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("invitations")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        email: z.string().email(),
        role: z.enum(["admin", "member", "viewer"]).default("member"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Owner/admin only
    const { data: roleRow } = await context.orbit.rpc("workspace_role", {
      _workspace_id: data.workspaceId,
      _user_id: context.userId,
    });
    if (
      (!roleRow || !["owner", "admin"].includes(String(roleRow))) &&
      // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
      !(await (await import("@/features/users/access.server")).isPlatformAdmin(context.userId))
    ) {
      throw new Error("Only owners or admins can invite members");
    }
    const { data: row, error } = await context.orbit
      .from("invitations")
      .insert({
        workspace_id: data.workspaceId,
        email: data.email.toLowerCase(),
        role: data.role,
        invited_by: context.userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const revokeInvitation = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { error } = await context.orbit
      .from("invitations")
      .update({ status: "revoked" })
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateMemberRole = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        memberId: z.string().uuid(),
        role: z.enum(["admin", "member", "viewer"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: roleRow } = await context.orbit.rpc("workspace_role", {
      _workspace_id: data.workspaceId,
      _user_id: context.userId,
    });
    if (
      (!roleRow || !["owner", "admin"].includes(String(roleRow))) &&
      // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
      !(await (await import("@/features/users/access.server")).isPlatformAdmin(context.userId))
    ) {
      throw new Error("Only owners or admins can change roles");
    }
    const { error } = await context.orbit
      .from("workspace_members")
      .update({ role: data.role })
      .eq("id", data.memberId)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z.object({ workspaceId: z.string().uuid(), memberId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: roleRow } = await context.orbit.rpc("workspace_role", {
      _workspace_id: data.workspaceId,
      _user_id: context.userId,
    });
    if (
      (!roleRow || !["owner", "admin"].includes(String(roleRow))) &&
      // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
      !(await (await import("@/features/users/access.server")).isPlatformAdmin(context.userId))
    ) {
      throw new Error("Only owners or admins can remove members");
    }
    const { error } = await context.orbit
      .from("workspace_members")
      .delete()
      .eq("id", data.memberId)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
