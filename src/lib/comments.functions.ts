import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { sql } from "@/lib/db.server";
import { COMMENT_AI_MAX_CHARS } from "@/features/comment-automation/constants";
import {
  syncFacebookPostsAndComments,
  syncInstagramMediaAndComments,
  replyFacebookComment,
  replyInstagramComment,
  sendFacebookCommentPrivateReply,
  sendInstagramCommentPrivateReply,
  toggleSocialCommentHidden,
  deleteSocialComment,
  editSocialComment,
} from "@/lib/comments.server";

export interface ConnectedAccount {
  id: string;
  provider: "messenger" | "instagram";
  external_account_id: string;
  display_name: string;
  page_id?: string;
  status: string;
}

/** Get connected Facebook Pages and Instagram accounts for the current workspace */
export const getConnectedSocialAccounts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    const memberRes = await sql(
      `SELECT role, permissions, assigned_channels FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
      [data.workspaceId, context.userId],
    );
    const member = memberRes.rows[0];
    let channelFilter = "";
    const params: any[] = [data.workspaceId];
    if (member && member.role !== 'owner') {
      const perms = member.permissions || {};
      if (perms.comments === false) return [];
      const assigned: string[] = Array.isArray(member.assigned_channels) ? member.assigned_channels : [];
      if (assigned.length === 0) return [];
      params.push(assigned);
      channelFilter = " AND id = ANY($2::uuid[])";
    }
    const res = await sql(
      `SELECT id, provider, external_account_id, metadata, status, credentials
       FROM public.integrations
       WHERE workspace_id = $1 
         AND provider IN ('messenger', 'instagram')
         AND status = 'connected'${channelFilter}
       ORDER BY created_at DESC;`,
      params, // [ROLE-FIX · Ahasanul] the helper's channels only
    );

    return res.rows.map((row) => ({
      id: row.id,
      provider: row.provider as "messenger" | "instagram",
      external_account_id: row.external_account_id,
      display_name: (row.metadata as any)?.display_name || (row.metadata as any)?.name || row.external_account_id,
      page_id: (row.credentials as any)?.page_id || null,
      status: row.status,
    })) as ConnectedAccount[];
  });

/** List social posts with their comment counts and account details */
export const listSocialPosts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          integrationId: z.string().uuid().optional().nullable(),
          search: z.string().optional(),
          limit: z.number().min(1).max(200).default(20),
          offset: z.number().min(0).default(0),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    const params: any[] = [data.workspaceId];
    // [ROLE-FIX · Ahasanul] A helper's "All accounts" means their assigned channels.
    const memberRes = await sql(
      `SELECT role, permissions, assigned_channels FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
      [data.workspaceId, context.userId],
    );
    const member = memberRes.rows[0];
    const assigned: string[] | null =
      member && member.role !== "owner"
        ? Array.isArray(member.assigned_channels)
          ? member.assigned_channels
          : []
        : null;
    if (assigned && (member.permissions?.comments === false || assigned.length === 0)) return [];
    let query = `
      SELECT 
        p.id, p.workspace_id, p.integration_id, p.platform, p.external_post_id,
        p.caption, p.media_url, p.media_type, p.permalink, p.comments_count, p.posted_at,
        p.metadata,
        p.linked_product_id, p.product_metadata,
        prod.name AS linked_product_name,
        prod.price AS linked_product_price,
        prod.currency AS linked_product_currency,
        prod.sku AS linked_product_sku,
        i.metadata->>'display_name' AS account_name,
        (SELECT COUNT(*) FROM public.social_comments c WHERE c.post_id = p.id AND c.is_deleted = false) AS local_comments_count,
        (SELECT COUNT(*) FROM public.social_comments c WHERE c.post_id = p.id AND c.ai_replied = true AND c.is_deleted = false) AS ai_replied_count
      FROM public.social_posts p
      JOIN public.integrations i ON i.id = p.integration_id
      LEFT JOIN public.catalog_items prod ON prod.id = p.linked_product_id
      WHERE p.workspace_id = $1
        AND i.status = 'connected'
        AND (i.metadata->>'suspended_by_admin' IS NULL OR i.metadata->>'suspended_by_admin' != 'true')
    `;

    if (assigned) {
      params.push(assigned);
      query += ` AND p.integration_id = ANY($${params.length}::uuid[])`;
    }

    if (data.integrationId) {
      params.push(data.integrationId);
      query += ` AND p.integration_id = $${params.length}`;
    }

    if (data.search && data.search.trim()) {
      params.push(`%${data.search.trim()}%`);
      query += ` AND (p.caption ILIKE $${params.length})`;
    }

    query += ` ORDER BY p.posted_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2};`;
    params.push(data.limit, data.offset);

    const res = await sql(query, params);
    return res.rows;
  });

