// [ADMIN-WORKSPACE · Ahasanul] The account the Super Admin enters, with its
// owner for the "You are inside" strip. Platform admins only.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { Workspace } from "@/lib/orbit-context";

export type AdminViewWorkspace = Workspace & {
  owner_email: string | null;
  owner_name: string | null;
};

export const getAdminViewWorkspace = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i: { workspaceId: string }) =>
    z.object({ workspaceId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }): Promise<AdminViewWorkspace | null> => {
    const { requirePlatformAdmin } = await import("@/features/accounting/report.server");
    await requirePlatformAdmin(context.userId);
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
