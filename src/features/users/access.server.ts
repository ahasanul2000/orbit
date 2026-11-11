// [ROLE-FIX · Ahasanul] What a helper may do, checked on the server: the menu and
// the page guard only hide things from someone using the app normally.
import { sql } from "@/lib/db.server";
import type { HelperUserPermissions } from "./types";

type Perm = keyof HelperUserPermissions;
type Member = {
  role: string;
  permissions: Partial<HelperUserPermissions> | null;
  assigned_channels: unknown;
};

const NO_ACCESS = "You don't have access to this workspace.";
const NO_PERMISSION = "You don't have permission to do this.";

async function memberOf(workspaceId: string, userId: string): Promise<Member | null> {
  const { rows } = await sql<Member>(
    `select role, permissions, assigned_channels from public.workspace_members
      where workspace_id = $1 and user_id = $2 limit 1`,
    [workspaceId, userId],
  );
  return rows[0] ?? null;
}

/** [ADMIN-WORKSPACE · Ahasanul] exported: other access checks let the Super Admin in too. */
export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const { rows } = await sql(`select 1 from public.platform_admins where user_id = $1 limit 1`, [
    userId,
  ]);
  return rows.length > 0;
}

/** The caller belongs to the workspace and, for a helper, has one of `perms`.
 *  With no `perms`, belonging is enough. Returns null for full access. */
export async function requireAccess(
  userId: string,
  workspaceId: string,
  ...perms: Perm[]
): Promise<Member | null> {
  const member = await memberOf(workspaceId, userId);
  if (!member) {
    if (await isPlatformAdmin(userId)) return null;
    throw new Error(NO_ACCESS);
  }
  if (member.role === "owner") return null;
  if (perms.length > 0 && !perms.some((p) => member.permissions?.[p] === true)) {
    throw new Error(NO_PERMISSION);
  }
  return member;
}

/** Owner-only pages: Contacts, Dashboard, invitations. */
export async function requireOwner(userId: string, workspaceId: string): Promise<void> {
  const member = await memberOf(workspaceId, userId);
  if (member?.role === "owner") return;
  if (!member && (await isPlatformAdmin(userId))) return;
  throw new Error(member ? NO_PERMISSION : NO_ACCESS);
}

export function assignedChannels(member: { assigned_channels: unknown }): string[] {
  return Array.isArray(member.assigned_channels) ? (member.assigned_channels as string[]) : [];
}

/** As requireAccess, and a helper must be assigned this channel. */
export async function requireChannel(
  userId: string,
  integrationId: string | null | undefined,
  workspaceId: string,
  ...perms: Perm[]
): Promise<void> {
  const member = await requireAccess(userId, workspaceId, ...perms);
  if (!integrationId) {
    if (member) throw new Error(NO_PERMISSION);
    return;
  }
  const { rows } = await sql(
    `select 1 from public.integrations where id = $1 and workspace_id = $2 limit 1`,
    [integrationId, workspaceId],
  );
  if (rows.length === 0) throw new Error(NO_ACCESS);
  if (member && !assignedChannels(member).includes(integrationId)) throw new Error(NO_PERMISSION);
}

const ROW_TABLES = {
  catalog_items: "catalog_items",
  catalog_categories: "catalog_categories",
  knowledge_sources: "knowledge_sources",
  ai_agents: "ai_agents",
  agent_deployments: "agent_deployments",
  conversations: "conversations",
  social_posts: "social_posts",
  social_comments: "social_comments",
  integrations: "integrations",
} as const;

/** The workspace (and channel, where the table has one) a row belongs to. */
export async function rowOwner(
  table: keyof typeof ROW_TABLES,
  id: string,
): Promise<{ workspaceId: string; integrationId: string | null }> {
  const hasChannel =
    table === "conversations" || table === "social_posts" || table === "social_comments";
  const { rows } = await sql<{ workspace_id: string; integration_id: string | null }>(
    `select workspace_id${hasChannel ? ", integration_id" : ", null as integration_id"}
       from public.${ROW_TABLES[table]} where id = $1 limit 1`,
    [id],
  );
  if (!rows[0]) throw new Error("Not found.");
  return { workspaceId: rows[0].workspace_id, integrationId: rows[0].integration_id };
}

/** A helper can change only common products and those of their own channels. */
export async function requireCatalogItem(userId: string, itemId: string): Promise<void> {
  const { workspaceId } = await rowOwner("catalog_items", itemId);
  const member = await requireAccess(userId, workspaceId, "inventory");
  if (!member) return;
  const { rows } = await sql<{ assigned_channels: unknown }>(
    `select assigned_channels from public.catalog_items where id = $1 limit 1`,
    [itemId],
  );
  const onItem = assignedChannels({ assigned_channels: rows[0]?.assigned_channels });
  const mine = assignedChannels(member);
  if (onItem.length > 0 && !onItem.some((c) => mine.includes(c))) throw new Error(NO_PERMISSION);
}
