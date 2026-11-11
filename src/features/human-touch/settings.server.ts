// [HUMAN-TOUCH · Ahasanul] Access checks and saving an agent's switches.

import { sql } from "@/lib/db.server";
import { isPlatformAdmin } from "@/features/users/access.server"; // [ADMIN-WORKSPACE · Ahasanul]

import type { HumanTouch } from "./types";

/** The user is a member of the workspace and the agent belongs to it. */
export async function requireAgentAccess(
  userId: string,
  workspaceId: string,
  agentId: string,
  opts: { write?: boolean } = {},
): Promise<void> {
  const { rows } = await sql<{ role: string }>(
    `select m.role from public.workspace_members m
       join public.ai_agents a on a.workspace_id = m.workspace_id
      where m.workspace_id = $1 and m.user_id = $2 and a.id = $3 limit 1`,
    [workspaceId, userId, agentId],
  );
  const role = rows[0]?.role;
  if (!role && (await isPlatformAdmin(userId))) {
    // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner, if the agent is the account's
    const agent = await sql(`select 1 from public.ai_agents where id = $1 and workspace_id = $2`, [
      agentId,
      workspaceId,
    ]);
    if (agent.rows.length > 0) return;
  }
  if (!role) throw new Error("You don't have access to this agent.");
  if (opts.write && role === "viewer") throw new Error("Viewers can't change agent settings.");
}

export async function saveHumanTouch(
  workspaceId: string,
  agentId: string,
  userId: string,
  s: HumanTouch,
): Promise<HumanTouch> {
  const { rows } = await sql<HumanTouch>(
    `insert into public.agent_human_touch
       (agent_id, workspace_id, address_by_name, typing_delay, split_messages, updated_by, updated_at)
     values ($1, $2, $3, $4, $5, $6, now())
     on conflict (agent_id) do update set
       address_by_name = excluded.address_by_name, typing_delay = excluded.typing_delay,
       split_messages = excluded.split_messages, updated_by = excluded.updated_by, updated_at = now()
     returning address_by_name, typing_delay, split_messages`,
    [agentId, workspaceId, s.address_by_name, s.typing_delay, s.split_messages, userId],
  );
  return rows[0];
}
