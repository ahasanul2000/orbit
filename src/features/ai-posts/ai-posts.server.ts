// Database access for AI Posts. Every call that takes a workspace id from the
// browser goes through requireMember first: the shared query client does not
// check membership, so this feature does it itself.

import type { QueryResultRow } from "pg";

import { sql } from "@/lib/db.server";
import { isPlatformAdmin } from "@/features/users/access.server"; // [ADMIN-WORKSPACE · Ahasanul]

import type { AiPost, ChatMessage, Platform, PostDraft } from "./types";

/** Runs a query and turns every timestamp into an ISO string.
 *
 *  pg returns timestamptz columns as Date objects, and the server-function
 *  transport carries them to the browser as Dates. The page then sends them
 *  back unchanged (say, an unedited schedule time), where the input check
 *  expects a string and rejects the save. Strings from here on keep every
 *  row exactly as the AiPost / ChatMessage types describe it. */
export async function sqlRows<T extends QueryResultRow>(text: string, params?: unknown[]) {
  const result = await sql<T>(text, params as never[]);
  for (const row of result.rows as Record<string, unknown>[]) {
    for (const key of Object.keys(row)) {
      const value = row[key];
      if (value instanceof Date) row[key] = value.toISOString();
    }
  }
  return result;
}

type Role = "owner" | "admin" | "member" | "viewer";

export async function requireMember(
  userId: string,
  workspaceId: string,
  opts: { write?: boolean } = {},
): Promise<Role> {
  const { rows } = await sql<{ role: Role }>(
    `select role from public.workspace_members where workspace_id = $1 and user_id = $2 limit 1`,
    [workspaceId, userId],
  );
  const role = rows[0]?.role;
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!role && (await isPlatformAdmin(userId))) return "owner";
  if (!role) throw new Error("You don't have access to this workspace.");
  if (opts.write && role === "viewer") throw new Error("Viewers can't change posts.");
  // [ROLE-FIX · Ahasanul]
  const access = await import("@/features/users/access.server");
  await access.requireAccess(userId, workspaceId, "ai_posts");
  return role;
}

const POST_COLUMNS = `id, workspace_id, page_ids, caption, image_url, image_prompt, platforms,
  scheduled_at, status, results, error, approved_at, published_at, created_at, updated_at`;

/* ------------------------------------------------------------------ */
/*  Posts                                                              */
/* ------------------------------------------------------------------ */

export async function listPosts(workspaceId: string): Promise<AiPost[]> {
  const { rows } = await sqlRows<AiPost>(
    `select ${POST_COLUMNS} from public.ai_posts where workspace_id = $1
     order by coalesce(scheduled_at, created_at) desc limit 500`,
    [workspaceId],
  );
  return rows;
}

export async function getPost(workspaceId: string, postId: string): Promise<AiPost> {
  const { rows } = await sqlRows<AiPost>(
    `select ${POST_COLUMNS} from public.ai_posts where id = $1 and workspace_id = $2`,
    [postId, workspaceId],
  );
  if (!rows[0]) throw new Error("Post not found.");
  return rows[0];
}

export async function insertPost(params: {
  workspaceId: string;
  userId: string;
  pageIds: string[];
  caption: string;
  imageUrl: string | null;
  imagePrompt: string | null;
  platforms: Platform[];
  scheduledAt: string | null;
}): Promise<AiPost> {
  const { rows } = await sqlRows<AiPost>(
    `insert into public.ai_posts
       (workspace_id, created_by, page_ids, caption, image_url, image_prompt, platforms, scheduled_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning ${POST_COLUMNS}`,
    [
      params.workspaceId,
      params.userId,
      params.pageIds,
      params.caption,
      params.imageUrl,
      params.imagePrompt,
      params.platforms,
      params.scheduledAt,
    ],
  );
  return rows[0];
}

export type PostPatch = Partial<{
  caption: string;
  image_url: string | null;
  image_prompt: string | null;
  platforms: Platform[];
  scheduled_at: string | null;
  page_ids: string[];
}>;

const PATCHABLE = new Set([
  "caption",
  "image_url",
  "image_prompt",
  "platforms",
  "scheduled_at",
  "page_ids",
]);

/** Edits a post that has not gone out yet. A scheduled post that is edited
 *  goes back to draft, so nothing publishes that nobody approved. */
export async function updatePost(
  workspaceId: string,
  postId: string,
  patch: PostPatch,
): Promise<AiPost> {
  const entries = Object.entries(patch).filter(([k, v]) => PATCHABLE.has(k) && v !== undefined);
  if (entries.length === 0) return getPost(workspaceId, postId);

  const sets = entries.map(([k], i) => `${k} = $${i + 3}`);
  const { rows } = await sqlRows<AiPost>(
    `update public.ai_posts
     set ${sets.join(", ")},
         status = case when status in ('scheduled', 'failed') then 'draft' else status end,
         approved_by = case when status in ('scheduled', 'failed') then null else approved_by end,
         approved_at = case when status in ('scheduled', 'failed') then null else approved_at end,
         updated_at = now()
     where id = $1 and workspace_id = $2 and status in ('draft', 'scheduled', 'failed')
     returning ${POST_COLUMNS}`,
    [postId, workspaceId, ...entries.map(([, v]) => v)],
  );
  if (!rows[0]) throw new Error("This post has already been published and can't be edited.");
  return rows[0];
}

