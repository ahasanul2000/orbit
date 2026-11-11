// [ADMIN-WORKSPACE · Ahasanul] Super Admin → AI → Workspace access: every
// workspace with its connected channels, and the account the Super Admin
// enters, with its owner for the "You are inside" strip. Platform admins only.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { Workspace } from "@/lib/orbit-context";

export type AdminViewWorkspace = Workspace & {
  owner_email: string | null;
  owner_name: string | null;
};

/** One connected channel (a Facebook Page, an Instagram account, a website…). */
export type WorkspaceChannel = {
  id: string;
  provider: string;
  status: string;
  name: string;
  connected_at: string | null;
  /** What's wrong with it, if anything. */
  problem: string | null;
};

export type WorkspaceAccessRow = AdminViewWorkspace & { channels: WorkspaceChannel[] };

async function requireAdmin(userId: string) {
  const { requirePlatformAdmin } = await import("@/features/accounting/report.server");
  await requirePlatformAdmin(userId);
}

export const listWorkspaceAccess = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }): Promise<WorkspaceAccessRow[]> => {
    await requireAdmin(context.userId);
    const { sql } = await import("@/lib/db.server");
    const { rows } = await sql<WorkspaceAccessRow>(
      `select w.*, p.email as owner_email, p.full_name as owner_name,
              coalesce(ch.channels, '[]'::json) as channels
         from public.workspaces w
         left join public.profiles p on p.id = w.owner_id
         left join lateral (
           select json_agg(json_build_object(
                    'id', i.id,
                    'provider', i.provider::text,
                    'status', i.status::text,
                    'name', coalesce(nullif(i.metadata->>'display_name', ''),
                                     nullif(i.metadata->>'user_name', ''),
                                     nullif(i.metadata->>'website_url', ''),
                                     i.external_account_id, 'Unnamed'),
                    'connected_at', to_char(coalesce(i.connected_at, i.created_at) at time zone 'UTC',
                                            'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                    'problem', coalesce(nullif(i.last_error, ''),
                                        nullif(i.metadata->>'webhook_error', ''))
                  ) order by i.provider, coalesce(i.connected_at, i.created_at)) as channels
             from public.integrations i where i.workspace_id = w.id
         ) ch on true
        order by w.name`,
    );
    return rows;
  });

export const getAdminViewWorkspace = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i: { workspaceId: string }) =>
    z.object({ workspaceId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }): Promise<AdminViewWorkspace | null> => {
    await requireAdmin(context.userId);
    const { sql } = await import("@/lib/db.server");
    const { rows } = await sql<AdminViewWorkspace>(
      `select w.*, p.email as owner_email, p.full_name as owner_name
         from public.workspaces w
         left join public.profiles p on p.id = w.owner_id
        where w.id = $1`,
      [data.workspaceId],
    );
    return rows[0] ?? null;
  });
