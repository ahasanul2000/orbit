// Database access for AI Posts. Every call that takes a workspace id from the
// browser goes through requireMember first: the shared query client does not
// check membership, so this feature does it itself.

import { sql } from "@/lib/db.server";

import type { AiPost, ChatMessage, Platform, PostAccount, PostDraft } from "./types";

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
  if (!role) throw new Error("You don't have access to this workspace.");
  if (opts.write && role === "viewer") throw new Error("Viewers can't change posts.");
  return role;
}

const POST_COLUMNS = `id, workspace_id, account_id, caption, image_url, image_prompt, platforms,
  scheduled_at, status, results, error, approved_at, published_at, created_at, updated_at`;

/* ------------------------------------------------------------------ */
/*  Posts                                                              */
/* ------------------------------------------------------------------ */

export async function listPosts(workspaceId: string): Promise<AiPost[]> {
  const { rows } = await sql<AiPost>(
    `select ${POST_COLUMNS} from public.ai_posts where workspace_id = $1
     order by coalesce(scheduled_at, created_at) desc limit 500`,
    [workspaceId],
  );
  return rows;
}

export async function getPost(workspaceId: string, postId: string): Promise<AiPost> {
  const { rows } = await sql<AiPost>(
    `select ${POST_COLUMNS} from public.ai_posts where id = $1 and workspace_id = $2`,
    [postId, workspaceId],
  );
  if (!rows[0]) throw new Error("Post not found.");
  return rows[0];
}

export async function insertPost(params: {
  workspaceId: string;
  userId: string;
  accountId: string | null;
  caption: string;
  imageUrl: string | null;
  imagePrompt: string | null;
  platforms: Platform[];
  scheduledAt: string | null;
}): Promise<AiPost> {
  const { rows } = await sql<AiPost>(
    `insert into public.ai_posts
       (workspace_id, created_by, account_id, caption, image_url, image_prompt, platforms, scheduled_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning ${POST_COLUMNS}`,
    [
      params.workspaceId,
      params.userId,
      params.accountId,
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
  account_id: string | null;
}>;

const PATCHABLE = new Set([
  "caption",
  "image_url",
  "image_prompt",
  "platforms",
  "scheduled_at",
  "account_id",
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
  const { rows } = await sql<AiPost>(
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
  const { rows } = await sql<AiPost>(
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
  const { rows } = await sql<AiPost>(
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
  const { rows } = await sql<ChatMessage>(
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
  const { rows } = await sql<ChatMessage>(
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
  const { rows } = await sql<ChatMessage>(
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

/* ------------------------------------------------------------------ */
/*  Connected Pages                                                    */
/* ------------------------------------------------------------------ */

export async function listAccounts(workspaceId: string): Promise<PostAccount[]> {
  const { rows } = await sql<PostAccount>(
    `select id, page_id, page_name, ig_business_id, ig_username
     from public.ai_post_accounts where workspace_id = $1 order by page_name nulls last`,
    [workspaceId],
  );
  return rows;
}

export async function accountWithToken(
  workspaceId: string,
  accountId: string,
): Promise<(PostAccount & { page_access_token: string }) | null> {
  const { rows } = await sql<PostAccount & { page_access_token: string }>(
    `select id, page_id, page_name, ig_business_id, ig_username, page_access_token
     from public.ai_post_accounts where id = $1 and workspace_id = $2`,
    [accountId, workspaceId],
  );
  return rows[0] ?? null;
}

export async function upsertAccount(params: {
  workspaceId: string;
  userId: string | null;
  pageId: string;
  pageName: string | null;
  pageAccessToken: string;
  igBusinessId: string | null;
  igUsername: string | null;
}): Promise<void> {
  await sql(
    `insert into public.ai_post_accounts
       (workspace_id, connected_by, page_id, page_name, page_access_token, ig_business_id, ig_username)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (workspace_id, page_id) do update
       set page_name = excluded.page_name,
           page_access_token = excluded.page_access_token,
           ig_business_id = excluded.ig_business_id,
           ig_username = excluded.ig_username,
           connected_by = coalesce(excluded.connected_by, public.ai_post_accounts.connected_by),
           updated_at = now()`,
    [
      params.workspaceId,
      params.userId,
      params.pageId,
      params.pageName,
      params.pageAccessToken,
      params.igBusinessId,
      params.igUsername,
    ],
  );
}

export async function deleteAccount(workspaceId: string, accountId: string): Promise<void> {
  await sql(`delete from public.ai_post_accounts where id = $1 and workspace_id = $2`, [
    accountId,
    workspaceId,
  ]);
}
