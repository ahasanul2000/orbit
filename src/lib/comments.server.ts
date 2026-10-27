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

/** Sync recent posts and comments for a Facebook Page (default 20 posts batch per Meta guidelines) */
export async function syncFacebookPostsAndComments(opts: {
  workspaceId: string;
  integrationId: string;
  pageId: string;
  pageAccessToken: string;
  cursor?: string | null;
  untilTimestamp?: number | null;
  limit?: number;
}): Promise<{ postsSynced: number; commentsSynced: number; nextCursor: string | null; hasMore: boolean }> {
  const batchLimit = opts.limit ?? 20;
  let url = `/${opts.pageId}/posts?fields=id,message,story,status_type,attachments{title,description,type,media{image,source},target,url,unshimmed_url,subattachments},created_time,full_picture,permalink_url,comments.summary(true)&limit=${batchLimit}`;
  if (opts.cursor) {
    url += `&after=${encodeURIComponent(opts.cursor)}`;
  } else if (opts.untilTimestamp) {
    url += `&until=${opts.untilTimestamp}`;
  }

  const postsRes = await graphGetJson(url, opts.pageAccessToken);
  if (!postsRes.ok) {
    throw new Error(postsRes.body?.error?.message ?? "Failed to fetch Facebook posts");
  }

  const posts = Array.isArray(postsRes.body?.data) ? postsRes.body.data : [];
  const nextCursor = postsRes.body?.paging?.cursors?.after || null;
  const hasMore = Boolean(postsRes.body?.paging?.next && nextCursor);

  // Update pagination cursor and has_more in integrations metadata
  if (opts.integrationId) {
    try {
      await sql(
        `UPDATE public.integrations
         SET metadata = jsonb_set(
           jsonb_set(COALESCE(metadata, '{}'::jsonb), '{posts_cursor}', to_jsonb($1::text)),
           '{posts_has_more}', to_jsonb($2::boolean)
         ), updated_at = NOW()
         WHERE id = $3;`,
        [nextCursor || "", hasMore, opts.integrationId],
      );
    } catch (err) {
      console.warn("[comments.server] Failed to update posts_cursor in integration metadata:", err);
    }
  }

  let commentsCount = 0;

  for (const p of posts) {
    const totalComments = p.comments?.summary?.total_count ?? 0;
    const firstAttachment = p.attachments?.data?.[0];
    const attachmentType = firstAttachment?.type || p.status_type || "status";

    const message = (p.message || "").trim();
    const story = (p.story || "").trim();
    const attachmentTitle = (firstAttachment?.title || "").trim();
    const attachmentDesc = (firstAttachment?.description || "").trim();

    const caption = message || story || attachmentTitle || attachmentDesc || "";

    const videoUrl = firstAttachment?.media?.source || null;
    const imageUrl = p.full_picture || firstAttachment?.media?.image?.src || null;
    const mediaUrl = videoUrl || imageUrl || null;

    const isVideo = Boolean(videoUrl || attachmentType.includes("video") || p.status_type === "added_video");
    const mediaType = isVideo ? "video" : imageUrl ? "image" : "status";

    const permalink =
      p.permalink_url ||
      (p.id ? `https://www.facebook.com/${p.id}` : null);
    const shareUrl = firstAttachment?.url || firstAttachment?.unshimmed_url || null;

    const subattachments = (firstAttachment?.subattachments?.data || []).map((sub: any) => ({
      type: sub.type,
      image_url: sub.media?.image?.src,
      target_url: sub.target?.url,
    }));

    const postMetadata = {
      status_type: p.status_type || null,
      attachment_type: attachmentType,
      attachment_title: attachmentTitle || null,
      attachment_description: attachmentDesc || null,
      video_url: videoUrl,
      image_url: imageUrl,
      share_url: shareUrl,
      story: story || null,
      subattachments: subattachments.length > 0 ? subattachments : undefined,
    };

    const postRes = await sql(
      `INSERT INTO public.social_posts (
        workspace_id, integration_id, platform, external_post_id, caption, media_url, media_type, permalink, metadata, comments_count, posted_at, updated_at
      ) VALUES ($1, $2, 'facebook', $3, $4, $5, $6, $7, $8, $9, $10, NOW())
      ON CONFLICT (integration_id, external_post_id) DO UPDATE SET
        caption = CASE WHEN EXCLUDED.caption != '' THEN EXCLUDED.caption ELSE social_posts.caption END,
        media_url = COALESCE(EXCLUDED.media_url, social_posts.media_url),
        media_type = EXCLUDED.media_type,
        permalink = COALESCE(EXCLUDED.permalink, social_posts.permalink),
        metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || EXCLUDED.metadata,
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
        JSON.stringify(postMetadata),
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

  // Auto-match newly synced posts with catalog inventory in the background
  import("@/lib/post-product-matcher.server")
    .then((m) => m.autoMatchAllUnlinkedPosts(opts.workspaceId, opts.integrationId))
    .catch((err) => console.warn("[comments.server] Post auto-matching error:", err));

  return { postsSynced: posts.length, commentsSynced: commentsCount, nextCursor, hasMore };
}

/** Fetch next batch of 20 older Facebook posts using cursor / timestamp pagination */
export async function fetchOlderFacebookPostsAndComments(opts: {
  workspaceId: string;
  integrationId: string;
  pageId: string;
  pageAccessToken: string;
}) {
  const integRes = await sql(
    `SELECT metadata->>'posts_cursor' AS cursor FROM public.integrations WHERE id = $1;`,
    [opts.integrationId],
  );
  let cursor = integRes.rows[0]?.cursor?.trim() || null;
  let untilTimestamp: number | null = null;

  if (!cursor) {
    const oldestRes = await sql(
      `SELECT posted_at FROM public.social_posts WHERE integration_id = $1 ORDER BY posted_at ASC LIMIT 1;`,
      [opts.integrationId],
    );
    if (oldestRes.rows[0]?.posted_at) {
      untilTimestamp = Math.floor(new Date(oldestRes.rows[0].posted_at).getTime() / 1000) - 1;
    }
  }

  return syncFacebookPostsAndComments({
    ...opts,
    cursor,
    untilTimestamp,
    limit: 20,
  });
}

/** Sync recent posts and comments for an Instagram Business Account (default 20 media batch per Meta guidelines) */
export async function syncInstagramMediaAndComments(opts: {
  workspaceId: string;
  integrationId: string;
  igBusinessId: string;
  pageAccessToken: string;
  cursor?: string | null;
  untilTimestamp?: number | null;
  limit?: number;
}): Promise<{ postsSynced: number; commentsSynced: number; nextCursor: string | null; hasMore: boolean }> {
  const batchLimit = opts.limit ?? 20;
  let url = `/${opts.igBusinessId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,comments_count,children{id,media_type,media_url,thumbnail_url}&limit=${batchLimit}`;
  if (opts.cursor) {
    url += `&after=${encodeURIComponent(opts.cursor)}`;
  } else if (opts.untilTimestamp) {
    url += `&until=${opts.untilTimestamp}`;
  }

  const mediaRes = await graphGetJson(url, opts.pageAccessToken);
  if (!mediaRes.ok) {
    throw new Error(mediaRes.body?.error?.message ?? "Failed to fetch Instagram media");
  }

  const mediaList = Array.isArray(mediaRes.body?.data) ? mediaRes.body.data : [];
  const nextCursor = mediaRes.body?.paging?.cursors?.after || null;
  const hasMore = Boolean(mediaRes.body?.paging?.next && nextCursor);

  // Update pagination cursor and has_more in integrations metadata
  if (opts.integrationId) {
    try {
      await sql(
        `UPDATE public.integrations
         SET metadata = jsonb_set(
           jsonb_set(COALESCE(metadata, '{}'::jsonb), '{posts_cursor}', to_jsonb($1::text)),
           '{posts_has_more}', to_jsonb($2::boolean)
         ), updated_at = NOW()
         WHERE id = $3;`,
        [nextCursor || "", hasMore, opts.integrationId],
      );
    } catch (err) {
      console.warn("[comments.server] Failed to update posts_cursor in integration metadata:", err);
    }
  }

  let commentsCount = 0;

  for (const m of mediaList) {
    const caption = (m.caption || "").trim();
    const mediaType = m.media_type ? m.media_type.toLowerCase() : "image";
    const isVideo = mediaType === "video";
    const videoUrl = isVideo ? m.media_url : null;
    const imageUrl = m.thumbnail_url || (!isVideo ? m.media_url : null);
    const mediaUrl = videoUrl || imageUrl || null;
    const permalink = m.permalink || null;

    const children = (m.children?.data || []).map((c: any) => ({
      id: c.id,
      media_type: c.media_type,
      media_url: c.media_url,
      thumbnail_url: c.thumbnail_url,
    }));

    const postMetadata = {
      media_type: m.media_type,
      video_url: videoUrl,
      image_url: imageUrl,
      children: children.length > 0 ? children : undefined,
    };

    const postRes = await sql(
      `INSERT INTO public.social_posts (
        workspace_id, integration_id, platform, external_post_id, caption, media_url, media_type, permalink, metadata, comments_count, posted_at, updated_at
      ) VALUES ($1, $2, 'instagram', $3, $4, $5, $6, $7, $8, $9, $10, NOW())
      ON CONFLICT (integration_id, external_post_id) DO UPDATE SET
        caption = CASE WHEN EXCLUDED.caption != '' THEN EXCLUDED.caption ELSE social_posts.caption END,
        media_url = COALESCE(EXCLUDED.media_url, social_posts.media_url),
        media_type = EXCLUDED.media_type,
        permalink = EXCLUDED.permalink,
        metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || EXCLUDED.metadata,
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
        JSON.stringify(postMetadata),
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

  // Auto-match newly synced Instagram posts with catalog inventory in the background
  import("@/lib/post-product-matcher.server")
    .then((m) => m.autoMatchAllUnlinkedPosts(opts.workspaceId, opts.integrationId))
    .catch((err) => console.warn("[comments.server] IG Post auto-matching error:", err));

  return { postsSynced: mediaList.length, commentsSynced: commentsCount, nextCursor, hasMore };
}

/** Fetch next batch of 20 older Instagram media using cursor / timestamp pagination */
export async function fetchOlderInstagramMediaAndComments(opts: {
  workspaceId: string;
  integrationId: string;
  igBusinessId: string;
  pageAccessToken: string;
}) {
  const integRes = await sql(
    `SELECT metadata->>'posts_cursor' AS cursor FROM public.integrations WHERE id = $1;`,
    [opts.integrationId],
  );
  let cursor = integRes.rows[0]?.cursor?.trim() || null;
  let untilTimestamp: number | null = null;

  if (!cursor) {
    const oldestRes = await sql(
      `SELECT posted_at FROM public.social_posts WHERE integration_id = $1 ORDER BY posted_at ASC LIMIT 1;`,
      [opts.integrationId],
    );
    if (oldestRes.rows[0]?.posted_at) {
      untilTimestamp = Math.floor(new Date(oldestRes.rows[0].posted_at).getTime() / 1000) - 1;
    }
  }

  return syncInstagramMediaAndComments({
    ...opts,
    cursor,
    untilTimestamp,
    limit: 20,
  });
}

/** Post a public reply to a Facebook comment */
export async function replyFacebookComment(commentId: string, message: string, accessToken: string) {
  let res = await graphPostJson(`/${commentId}/comments`, accessToken, { message });
  // If failed and commentId is compound (e.g. postId_commentId), try raw commentId as fallback
  if (!res.ok && commentId.includes("_")) {
    const rawId = commentId.split("_")[1];
    if (rawId) {
      const fallbackRes = await graphPostJson(`/${rawId}/comments`, accessToken, { message });
      if (fallbackRes.ok) {
        return fallbackRes.body;
      }
    }
  }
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

/** Fetch and enrich a single Facebook post with rich media, video, and attachments */
export async function fetchAndUpsertSingleFacebookPost(opts: {
  workspaceId: string;
  integrationId: string;
  postId: string;
  pageAccessToken: string;
}): Promise<string | null> {
  const url = `/${opts.postId}?fields=id,message,story,status_type,attachments{title,description,type,media{image,source},target,url,unshimmed_url,subattachments},created_time,full_picture,permalink_url`;
  const res = await graphGetJson(url, opts.pageAccessToken);
  if (!res.ok || !res.body?.id) return null;

  const p = res.body;
  const firstAttachment = p.attachments?.data?.[0];
  const attachmentType = firstAttachment?.type || p.status_type || "status";

  const message = (p.message || "").trim();
  const story = (p.story || "").trim();
  const attachmentTitle = (firstAttachment?.title || "").trim();
  const attachmentDesc = (firstAttachment?.description || "").trim();

  const caption = message || story || attachmentTitle || attachmentDesc || "";

  const videoUrl = firstAttachment?.media?.source || null;
  const imageUrl = p.full_picture || firstAttachment?.media?.image?.src || null;
  const mediaUrl = videoUrl || imageUrl || null;

  const isVideo = Boolean(videoUrl || attachmentType.includes("video") || p.status_type === "added_video");
  const mediaType = isVideo ? "video" : imageUrl ? "image" : "status";

  const permalink = p.permalink_url || (p.id ? `https://www.facebook.com/${p.id}` : null);
  const shareUrl = firstAttachment?.url || firstAttachment?.unshimmed_url || null;
  const targetId = firstAttachment?.target?.id || null;

  const subattachments = (firstAttachment?.subattachments?.data || []).map((sub: any) => ({
    type: sub.type,
    image_url: sub.media?.image?.src,
    target_url: sub.target?.url,
  }));

  const postMetadata = {
    status_type: p.status_type || null,
    attachment_type: attachmentType,
    attachment_title: attachmentTitle || null,
    attachment_description: attachmentDesc || null,
    video_url: videoUrl,
    image_url: imageUrl,
    share_url: shareUrl,
    target_id: targetId,
    story: story || null,
    subattachments: subattachments.length > 0 ? subattachments : undefined,
  };

  const truePostedAt = p.created_time ? new Date(p.created_time).toISOString() : new Date().toISOString();

  // Deduplication check: on Facebook, cover photos, profile pictures, and album photos
  // have both a feed post ID and a photo post ID. If an existing post in this page
  // already has the same target ID or the same image URL, unify them so comments attach
  // directly to the original post without creating an orphaned duplicate post.
  let existingPostId: string | null = null;
  if (imageUrl) {
    const matchRes = await sql(
      `SELECT id FROM public.social_posts
       WHERE integration_id = $1
         AND (media_url = $2 OR metadata->>'image_url' = $2)
         AND external_post_id != $3
       LIMIT 1;`,
      [opts.integrationId, imageUrl, p.id],
    );
    if (matchRes.rows[0]?.id) {
      existingPostId = matchRes.rows[0].id;
    }
  }

  if (!existingPostId && targetId) {
    const matchRes = await sql(
      `SELECT id FROM public.social_posts
       WHERE integration_id = $1
         AND (metadata->>'target_id' = $2 OR permalink LIKE $3)
         AND external_post_id != $4
       LIMIT 1;`,
      [opts.integrationId, targetId, `%${targetId}%`, p.id],
    );
    if (matchRes.rows[0]?.id) {
      existingPostId = matchRes.rows[0].id;
    }
  }

  if (existingPostId) {
    // Merge any comments that were inserted under p.id into existingPostId
    await sql(
      `UPDATE public.social_comments
       SET post_id = $1
       WHERE post_id IN (
         SELECT id FROM public.social_posts WHERE integration_id = $2 AND external_post_id = $3
       );`,
      [existingPostId, opts.integrationId, p.id],
    );

    // Remove the duplicate post row if it was previously created
    await sql(
      `DELETE FROM public.social_posts
       WHERE integration_id = $1 AND external_post_id = $2 AND id != $3;`,
      [opts.integrationId, p.id, existingPostId],
    );

    // Update the existing post's comments_count and metadata
    await sql(
      `UPDATE public.social_posts
       SET comments_count = (SELECT COUNT(*) FROM public.social_comments WHERE post_id = $1 AND is_deleted = false),
           metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || $2::jsonb,
           updated_at = NOW()
       WHERE id = $1;`,
      [existingPostId, JSON.stringify({ ...postMetadata, alt_post_ids: [p.id] })],
    );

    return existingPostId;
  }

  const postRes = await sql(
    `INSERT INTO public.social_posts (
      workspace_id, integration_id, platform, external_post_id, caption, media_url, media_type, permalink, metadata, comments_count, posted_at, updated_at
    ) VALUES ($1, $2, 'facebook', $3, $4, $5, $6, $7, $8, 0, $9, NOW())
    ON CONFLICT (integration_id, external_post_id) DO UPDATE SET
      caption = CASE WHEN EXCLUDED.caption != '' THEN EXCLUDED.caption ELSE social_posts.caption END,
      media_url = COALESCE(EXCLUDED.media_url, social_posts.media_url),
      media_type = EXCLUDED.media_type,
      permalink = COALESCE(EXCLUDED.permalink, social_posts.permalink),
      metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || EXCLUDED.metadata,
      posted_at = EXCLUDED.posted_at,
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
      JSON.stringify(postMetadata),
      truePostedAt,
    ],
  );

  return postRes.rows[0]?.id || null;
}

/** Fetch and enrich a single Instagram media post with video and carousel children */
export async function fetchAndUpsertSingleInstagramMedia(opts: {
  workspaceId: string;
  integrationId: string;
  mediaId: string;
  accessToken: string;
}): Promise<string | null> {
  const url = `/${opts.mediaId}?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,comments_count,children{id,media_type,media_url,thumbnail_url}`;
  const res = await graphGetJson(url, opts.accessToken);
  if (!res.ok || !res.body?.id) return null;

  const m = res.body;
  const caption = (m.caption || "").trim();
  const mediaType = m.media_type ? m.media_type.toLowerCase() : "image";
  const isVideo = mediaType === "video";
  const videoUrl = isVideo ? m.media_url : null;
  const imageUrl = m.thumbnail_url || (!isVideo ? m.media_url : null);
  const mediaUrl = videoUrl || imageUrl || null;
  const permalink = m.permalink || null;

  const children = (m.children?.data || []).map((c: any) => ({
    id: c.id,
    media_type: c.media_type,
    media_url: c.media_url,
    thumbnail_url: c.thumbnail_url,
  }));

  const postMetadata = {
    media_type: m.media_type,
    video_url: videoUrl,
    image_url: imageUrl,
    children: children.length > 0 ? children : undefined,
  };

  const postRes = await sql(
    `INSERT INTO public.social_posts (
      workspace_id, integration_id, platform, external_post_id, caption, media_url, media_type, permalink, metadata, comments_count, posted_at, updated_at
    ) VALUES ($1, $2, 'instagram', $3, $4, $5, $6, $7, $8, $9, $10, NOW())
    ON CONFLICT (integration_id, external_post_id) DO UPDATE SET
      caption = CASE WHEN EXCLUDED.caption != '' THEN EXCLUDED.caption ELSE social_posts.caption END,
      media_url = COALESCE(EXCLUDED.media_url, social_posts.media_url),
      media_type = EXCLUDED.media_type,
      permalink = COALESCE(EXCLUDED.permalink, social_posts.permalink),
      metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || EXCLUDED.metadata,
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
      JSON.stringify(postMetadata),
      m.comments_count || 0,
      m.timestamp ? new Date(m.timestamp).toISOString() : new Date().toISOString(),
    ],
  );

  return postRes.rows[0]?.id || null;
}