/** Trigger a manual sync of posts & comments from Meta Graph API */
export const syncSocialAccountPosts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          integrationId: z.string().uuid().optional().nullable(),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    if (data.integrationId) {
      await access.requireChannel(context.userId, data.integrationId, data.workspaceId, "comments");
    } else {
      await access.requireAccess(context.userId, data.workspaceId, "comments");
    }
    let accountsRes;
    if (data.integrationId) {
      accountsRes = await sql(
        `SELECT id, provider, external_account_id, credentials 
         FROM public.integrations 
         WHERE id = $1 AND workspace_id = $2 AND status = 'connected';`,
        [data.integrationId, data.workspaceId],
      );
    } else {
      accountsRes = await sql(
        `SELECT id, provider, external_account_id, credentials 
         FROM public.integrations 
         WHERE workspace_id = $1 AND provider IN ('messenger', 'instagram') AND status = 'connected';`,
        [data.workspaceId],
      );
    }

    let totalPosts = 0;
    let totalComments = 0;
    const errors: string[] = [];

    for (const acc of accountsRes.rows) {
      const accessToken = (acc.credentials as any)?.access_token;
      if (!accessToken) continue;

      try {
        const { autoSubscribe } = await import("@/lib/meta-oauth.server");
        await autoSubscribe(acc.provider, accessToken, { page_id: acc.external_account_id }).catch(() => {});

        if (acc.provider === "messenger") {
          const res = await syncFacebookPostsAndComments({
            workspaceId: data.workspaceId,
            integrationId: acc.id,
            pageId: acc.external_account_id,
            pageAccessToken: accessToken,
          });
          totalPosts += res.postsSynced;
          totalComments += res.commentsSynced;

          // Automatically resolve customer names for existing comments from stored Page replies
          try {
            const { resolveCommentsFromStoredReplies } = await import("@/lib/comments.server");
            await resolveCommentsFromStoredReplies(acc.id);
          } catch (rErr) {
            console.warn("[comments.functions] Stored replies name resolver warning:", rErr);
          }
        } else if (acc.provider === "instagram") {
          const res = await syncInstagramMediaAndComments({
            workspaceId: data.workspaceId,
            integrationId: acc.id,
            igBusinessId: acc.external_account_id,
            pageAccessToken: accessToken,
          });
          totalPosts += res.postsSynced;
          totalComments += res.commentsSynced;
        }

        // Trigger AI Comment Automation for any new unreplied customer comments if enabled
        try {
          const setRes = await sql(
            `SELECT is_enabled FROM public.comment_automation_settings WHERE integration_id = $1;`,
            [acc.id],
          );
          if (setRes.rows[0]?.is_enabled) {
            const { handleNewCommentAutomation } = await import("@/lib/comment-automation.server");
            const unreplied = await sql(
              `SELECT c.id FROM public.social_comments c
               WHERE c.integration_id = $1 
                 AND c.is_from_page = false 
                 AND c.ai_replied = false 
                 AND c.private_reply_sent = false
                 AND c.is_deleted = false
                 AND NOT EXISTS (
                   SELECT 1 FROM public.social_comments r 
                   WHERE r.post_id = c.post_id 
                     AND r.parent_external_id = c.external_comment_id 
                     AND r.is_from_page = true
                 )
               ORDER BY c.created_at ASC
               LIMIT 5;`,
              [acc.id],
            );
            for (const row of unreplied.rows) {
              handleNewCommentAutomation(row.id).catch((err) =>
                console.error("[sync] Automation error:", err),
              );
            }
          }
        } catch (autoErr) {
          console.warn("[sync] Failed to trigger automation:", autoErr);
        }
      } catch (err: any) {
        errors.push(err?.message || `Account ${acc.external_account_id} sync failed`);
      }
    }

    // Deduplicate any overlapping photo/post records for this workspace
    try {
      const { deduplicateSocialPosts } = await import("@/lib/comments.server");
      await deduplicateSocialPosts({
        integrationId: data.integrationId || undefined,
        workspaceId: data.workspaceId,
      });
    } catch (dedupErr) {
      console.warn("[sync] Deduplication warning:", dedupErr);
    }

    return { ok: true, postsSynced: totalPosts, commentsSynced: totalComments, errors };
  });