/** Approving is what lets the scheduler publish the post. With now, the post
 *  is claimed for publishing in the same statement, so the cron cannot pick it
 *  up in between. */
export async function approvePost(
  workspaceId: string,
  postId: string,
  userId: string,
  opts: { now?: boolean } = {},
): Promise<AiPost> {
  const { rows } = await sqlRows<AiPost>(
    `update public.ai_posts
     set status = case when $4 then 'publishing' else 'scheduled' end,
         scheduled_at = case when $4 then now() else scheduled_at end,
         approved_by = $3, approved_at = now(), error = null, updated_at = now()
     where id = $1 and workspace_id = $2
       and (status in ('draft', 'failed') or ($4 and status = 'scheduled'))
       and ($4 or scheduled_at is not null)
     returning ${POST_COLUMNS}`,
    [postId, workspaceId, userId, Boolean(opts.now)],
  );
  if (!rows[0]) {
    throw new Error(
      opts.now
        ? "This post is already being published or has gone out."
        : "Set a date and time first, or choose Post now.",
    );
  }
  return rows[0];
}

/** Takes an approved post back to draft before its time comes. */
export async function unapprovePost(workspaceId: string, postId: string): Promise<AiPost> {
  const { rows } = await sqlRows<AiPost>(
    `update public.ai_posts
     set status = 'draft', approved_by = null, approved_at = null, updated_at = now()
     where id = $1 and workspace_id = $2 and status = 'scheduled'
     returning ${POST_COLUMNS}`,
    [postId, workspaceId],
  );
  if (!rows[0]) throw new Error("Only an approved post that hasn't gone out can be moved back.");
  return rows[0];
}

export async function deletePost(workspaceId: string, postId: string): Promise<void> {
  const { rowCount } = await sql(
    `delete from public.ai_posts where id = $1 and workspace_id = $2 and status <> 'publishing'`,
    [postId, workspaceId],
  );
  if (!rowCount) throw new Error("This post is being published right now. Try again in a minute.");
}

/* ------------------------------------------------------------------ */
/*  Chat                                                               */
/* ------------------------------------------------------------------ */

const MESSAGE_COLUMNS = `id, thread_id, role, content, image_url, draft, post_id, created_at`;

/** The user's most recent thread, or an empty one. */
export async function latestThread(
  workspaceId: string,
  userId: string,
): Promise<{ threadId: string | null; messages: ChatMessage[] }> {
  const { rows: last } = await sql<{ thread_id: string }>(
    `select thread_id from public.ai_post_messages
     where workspace_id = $1 and user_id = $2 order by created_at desc limit 1`,
    [workspaceId, userId],
  );
  const threadId = last[0]?.thread_id ?? null;
  if (!threadId) return { threadId: null, messages: [] };
  return { threadId, messages: await threadMessages(workspaceId, userId, threadId) };
}

export async function threadMessages(
  workspaceId: string,
  userId: string,
  threadId: string,
): Promise<ChatMessage[]> {
  const { rows } = await sqlRows<ChatMessage>(
    `select ${MESSAGE_COLUMNS} from public.ai_post_messages
     where workspace_id = $1 and user_id = $2 and thread_id = $3
     order by created_at asc limit 200`,
    [workspaceId, userId, threadId],
  );
  return rows;
}

export async function insertMessage(params: {
  workspaceId: string;
  userId: string;
  threadId: string;
  role: "user" | "assistant";
  content: string;
  imageUrl?: string | null;
  draft?: PostDraft | null;
}): Promise<ChatMessage> {
  const { rows } = await sqlRows<ChatMessage>(
    `insert into public.ai_post_messages (workspace_id, user_id, thread_id, role, content, image_url, draft)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning ${MESSAGE_COLUMNS}`,
    [
      params.workspaceId,
      params.userId,
      params.threadId,
      params.role,
      params.content,
      params.imageUrl ?? null,
      params.draft ? JSON.stringify(params.draft) : null,
    ],
  );
  return rows[0];
}

export async function getMessage(
  workspaceId: string,
  userId: string,
  messageId: string,
): Promise<ChatMessage> {
  const { rows } = await sqlRows<ChatMessage>(
    `select ${MESSAGE_COLUMNS} from public.ai_post_messages
     where id = $1 and workspace_id = $2 and user_id = $3`,
    [messageId, workspaceId, userId],
  );
  if (!rows[0]) throw new Error("Message not found.");
  return rows[0];
}

export async function linkMessageToPost(messageId: string, postId: string): Promise<void> {
  await sql(`update public.ai_post_messages set post_id = $2 where id = $1`, [messageId, postId]);
}
