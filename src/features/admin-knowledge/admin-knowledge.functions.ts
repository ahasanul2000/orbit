// [ADMIN-KNOWLEDGE · Ahasanul] Super Admin → Knowledge base: the list of
// accounts to pick from. Reading and changing a knowledge base goes through the
// usual Knowledge functions, which already let platform admins into any workspace.

import { createServerFn } from "@tanstack/react-start";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { Workspace } from "@/lib/orbit-context";

export type KnowledgeAccount = Workspace & {
  owner_email: string | null;
  owner_name: string | null;
  sources: number;
};

export const listKnowledgeAccounts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }): Promise<KnowledgeAccount[]> => {
    const { requirePlatformAdmin } = await import("@/features/accounting/report.server");
    await requirePlatformAdmin(context.userId);
    const { sql } = await import("@/lib/db.server");
    const { rows } = await sql<KnowledgeAccount>(
      `select w.*, p.email as owner_email, p.full_name as owner_name,
              (select count(*)::int from public.knowledge_sources k where k.workspace_id = w.id) as sources
         from public.workspaces w
         left join public.profiles p on p.id = w.owner_id
        order by sources desc, w.name`,
    );
    return rows;
  });