/** List all comments for a specific post in threaded / hierarchical order */
export const listPostComments = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ postId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_posts", data.postId);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "comments");
    const res = await sql(
      `SELECT 
        c.id, c.workspace_id, c.integration_id, c.post_id, c.platform,
        c.external_comment_id, c.parent_external_id, c.sender_id, c.sender_name,
        c.sender_avatar,
        c.message, c.is_from_page, c.is_hidden, c.is_deleted, c.ai_replied,
        c.ai_reply_text, c.private_reply_sent, c.created_at
      FROM public.social_comments c
      WHERE c.post_id = $1 AND c.is_deleted = false
      ORDER BY c.created_at ASC;`,
      [data.postId],
    );

    const allComments = res.rows;
    const commentMap = new Map<string, any>();
    for (const c of allComments) {
      commentMap.set(c.external_comment_id, { ...c, replies: [] });
    }

    const topLevel: any[] = [];
    for (const c of allComments) {
      const node = commentMap.get(c.external_comment_id)!;
      if (c.parent_external_id && commentMap.has(c.parent_external_id)) {
        commentMap.get(c.parent_external_id)!.replies.push(node);
      } else {
        topLevel.push(node);
      }
    }

    return topLevel;
  });

/** Post a manual public reply from the dashboard */
export const sendManualCommentReply = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          commentId: z.string().uuid(),
          message: z.string().min(1).max(2000),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_comments", data.commentId);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "comments");
    const commentRes = await sql(
      `SELECT c.*, i.credentials, i.external_account_id 
       FROM public.social_comments c
       JOIN public.integrations i ON i.id = c.integration_id
       WHERE c.id = $1;`,
      [data.commentId],
    );

    const comment = commentRes.rows[0];
    if (!comment) throw new Error("Comment not found");

    const accessToken = (comment.credentials as any)?.access_token;
    if (!accessToken) throw new Error("Account access token not available");

    let posted: any;
    if (comment.platform === "facebook") {
      posted = await replyFacebookComment(comment.external_comment_id, data.message, accessToken);
    } else {
      posted = await replyInstagramComment(comment.external_comment_id, data.message, accessToken);
    }

    // Insert reply record into DB
    const newCommentRes = await sql(
      `INSERT INTO public.social_comments (
        workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, message, is_from_page, is_hidden, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, false, NOW(), NOW())
      RETURNING *;`,
      [
        comment.workspace_id,
        comment.integration_id,
        comment.post_id,
        comment.platform,
        posted?.id || `local_${Date.now()}`,
        comment.external_comment_id,
        comment.external_account_id,
        "Page Admin",
        data.message,
      ],
    );

    // Emit real-time SSE event for live reply updates
    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${comment.workspace_id}`, {
        type: "comment",
        postId: comment.post_id,
        commentId: newCommentRes.rows[0]?.id,
        senderName: "Page Admin",
        message: data.message,
        platform: comment.platform,
        isFromPage: true,
      });
    } catch (e) {
      console.warn("[comments] SSE emit error:", e);
    }

    return { ok: true, reply: newCommentRes.rows[0] };
  });

/** Send a manual private reply (DM) from the dashboard */
export const sendManualCommentPrivateReply = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          commentId: z.string().uuid(),
          message: z.string().min(1).max(2000),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_comments", data.commentId);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "comments");
    const commentRes = await sql(
      `SELECT c.*, i.credentials 
       FROM public.social_comments c
       JOIN public.integrations i ON i.id = c.integration_id
       WHERE c.id = $1;`,
      [data.commentId],
    );

    const comment = commentRes.rows[0];
    if (!comment) throw new Error("Comment not found");

    const accessToken = (comment.credentials as any)?.access_token;
    if (!accessToken) throw new Error("Account access token not available");

    if (comment.platform === "facebook") {
      await sendFacebookCommentPrivateReply(comment.external_comment_id, data.message, accessToken);
    } else {
      await sendInstagramCommentPrivateReply(comment.external_comment_id, data.message, accessToken);
    }

    await sql(
      `UPDATE public.social_comments 
       SET private_reply_sent = true, updated_at = NOW() 
       WHERE id = $1;`,
      [comment.id],
    );

    // Emit real-time SSE event for live DM state updates
    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${comment.workspace_id}`, {
        type: "comment",
        postId: comment.post_id,
        commentId: comment.id,
        senderName: "Page Admin",
        message: data.message,
        platform: comment.platform,
        isFromPage: true,
      });
    } catch (e) {
      console.warn("[comments] SSE DM emit error:", e);
    }

    return { ok: true };
  });

