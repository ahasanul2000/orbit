// [AGENT-DEFAULTS · Ahasanul] Reading and saving the platform's agent
// defaults (platform_settings, key "agent_defaults"), and adding the default
// common replies to a workspace once, with its first new agent.
//
// Adding replies must never stop an agent being created: any problem (tables
// not migrated, the database busy) is logged and skipped.

import { sql } from "@/lib/db.server";

import { normalizeDefaults, type AgentDefaults } from "./types";

const SETTING_KEY = "agent_defaults";

export async function getAgentDefaults(): Promise<AgentDefaults> {
  try {
    const { rows } = await sql<{ value: { value?: unknown } | null }>(
      `select value from public.platform_settings where key = $1 limit 1`,
      [SETTING_KEY],
    );
    return normalizeDefaults(rows[0]?.value?.value);
  } catch (error) {
    console.error(
      "[agent-defaults] couldn't read defaults, using built-in",
      String(error).slice(0, 120),
    );
    return normalizeDefaults(null);
  }
}

export async function saveAgentDefaults(
  defaults: AgentDefaults,
  userId: string,
): Promise<AgentDefaults> {
  const clean = normalizeDefaults(defaults);
  await sql(
    `insert into public.platform_settings (key, value, is_secret, updated_by, updated_at)
     values ($1, $2, false, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by,
       updated_at = now()`,
    [SETTING_KEY, JSON.stringify({ value: clean }), userId],
  );
  return clean;
}

export async function requirePlatformAdmin(userId: string): Promise<void> {
  const { rows } = await sql<{ ok: number }>(
    `select 1 as ok from public.platform_admins where user_id = $1 limit 1`,
    [userId],
  );
  if (!rows[0]) throw new Error("Only platform admins can change agent defaults.");
}

/** Adds the default common replies to a workspace the first time it creates
 *  an agent, as replies for all agents. Never again after that, even if the
 *  workspace deletes them. Never throws; returns how many were added. */
export async function addDefaultRepliesOnce(
  workspaceId: string,
  userId: string | null,
): Promise<number> {
  try {
    // Claim the workspace first, so two agents created together add once.
    const claim = await sql(
      `insert into public.workspace_agent_defaults_applied (workspace_id) values ($1)
       on conflict (workspace_id) do nothing`,
      [workspaceId],
    );
    if (!claim.rowCount) return 0;

    const { common_replies } = await getAgentDefaults();
    for (const r of common_replies) {
      await sql(
        `insert into public.common_replies
           (workspace_id, keywords, reply, agent_ids, match_mode, is_enabled, created_by)
         values ($1, $2, $3, '{}'::uuid[], $4, true, $5)`,
        [workspaceId, r.keywords, r.reply, r.match_mode, userId],
      );
    }
    await sql(
      `update public.workspace_agent_defaults_applied set replies_added = $2 where workspace_id = $1`,
      [workspaceId, common_replies.length],
    );
    return common_replies.length;
  } catch (error) {
    console.error(
      "[agent-defaults] couldn't add default replies",
      (error as { code?: string })?.code ?? String(error).slice(0, 120),
    );
    return 0;
  }
}
