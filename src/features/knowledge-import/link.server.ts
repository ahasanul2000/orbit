// [KNOWLEDGE-UPLOAD · Ahasanul] A new knowledge source is switched on for the
// workspace's active agents straight away, so nobody has to tick it on each
// agent. It can be switched off per agent later (Knowledge sources → Manage).
// Only new sources: existing links and ones switched off are never touched.

import { sql } from "@/lib/db.server";

/** Links the source to every active agent in its workspace. Never throws;
 *  returns how many agents got it. */
export async function linkSourceToAgents(workspaceId: string, sourceId: string): Promise<number> {
  try {
    const { rowCount } = await sql(
      `insert into public.agent_knowledge_sources (agent_id, source_id)
       select a.id, s.id
         from public.ai_agents a
         join public.knowledge_sources s on s.id = $2 and s.workspace_id = a.workspace_id
        where a.workspace_id = $1 and a.is_active
       on conflict do nothing`,
      [workspaceId, sourceId],
    );
    return rowCount ?? 0;
  } catch (e) {
    console.warn("[knowledge] couldn't link the new source to agents", (e as Error).message);
    return 0;
  }
}