/** Hide or unhide a comment */
export const toggleCommentHiddenAction = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          commentId: z.string().uuid(),
          hide: z.boolean(),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_comments", data.commentId);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "comments");
    const commentRes = await sql(
      `SELECT c.*, i.credentials 
       FROM public.social_comments c
       JOIN public.integrations i ON i.id = c.integration_id
       WHERE c.id = $1;`,
      [data.commentId],
    );

    const comment = commentRes.rows[0];
    if (!comment) throw new Error("Comment not found");

    const accessToken = (comment.credentials as any)?.access_token;
    if (!accessToken) throw new Error("Account access token not available");

    await toggleSocialCommentHidden({
      platform: comment.platform,
      commentId: comment.external_comment_id,
      hide: data.hide,
      accessToken,
    });

    await sql(
      `UPDATE public.social_comments 
       SET is_hidden = $1, updated_at = NOW() 
       WHERE id = $2;`,
      [data.hide, comment.id],
    );

    return { ok: true, is_hidden: data.hide };
  });

/** Delete a comment */
export const deleteCommentAction = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ commentId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_comments", data.commentId);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "comments");
    const commentRes = await sql(
      `SELECT c.*, i.credentials 
       FROM public.social_comments c
       JOIN public.integrations i ON i.id = c.integration_id
       WHERE c.id = $1;`,
      [data.commentId],
    );

    const comment = commentRes.rows[0];
    if (!comment) throw new Error("Comment not found");

    const accessToken = (comment.credentials as any)?.access_token;
    if (!accessToken) throw new Error("Account access token not available");

    await deleteSocialComment({
      commentId: comment.external_comment_id,
      accessToken,
    });

    await sql(
      `UPDATE public.social_comments 
       SET is_deleted = true, updated_at = NOW() 
       WHERE id = $1;`,
      [comment.id],
    );

    return { ok: true };
  });

