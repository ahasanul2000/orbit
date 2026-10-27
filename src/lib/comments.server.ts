// Server-only Meta Graph API service for Social Comments & Posts (Facebook & Instagram).
import { sql } from "@/lib/db.server";
import { orbitAdmin } from "@/integrations/orbit/client.server";

const GRAPH = "https://graph.facebook.com/v21.0";

export async function graphDelete(path: string, accessToken: string) {
  const res = await fetch(`${GRAPH}${path}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const body: any = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

export async function graphPostJson(path: string, accessToken: string, payload: unknown) {
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(payload),
  });
  const body: any = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

export async function graphGetJson(path: string, accessToken: string) {
  let url = path.startsWith("http") ? path : `${GRAPH}${path}`;
  if (!url.includes("access_token=")) {
    url += `${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`;
  }
  const res = await fetch(url);
  const body: any = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

/** Sync recent posts and comments for a Facebook Page */
export async function syncFacebookPostsAndComments(opts: {
  workspaceId: string;
  integrationId: string;
  pageId: string;
  pageAccessToken: string;
}): Promise<{ postsSynced: number; commentsSynced: number }> {
  let posts: any[] = [];
  let nextUrl: string | null = `/${opts.pageId}/posts?fields=id,message,story,attachments{title,description,type,media},created_time,full_picture,permalink_url,comments.summary(true)&limit=100`;
  let pagesCount = 0;

  while (nextUrl && pagesCount < 2) {
    const postsRes = await graphGetJson(nextUrl, opts.pageAccessToken);
    if (!postsRes.ok) {
      if (pagesCount === 0) {
        throw new Error(postsRes.body?.error?.message ?? "Failed to fetch Facebook posts");
      }
      break;
    }
    const data = postsRes.body?.data;
    if (Array.isArray(data) && data.length > 0) {
      posts.push(...data);
      nextUrl = postsRes.body?.paging?.next || null;
      pagesCount++;
    } else {
      break;
    }
  }

  let commentsCount = 0;

  for (const p of posts) {
    const totalComments = p.comments?.summary?.total_count ?? 0;
    const caption = (
      p.message ||
      p.story ||
      p.attachments?.data?.[0]?.description ||
      p.attachments?.data?.[0]?.title ||
      ""
    ).trim();

    const mediaUrl =
      p.full_picture ||
      p.attachments?.data?.[0]?.media?.image?.src ||
      null;

    const attachmentType = p.attachments?.data?.[0]?.type || "image";
    const mediaType = attachmentType.includes("video") ? "video" : "image";

    const permalink =
      p.permalink_url ||
      (p.id ? `https://www.facebook.com/${p.id}` : null);

    const postRes = await sql(
      `INSERT INTO public.social_posts (
        workspace_id, integration_id, platform, external_post_id, caption, media_url, media_type, permalink, comments_count, posted_at, updated_at
      ) VALUES ($1, $2, 'facebook', $3, $4, $5, $6, $7, $8, $9, NOW())
      ON CONFLICT (integration_id, external_post_id) DO UPDATE SET
        caption = CASE WHEN EXCLUDED.caption != '' THEN EXCLUDED.caption ELSE social_posts.caption END,
        media_url = COALESCE(EXCLUDED.media_url, social_posts.media_url),
        permalink = COALESCE(EXCLUDED.permalink, social_posts.permalink),
        comments_count = EXCLUDED.comments_count,
        updated_at = NOW()
      RETURNING id;`,
      [
        opts.workspaceId,
        opts.integrationId,
        p.id,
        caption,
        mediaUrl,
        mediaType,
        permalink,
        totalComments,
        p.created_time ? new Date(p.created_time).toISOString() : new Date().toISOString(),
      ],
    );

    const internalPostId = postRes.rows[0]?.id;
    if (!internalPostId) continue;

    // Fetch comments for this post with user profile details
    const commentsRes = await graphGetJson(
      `/${p.id}/comments?fields=id,from{id,name,picture},message,created_time,parent,is_hidden,comment_count,comments{id,from{id,name,picture},message,created_time,is_hidden}&limit=50`,
      opts.pageAccessToken,
    );

    if (!commentsRes.ok) {
      const errCode = commentsRes.body?.error?.code;
      if (errCode === 200) {
        throw new Error(
          "Facebook permissions required: Please go to Settings → Integrations and click 'Re-authorize' on Facebook to allow reading and automating comments.",
        );
      }
      console.warn("[comments.server] Could not fetch comments for post", p.id, commentsRes.body?.error?.message);
    }

    if (commentsRes.ok && Array.isArray(commentsRes.body?.data)) {
      for (const c of commentsRes.body.data) {
        commentsCount++;
        const senderId = c.from?.id || "unknown";
        const senderName = c.from?.name || "User";
        const senderAvatar = c.from?.picture?.data?.url || (senderId && senderId !== "unknown" ? `https://graph.facebook.com/${senderId}/picture?type=small` : null);
        const isFromPage = senderId === opts.pageId;

        await sql(
          `INSERT INTO public.social_comments (
            workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, sender_avatar, message, is_from_page, is_hidden, created_at, updated_at
          ) VALUES ($1, $2, $3, 'facebook', $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
          ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
            sender_name = CASE WHEN EXCLUDED.sender_name != 'User' THEN EXCLUDED.sender_name ELSE social_comments.sender_name END,
            sender_avatar = COALESCE(EXCLUDED.sender_avatar, social_comments.sender_avatar),
            message = EXCLUDED.message,
            is_hidden = EXCLUDED.is_hidden,
            updated_at = NOW();`,
          [
            opts.workspaceId,
            opts.integrationId,
            internalPostId,
            c.id,
            c.parent?.id || null,
            senderId,
            senderName,
            senderAvatar,
            c.message || "",
            isFromPage,
            !!c.is_hidden,
            c.created_time ? new Date(c.created_time).toISOString() : new Date().toISOString(),
          ],
        );

        // Sub-comments / nested replies
        if (c.comments?.data && Array.isArray(c.comments.data)) {
          for (const sub of c.comments.data) {
            commentsCount++;
            const subSenderId = sub.from?.id || "unknown";
            const subSenderName = sub.from?.name || "User";
            const subSenderAvatar = sub.from?.picture?.data?.url || (subSenderId && subSenderId !== "unknown" ? `https://graph.facebook.com/${subSenderId}/picture?type=small` : null);
            const subIsFromPage = subSenderId === opts.pageId;

            await sql(
              `INSERT INTO public.social_comments (
                workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, sender_avatar, message, is_from_page, is_hidden, created_at, updated_at
              ) VALUES ($1, $2, $3, 'facebook', $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
              ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
                sender_name = CASE WHEN EXCLUDED.sender_name != 'User' THEN EXCLUDED.sender_name ELSE social_comments.sender_name END,
                sender_avatar = COALESCE(EXCLUDED.sender_avatar, social_comments.sender_avatar),
                message = EXCLUDED.message,
                is_hidden = EXCLUDED.is_hidden,
                updated_at = NOW();`,
              [
                opts.workspaceId,
                opts.integrationId,
                internalPostId,
                sub.id,
                c.id, // parent comment ID
                subSenderId,
                subSenderName,
                subSenderAvatar,
                sub.message || "",
                subIsFromPage,
                !!sub.is_hidden,
                sub.created_time ? new Date(sub.created_time).toISOString() : new Date().toISOString(),
              ],
            );
          }
        }
      }
    }
  }

  return { postsSynced: posts.length, commentsSynced: commentsCount };
}

/** Sync recent posts and comments for an Instagram Business Account */
export async function syncInstagramMediaAndComments(opts: {
  workspaceId: string;
  integrationId: string;
  igBusinessId: string;
  pageAccessToken: string;
}): Promise<{ postsSynced: number; commentsSynced: number }> {
  let mediaList: any[] = [];
  let nextUrl: string | null = `/${opts.igBusinessId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,comments_count&limit=100`;
  let pagesCount = 0;

  while (nextUrl && pagesCount < 2) {
    const mediaRes = await graphGetJson(nextUrl, opts.pageAccessToken);
    if (!mediaRes.ok) {
      if (pagesCount === 0) {
        throw new Error(mediaRes.body?.error?.message ?? "Failed to fetch Instagram media");
      }
      break;
    }
    const data = mediaRes.body?.data;
    if (Array.isArray(data) && data.length > 0) {
      mediaList.push(...data);
      nextUrl = mediaRes.body?.paging?.next || null;
      pagesCount++;
    } else {
      break;
    }
  }

  let commentsCount = 0;

  for (const m of mediaList) {
    const caption = (m.caption || "").trim();
    const mediaUrl = m.media_url || m.thumbnail_url || null;
    const mediaType = m.media_type ? m.media_type.toLowerCase() : "image";
    const permalink = m.permalink || null;

    const postRes = await sql(
      `INSERT INTO public.social_posts (
        workspace_id, integration_id, platform, external_post_id, caption, media_url, media_type, permalink, comments_count, posted_at, updated_at
      ) VALUES ($1, $2, 'instagram', $3, $4, $5, $6, $7, $8, $9, NOW())
      ON CONFLICT (integration_id, external_post_id) DO UPDATE SET
        caption = CASE WHEN EXCLUDED.caption != '' THEN EXCLUDED.caption ELSE social_posts.caption END,
        media_url = COALESCE(EXCLUDED.media_url, social_posts.media_url),
        permalink = EXCLUDED.permalink,
        comments_count = EXCLUDED.comments_count,
        updated_at = NOW()
      RETURNING id;`,
      [
        opts.workspaceId,
        opts.integrationId,
        m.id,
        caption,
        mediaUrl,
        mediaType,
        permalink,
        m.comments_count || 0,
        m.timestamp ? new Date(m.timestamp).toISOString() : new Date().toISOString(),
      ],
    );

    const internalPostId = postRes.rows[0]?.id;
    if (!internalPostId) continue;

    // Fetch comments
    const commentsRes = await graphGetJson(
      `/${m.id}/comments?fields=id,from,text,timestamp,hidden,like_count,replies{id,from,text,timestamp,hidden}&limit=50`,
      opts.pageAccessToken,
    );

    if (commentsRes.ok && Array.isArray(commentsRes.body?.data)) {
      for (const c of commentsRes.body.data) {
        commentsCount++;
        const senderId = c.from?.id || "unknown";
        const senderName = c.from?.username || "User";
        const isFromPage = senderId === opts.igBusinessId;

        await sql(
          `INSERT INTO public.social_comments (
            workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, message, is_from_page, is_hidden, created_at, updated_at
          ) VALUES ($1, $2, $3, 'instagram', $4, $5, $6, $7, $8, $9, $10, $11, NOW())
          ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
            message = EXCLUDED.message,
            is_hidden = EXCLUDED.is_hidden,
            updated_at = NOW();`,
          [
            opts.workspaceId,
            opts.integrationId,
            internalPostId,
            c.id,
            null,
            senderId,
            senderName,
            c.text || "",
            isFromPage,
            !!c.hidden,
            c.timestamp ? new Date(c.timestamp).toISOString() : new Date().toISOString(),
          ],
        );

        if (c.replies?.data && Array.isArray(c.replies.data)) {
          for (const rep of c.replies.data) {
            commentsCount++;
            const repSenderId = rep.from?.id || "unknown";
            const repSenderName = rep.from?.username || "User";
            const repIsFromPage = repSenderId === opts.igBusinessId;

            await sql(
              `INSERT INTO public.social_comments (
                workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, message, is_from_page, is_hidden, created_at, updated_at
              ) VALUES ($1, $2, $3, 'instagram', $4, $5, $6, $7, $8, $9, $10, $11, NOW())
              ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
                message = EXCLUDED.message,
                is_hidden = EXCLUDED.is_hidden,
                updated_at = NOW();`,
              [
                opts.workspaceId,
                opts.integrationId,
                internalPostId,
                rep.id,
                c.id,
                repSenderId,
                repSenderName,
                rep.text || "",
                repIsFromPage,
                !!rep.hidden,
                rep.timestamp ? new Date(rep.timestamp).toISOString() : new Date().toISOString(),
              ],
            );
          }
        }
      }
    }
  }

  return { postsSynced: mediaList.length, commentsSynced: commentsCount };
}

/** Post a public reply to a Facebook comment */
export async function replyFacebookComment(commentId: string, message: string, accessToken: string) {
  const res = await graphPostJson(`/${commentId}/comments`, accessToken, { message });
  if (!res.ok) {
    throw new Error(res.body?.error?.message ?? "Failed to reply to Facebook comment");
  }
  return res.body;
}

/** Post a public reply to an Instagram comment */
export async function replyInstagramComment(commentId: string, message: string, accessToken: string) {
  const res = await graphPostJson(`/${commentId}/replies`, accessToken, { message });
  if (!res.ok) {
    throw new Error(res.body?.error?.message ?? "Failed to reply to Instagram comment");
  }
  return res.body;
}

/** Send a private reply (DM) to a Facebook comment */
export async function sendFacebookCommentPrivateReply(commentId: string, message: string, accessToken: string) {
  // In modern Meta Graph API (v21.0+), sending a private message to a comment is done via POST /me/messages
  const res = await graphPostJson(`/me/messages`, accessToken, {
    recipient: { comment_id: commentId },
    message: { text: message },
  });
  if (!res.ok) {
    throw new Error(res.body?.error?.message ?? "Failed to send private reply on Facebook");
  }
  return res.body;
}

/** Send a private reply (DM) to an Instagram comment */
export async function sendInstagramCommentPrivateReply(igCommentId: string, message: string, accessToken: string) {
  // Meta Instagram Graph API endpoint: POST /v21.0/{ig_comment_id}/messages or POST /me/messages
  const res = await graphPostJson(`/me/messages`, accessToken, {
    recipient: { comment_id: igCommentId },
    message: { text: message },
  });
  if (!res.ok) {
    throw new Error(res.body?.error?.message ?? "Failed to send private reply on Instagram");
  }
  return res.body;
}

/** Hide or unhide a comment (Facebook / Instagram) */
export async function toggleSocialCommentHidden(opts: {
  platform: "facebook" | "instagram";
  commentId: string;
  hide: boolean;
  accessToken: string;
}) {
  if (opts.platform === "facebook") {
    const res = await graphPostJson(`/${opts.commentId}`, opts.accessToken, { is_hidden: opts.hide });
    if (!res.ok) throw new Error(res.body?.error?.message ?? "Failed to update comment visibility");
    return res.body;
  } else {
    const res = await graphPostJson(`/${opts.commentId}`, opts.accessToken, { hide: opts.hide });
    if (!res.ok) throw new Error(res.body?.error?.message ?? "Failed to update Instagram comment visibility");
    return res.body;
  }
}

/** Delete a comment (Facebook / Instagram) */
export async function deleteSocialComment(opts: {
  commentId: string;
  accessToken: string;
}) {
  const res = await graphDelete(`/${opts.commentId}`, opts.accessToken);
  if (!res.ok) throw new Error(res.body?.error?.message ?? "Failed to delete comment");
  return res.body;
}

/** Edit an existing comment message (Facebook supported) */
export async function editSocialComment(opts: {
  platform: "facebook" | "instagram";
  commentId: string;
  message: string;
  accessToken: string;
}) {
  if (opts.platform === "facebook") {
    const res = await graphPostJson(`/${opts.commentId}`, opts.accessToken, {
      message: opts.message,
    });
    if (!res.ok) {
      throw new Error(res.body?.error?.message ?? "Failed to edit Facebook comment");
    }
    return res.body;
  } else {
    throw new Error("Instagram Graph API does not support editing comments. You can delete and reply again.");
  }
}
