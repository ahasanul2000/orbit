// [CLAIMED-PAGE · Ahasanul] The other workspaces a page/number is connected in,
// with each workspace's name and owner's email.

import { sql } from "@/lib/db.server";

import type { ClaimOwner } from "./owner";

export async function claimOwners(
  provider: string,
  workspaceId: string,
): Promise<Map<string, ClaimOwner>> {
  const { rows } = await sql<{
    external_account_id: string;
    workspace: string | null;
    email: string | null;
  }>(
    `select i.external_account_id, w.name as workspace, p.email
       from public.integrations i
       join public.workspaces w on w.id = i.workspace_id
       left join public.profiles p on p.id = w.owner_id
      where i.provider = $1 and i.status = 'connected' and i.workspace_id <> $2
        and i.external_account_id is not null`,
    [provider, workspaceId],
  );
  return new Map(
    rows.map((r) => [r.external_account_id, { workspace: r.workspace, email: r.email }]),
  );
}