/** Edit an existing page reply comment */
export const editCommentReplyAction = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          commentId: z.string().uuid(),
          message: z.string().min(1).max(2000),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_comments", data.commentId);
    await access.requireChannel(context.userId, owner.integrationId, owner.workspaceId, "comments");
    const commentRes = await sql(
      `SELECT c.*, i.credentials 
       FROM public.social_comments c
       JOIN public.integrations i ON i.id = c.integration_id
       WHERE c.id = $1;`,
      [data.commentId],
    );

    const comment = commentRes.rows[0];
    if (!comment) throw new Error("Comment not found");

    if (!comment.is_from_page) {
      throw new Error("Only page replies can be edited");
    }

    const accessToken = (comment.credentials as any)?.access_token;
    if (!accessToken) throw new Error("Account access token not available");

    await editSocialComment({
      platform: comment.platform,
      commentId: comment.external_comment_id,
      message: data.message,
      accessToken,
    });

    await sql(
      `UPDATE public.social_comments 
       SET message = $1, updated_at = NOW() 
       WHERE id = $2;`,
      [data.message, comment.id],
    );

    // Emit real-time SSE event for live comment edits
    try {
      const { inboxEvents } = await import("@/lib/inbox-events.server");
      inboxEvents.emit(`inbox:${comment.workspace_id}`, {
        type: "comment",
        postId: comment.post_id,
        commentId: comment.id,
        message: data.message,
        platform: comment.platform,
        isFromPage: true,
      });
    } catch (e) {
      console.warn("[comments] SSE edit emit error:", e);
    }

    return { ok: true, message: data.message };
  });

/** Get Comment Automation settings for a specific integration / page */
export const getCommentAutomationSettingsAction = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ integrationId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("integrations", data.integrationId);
    await access.requireChannel(context.userId, data.integrationId, owner.workspaceId, "comments", "ai_agent");
    const res = await sql(
      `SELECT * FROM public.comment_automation_settings WHERE integration_id = $1;`,
      [data.integrationId],
    );
    return res.rows[0] || null;
  });

/** Save Comment Automation settings for a specific integration / page */
export const saveCommentAutomationSettingsAction = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          integrationId: z.string().uuid(),
          isEnabled: z.boolean(),
          mode: z.enum(["public_thread", "private_dm"]).default("private_dm"),
          model: z.string().optional().nullable(),
          agentId: z.string().uuid().optional().nullable(),
          customInstructions: z.string().max(COMMENT_AI_MAX_CHARS).default(""),
          publicDmNotice: z.string().max(1000).default("Thank you for your comment! We have sent you a private message in your inbox, please check it out 😊"),
          sendPublicDmNotice: z.boolean().default(true),
          delaySeconds: z.number().min(0).max(60).default(5),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireChannel(context.userId, data.integrationId, data.workspaceId, "comments", "ai_agent");
    const res = await sql(
      `INSERT INTO public.comment_automation_settings (
        workspace_id, integration_id, is_enabled, mode, model, agent_id, custom_instructions, public_dm_notice, send_public_dm_notice, delay_seconds, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
      ON CONFLICT (integration_id) DO UPDATE SET
        is_enabled = EXCLUDED.is_enabled,
        mode = EXCLUDED.mode,
        model = EXCLUDED.model,
        agent_id = EXCLUDED.agent_id,
        custom_instructions = EXCLUDED.custom_instructions,
        public_dm_notice = EXCLUDED.public_dm_notice,
        send_public_dm_notice = EXCLUDED.send_public_dm_notice,
        delay_seconds = EXCLUDED.delay_seconds,
        updated_at = NOW()
      RETURNING *;`,
      [
        data.workspaceId,
        data.integrationId,
        data.isEnabled,
        data.mode,
        data.model || null,
        data.agentId || null,
        data.customInstructions,
        data.publicDmNotice,
        data.sendPublicDmNotice,
        data.delaySeconds,
      ],
    );

    return { ok: true, settings: res.rows[0] };
  });

/** Quickly toggle comment automation status for an integration without touching other fields */
export const toggleCommentAutomationAction = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          integrationId: z.string().uuid(),
          isEnabled: z.boolean(),
          agentId: z.string().uuid().optional().nullable(),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireChannel(context.userId, data.integrationId, data.workspaceId, "comments", "ai_agent");
    const res = await sql(
      `INSERT INTO public.comment_automation_settings (
        workspace_id, integration_id, is_enabled, mode, agent_id, updated_at
      ) VALUES ($1, $2, $3, 'private_dm', $4, NOW())
      ON CONFLICT (integration_id) DO UPDATE SET
        is_enabled = EXCLUDED.is_enabled,
        agent_id = COALESCE(EXCLUDED.agent_id, comment_automation_settings.agent_id),
        updated_at = NOW()
      RETURNING *;`,
      [data.workspaceId, data.integrationId, data.isEnabled, data.agentId || null],
    );
    return { ok: true, settings: res.rows[0] };
  });

