// [CHECKOUT · Ahasanul] A notification (bell) for each member who handles a
// channel, and the owner even without a members row. Never throws: a missed
// notification must not stop an order or a reply.

import { sql } from "@/lib/db.server";

export async function notifyTeam(
  workspaceId: string,
  integrationId: string | null,
  note: { title: string; body: string; link: string },
): Promise<void> {
  try {
    const { hearsAboutChannel } = await import("@/features/users/channel-access");
    const { rows: members } = await sql<{
      user_id: string;
      role: string;
      permissions: { inbox?: boolean } | null;
      assigned_channels: string[] | null;
    }>(
      `select user_id, role, permissions, assigned_channels from public.workspace_members
        where workspace_id = $1
       union
       select w.owner_id, 'owner', null, null from public.workspaces w
        where w.id = $1
          and not exists (select 1 from public.workspace_members m
                           where m.workspace_id = w.id and m.user_id = w.owner_id)`,
      [workspaceId],
    );
    for (const m of members.filter((x) => hearsAboutChannel(x, integrationId ?? ""))) {
      await sql(
        `insert into public.notifications (workspace_id, user_id, type, title, body, link)
         values ($1, $2, 'message', $3, $4, $5)`,
        [workspaceId, m.user_id, note.title, note.body, note.link],
      );
    }
  } catch (e) {
    console.warn("[checkout] notification", e);
  }
}
