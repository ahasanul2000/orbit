// [COMMON-REPLIES · Ahasanul] Database side of common replies, and the check
// that runs before an agent asks the AI.
//
// findCommonReply() must never stop a reply going out: any error (the table
// not migrated yet, the database busy) is logged and treated as "no match",
// so the AI answers exactly as it did before this feature.

import type { QueryResultRow } from "pg";

import { sql } from "@/lib/db.server";
import { isPlatformAdmin } from "@/features/users/access.server"; // [ADMIN-WORKSPACE · Ahasanul]

import { findMatch, type CommonReply, type MatchMode } from "./match";

/** pg hands back timestamps as Dates; the page needs plain strings. */
async function rows<T extends QueryResultRow>(text: string, params?: unknown[]): Promise<T[]> {
  const result = await sql<T>(text, params as never[]);
  for (const row of result.rows as Record<string, unknown>[]) {
    for (const key of Object.keys(row)) {
      if (row[key] instanceof Date) row[key] = (row[key] as Date).toISOString();
    }
  }
  return result.rows;
}

const COLUMNS = `id, workspace_id, keywords, reply, agent_ids, match_mode, is_enabled,
  use_count, last_used_at, created_at, updated_at`;

export async function requireMember(
  userId: string,
  workspaceId: string,
  opts: { write?: boolean } = {},
): Promise<void> {
  const found = await rows<{ role: string }>(
    `select role from public.workspace_members where workspace_id = $1 and user_id = $2 limit 1`,
    [workspaceId, userId],
  );
  const role = found[0]?.role;
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!role && (await isPlatformAdmin(userId))) return;
  if (!role) throw new Error("You don't have access to this workspace.");
  if (opts.write && role === "viewer") throw new Error("Viewers can't change common replies.");
}

export async function listReplies(workspaceId: string): Promise<CommonReply[]> {
  return rows<CommonReply>(
    `select ${COLUMNS} from public.common_replies where workspace_id = $1
     order by created_at desc`,
    [workspaceId],
  );
}

export type ReplyInput = {
  keywords: string[];
  reply: string;
  agent_ids: string[];
  match_mode: MatchMode;
  is_enabled: boolean;
};

/** Keeps only agents that belong to this workspace. */
async function ownAgents(workspaceId: string, agentIds: string[]): Promise<string[]> {
  if (agentIds.length === 0) return [];
  const found = await rows<{ id: string }>(
    `select id from public.ai_agents where workspace_id = $1 and id = any($2::uuid[])`,
    [workspaceId, agentIds],
  );
  if (found.length !== new Set(agentIds).size) {
    throw new Error("One of those agents isn't in this workspace.");
  }
  return found.map((r) => r.id);
}

export async function createReply(
  workspaceId: string,
  userId: string,
  input: ReplyInput,
): Promise<CommonReply> {
  const agents = await ownAgents(workspaceId, input.agent_ids);
  const created = await rows<CommonReply>(
    `insert into public.common_replies
       (workspace_id, keywords, reply, agent_ids, match_mode, is_enabled, created_by)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning ${COLUMNS}`,
    [workspaceId, input.keywords, input.reply, agents, input.match_mode, input.is_enabled, userId],
  );
  return created[0];
}

export async function updateReply(
  workspaceId: string,
  replyId: string,
  input: Partial<ReplyInput>,
): Promise<CommonReply> {
  const patch: Record<string, unknown> = { ...input };
  if (input.agent_ids) patch.agent_ids = await ownAgents(workspaceId, input.agent_ids);
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (entries.length === 0) throw new Error("Nothing to change.");
  const sets = entries.map(([k], i) => `${k} = $${i + 3}`);
  const updated = await rows<CommonReply>(
    `update public.common_replies set ${sets.join(", ")}, updated_at = now()
     where id = $1 and workspace_id = $2
     returning ${COLUMNS}`,
    [replyId, workspaceId, ...entries.map(([, v]) => v)],
  );
  if (!updated[0]) throw new Error("That reply no longer exists.");
  return updated[0];
}

export async function deleteReply(workspaceId: string, replyId: string): Promise<void> {
  await sql(`delete from public.common_replies where id = $1 and workspace_id = $2`, [
    replyId,
    workspaceId,
  ]);
}

/** The fixed answer for this message, or null to let the AI answer. Never
 *  throws. */
export async function findCommonReply(params: {
  agentId: string | null;
  /** When unknown it is looked up from the agent. */
  workspaceId?: string | null;
  text: string;
}): Promise<string | null> {
  try {
    if (!params.text.trim()) return null;
    let workspaceId = params.workspaceId ?? null;
    if (!workspaceId && params.agentId) {
      const agent = await rows<{ workspace_id: string }>(
        `select workspace_id from public.ai_agents where id = $1 limit 1`,
        [params.agentId],
      );
      workspaceId = agent[0]?.workspace_id ?? null;
    }
    if (!workspaceId) return null;

    const replies = await rows<CommonReply>(
      `select ${COLUMNS} from public.common_replies
       where workspace_id = $1 and is_enabled`,
      [workspaceId],
    );
    const match = findMatch(replies, params.text, params.agentId);
    if (!match) return null;

    // Counting is nice to have; it never holds up the reply.
    void sql(
      `update public.common_replies set use_count = use_count + 1, last_used_at = now()
       where id = $1`,
      [match.reply.id],
    ).catch(() => {});
    return match.reply.reply;
  } catch (error) {
    console.error(
      "[common-replies] lookup failed, the AI will answer",
      (error as { code?: string })?.code ?? String(error).slice(0, 120),
    );
    return null;
  }
}