/** Manually link or unlink a post with a catalog item */
export const linkPostProduct = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          postId: z.string().uuid(),
          productId: z.string().uuid().nullable(),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("social_posts", data.postId);
    await access.requireChannel(context.userId, owner.integrationId, data.workspaceId, "comments");
    const { manuallyLinkPostToProduct } = await import("@/lib/post-product-matcher.server");
    return manuallyLinkPostToProduct(data.workspaceId, data.postId, data.productId);
  });

/** Trigger AI auto-matching for unlinked posts in a workspace/integration */
export const autoMatchPosts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          integrationId: z.string().uuid().optional(),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    if (data.integrationId) {
      await access.requireChannel(context.userId, data.integrationId, data.workspaceId, "comments");
    } else {
      await access.requireAccess(context.userId, data.workspaceId, "comments");
    }
    const { autoMatchAllUnlinkedPosts } = await import("@/lib/post-product-matcher.server");
    return autoMatchAllUnlinkedPosts(data.workspaceId, data.integrationId);
  });

/** Fetch next batch of 20 older posts from Meta Graph API using pagination cursor */
export const fetchOlderSocialPosts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator(
    (i) =>
      z
        .object({
          workspaceId: z.string().uuid(),
          integrationId: z.string().uuid().optional().nullable(),
        })
        .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    if (data.integrationId) {
      await access.requireChannel(context.userId, data.integrationId, data.workspaceId, "comments");
    } else {
      await access.requireAccess(context.userId, data.workspaceId, "comments");
    }
    let accountsRes;
    if (data.integrationId) {
      accountsRes = await sql(
        `SELECT id, provider, external_account_id, credentials 
         FROM public.integrations 
         WHERE id = $1 AND workspace_id = $2 AND status = 'connected';`,
        [data.integrationId, data.workspaceId],
      );
    } else {
      accountsRes = await sql(
        `SELECT id, provider, external_account_id, credentials 
         FROM public.integrations 
         WHERE workspace_id = $1 AND provider IN ('messenger', 'instagram') AND status = 'connected';`,
        [data.workspaceId],
      );
    }

    let totalPosts = 0;
    let totalComments = 0;
    let anyHasMore = false;
    const errors: string[] = [];

    const { fetchOlderFacebookPostsAndComments, fetchOlderInstagramMediaAndComments } =
      await import("@/lib/comments.server");

    for (const acc of accountsRes.rows) {
      const accessToken = (acc.credentials as any)?.access_token;
      if (!accessToken) continue;

      try {
        if (acc.provider === "messenger") {
          const res = await fetchOlderFacebookPostsAndComments({
            workspaceId: data.workspaceId,
            integrationId: acc.id,
            pageId: acc.external_account_id,
            pageAccessToken: accessToken,
          });
          totalPosts += res.postsSynced;
          totalComments += res.commentsSynced;
          if (res.hasMore) anyHasMore = true;
        } else if (acc.provider === "instagram") {
          const res = await fetchOlderInstagramMediaAndComments({
            workspaceId: data.workspaceId,
            integrationId: acc.id,
            igBusinessId: acc.external_account_id,
            pageAccessToken: accessToken,
          });
          totalPosts += res.postsSynced;
          totalComments += res.commentsSynced;
          if (res.hasMore) anyHasMore = true;
        }
      } catch (err: any) {
        console.error("[fetchOlderSocialPosts] Error:", err);
        errors.push(err.message || "Failed to fetch older posts");
      }
    }

    return {
      postsSynced: totalPosts,
      commentsSynced: totalComments,
      hasMore: anyHasMore,
      errors,
    };
  });


