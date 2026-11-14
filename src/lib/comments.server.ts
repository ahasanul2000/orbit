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

/** Clean and validate customer names from Facebook/Instagram */
export function sanitizeSocialSenderName(name: string | null | undefined): string | null {
  if (!name) return null;
  const n = name.trim().replace(/\s+/g, " ");
  if (
    n.length < 2 ||
    n.length > 80 ||
    /^(user|facebook user|dear|hello|hi|sir|madam|সম্মানিত|প্রিয়|স্যার|জনাব)$/i.test(n)
  ) {
    return null;
  }
  return n;
}

/** Extract customer name from Page reply text (e.g. "Mohammad Mijan স্যার, ধন্যবাদ..." -> "Mohammad Mijan") */
export function extractNameFromReplyText(text: string | null | undefined): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  const match = trimmed.match(/^([A-Za-z\u0980-\u09FF\s.'-]{2,50}?)\s+(?:স্যার|sir)(?:[\s,।:!-।\n]|$)/iu);
  if (match && match[1]) {
    const rawName = match[1].trim();
    if (
      !/^(dear|hello|hi|sir|madam|সম্মানিত|প্রিয়|স্যার|জনাব)$/i.test(rawName) &&
      !rawName.toLowerCase().includes("foton") &&
      !rawName.toLowerCase().includes("mahindra") &&
      !rawName.toLowerCase().includes("aci motors")
    ) {
      return sanitizeSocialSenderName(rawName);
    }
  }
  return null;
}

/**
 * Backfill & resolve customer names for existing comments whose sender_name is currently 'User',
 * using stored replies from the Page and reply message_tags.
 */
export async function resolveCommentsFromStoredReplies(integrationId?: string): Promise<{ resolved: number }> {
  const whereClause = integrationId ? `AND c.integration_id = $1` : ``;
  const params = integrationId ? [integrationId] : [];

  const candidateComments = await sql<{
    comment_id: string;
    integration_id: string;
    external_comment_id: string;
    reply_message: string;
  }>(
    `SELECT 
       c.id as comment_id,
       c.integration_id,
       c.external_comment_id,
       r.message as reply_message
     FROM public.social_comments c
     JOIN public.social_comments r ON r.parent_external_id = c.external_comment_id AND r.is_from_page = true
     WHERE c.sender_name = 'User' AND c.is_from_page = false ${whereClause}
     ORDER BY c.created_at DESC;`,
    params,
  );

  let resolved = 0;
  for (const row of candidateComments.rows) {
    const extracted = extractNameFromReplyText(row.reply_message);
    if (extracted) {
      const res = await sql(
        `UPDATE public.social_comments
         SET sender_name = $1, updated_at = NOW()
         WHERE id = $2 AND sender_name = 'User';`,
        [extracted, row.comment_id],
      );
      if (res.rowCount && res.rowCount > 0) {
        resolved++;
      }
    }
  }

  return { resolved };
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

    const targetId = firstAttachment?.target?.id || null;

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

    // Check if an existing post is already tracked in DB under an alternate photo ID, target_id, or identical media
    const existingPostId = await findMatchingExistingFacebookPost({
      integrationId: opts.integrationId,
      postId: p.id,
      imageUrl,
      targetId,
      caption,
      postedAt: truePostedAt,
    });

    let internalPostId: string | null = null;

    if (existingPostId) {
      // If the existing post has a different external_post_id, consolidate them and prefer the feed post ID p.id
      const existingRowRes = await sql(
        `SELECT id, external_post_id FROM public.social_posts WHERE id = $1;`,
        [existingPostId],
      );
      const existingRow = existingRowRes.rows[0];

      if (existingRow && existingRow.external_post_id !== p.id) {
        // Consolidate any duplicate post rows
        await consolidateDuplicatePost(existingPostId, existingPostId, existingRow.external_post_id, {
          integrationId: opts.integrationId,
          mediaUrl,
          permalink,
        });

        // Update external_post_id to the canonical feed post ID p.id
        await sql(
          `UPDATE public.social_posts
           SET external_post_id = $1,
               caption = CASE WHEN $2 != '' THEN $2 ELSE caption END,
               media_url = COALESCE($3, media_url),
               media_type = $4,
               permalink = COALESCE($5, permalink),
               metadata = COALESCE(metadata, '{}'::jsonb) || $6::jsonb,
               comments_count = $7,
               posted_at = $8,
               updated_at = NOW()
           WHERE id = $9;`,
          [
            p.id,
            caption,
            mediaUrl,
            mediaType,
            permalink,
            JSON.stringify({
              ...postMetadata,
              alt_post_ids: [existingRow.external_post_id, targetId].filter(Boolean),
            }),
            totalComments,
            truePostedAt,
            existingPostId,
          ],
        );
        internalPostId = existingPostId;
      }
    }

    if (!internalPostId) {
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
          truePostedAt,
        ],
      );
      internalPostId = postRes.rows[0]?.id;
    }

    if (!internalPostId) continue;

    // Fetch comments for this post with user profile details and message_tags for user resolution
    const commentsRes = await graphGetJson(
      `/${p.id}/comments?fields=id,from{id,name,picture},message,message_tags,created_time,parent,is_hidden,comment_count,comments{id,from{id,name,picture},message,message_tags,created_time,is_hidden}&limit=50`,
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
        let senderId = c.from?.id || "unknown";
        let senderName = sanitizeSocialSenderName(c.from?.name) || "User";
        let senderAvatar =
          c.from?.picture?.data?.url ||
          (senderId && senderId !== "unknown" ? `https://graph.facebook.com/${senderId}/picture?type=small` : null);

        // If author was omitted/masked by Meta due to permission status, resolve from Page replies with message_tags or greeting
        if (senderName === "User" && Array.isArray(c.comments?.data)) {
          for (const sub of c.comments.data) {
            if (Array.isArray(sub.message_tags)) {
              const userTag = sub.message_tags.find(
                (t: any) => t.type === "user" && t.id !== opts.pageId && sanitizeSocialSenderName(t.name),
              );
              if (userTag) {
                senderName = sanitizeSocialSenderName(userTag.name) || "User";
                if (userTag.id && senderId === "unknown") {
                  senderId = userTag.id;
                  senderAvatar = `https://graph.facebook.com/${userTag.id}/picture?type=small`;
                }
                break;
              }
            }
            if (senderName === "User" && sub.message) {
              const extracted = extractNameFromReplyText(sub.message);
              if (extracted) {
                senderName = extracted;
                break;
              }
            }
          }
        }

        const isFromPage = senderId === opts.pageId;

        await sql(
          `INSERT INTO public.social_comments (
            workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, sender_avatar, message, is_from_page, is_hidden, created_at, updated_at
          ) VALUES ($1, $2, $3, 'facebook', $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
          ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
            sender_name = CASE WHEN EXCLUDED.sender_name != 'User' THEN EXCLUDED.sender_name ELSE social_comments.sender_name END,
            sender_id = CASE WHEN EXCLUDED.sender_id != 'unknown' THEN EXCLUDED.sender_id ELSE social_comments.sender_id END,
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
            let subSenderId = sub.from?.id || "unknown";
            let subSenderName = sanitizeSocialSenderName(sub.from?.name) || "User";
            let subSenderAvatar =
              sub.from?.picture?.data?.url ||
              (subSenderId && subSenderId !== "unknown" ? `https://graph.facebook.com/${subSenderId}/picture?type=small` : null);
            const subIsFromPage = subSenderId === opts.pageId;

            // If this reply is from the Page, check if it tagged the customer and propagate to parent if parent is still 'User'
            if (subIsFromPage) {
              if (Array.isArray(sub.message_tags)) {
                const userTag = sub.message_tags.find(
                  (t: any) => t.type === "user" && t.id !== opts.pageId && sanitizeSocialSenderName(t.name),
                );
                if (userTag) {
                  const resolvedParentName = sanitizeSocialSenderName(userTag.name);
                  if (resolvedParentName) {
                    await sql(
                      `UPDATE public.social_comments
                       SET sender_name = $1,
                           sender_id = CASE WHEN sender_id = 'unknown' AND $2::text IS NOT NULL THEN $2 ELSE sender_id END,
                           sender_avatar = COALESCE(sender_avatar, CASE WHEN $2::text IS NOT NULL THEN 'https://graph.facebook.com/' || $2 || '/picture?type=small' ELSE NULL END),
                           updated_at = NOW()
                       WHERE integration_id = $3 AND external_comment_id = $4 AND sender_name = 'User';`,
                      [resolvedParentName, userTag.id || null, opts.integrationId, c.id],
                    );
                  }
                }
              } else if (sub.message) {
                const extracted = extractNameFromReplyText(sub.message);
                if (extracted) {
                  await sql(
                    `UPDATE public.social_comments
                     SET sender_name = $1, updated_at = NOW()
                     WHERE integration_id = $2 AND external_comment_id = $3 AND sender_name = 'User';`,
                    [extracted, opts.integrationId, c.id],
                  );
                }
              }
            }

            await sql(
              `INSERT INTO public.social_comments (
                workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, sender_avatar, message, is_from_page, is_hidden, created_at, updated_at
              ) VALUES ($1, $2, $3, 'facebook', $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
              ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
                sender_name = CASE WHEN EXCLUDED.sender_name != 'User' THEN EXCLUDED.sender_name ELSE social_comments.sender_name END,
                sender_id = CASE WHEN EXCLUDED.sender_id != 'unknown' THEN EXCLUDED.sender_id ELSE social_comments.sender_id END,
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

  // Deduplicate any overlapping photo/post records for this integration
  await deduplicateSocialPosts({ integrationId: opts.integrationId }).catch((err) => {
    console.warn("[comments.server] Post deduplication warning:", err);
  });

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

/**
 * Extracts a clean media file key from Facebook or Instagram CDN URLs.
 * Facebook CDN URLs contain signed ephemeral query parameters (&edm=, &oh=, &_nc_gid=)
 * that change on every API call. However, the filename path
 * (e.g. 825267008_1614952440643806_1836500588215312587_n.jpg) remains constant
 * and uniquely identifies the exact same photo/video asset across requests.
 */
export function extractCleanMediaKey(urlStr: string | null | undefined): string | null {
  if (!urlStr || typeof urlStr !== "string") return null;
  try {
    const parsed = new URL(urlStr);
    const filename = parsed.pathname.split("/").pop();
    if (filename && filename.length >= 8 && filename.includes(".")) {
      return filename;
    }
  } catch {
    const match = urlStr.match(/([a-zA-Z0-9_\-]{8,}\.(?:jpg|jpeg|png|webp|mp4))/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

/**
 * Finds an existing canonical post in public.social_posts for this integration
 * to prevent duplicates between Facebook feed stories and album/cover/profile photo objects.
 */
export async function findMatchingExistingFacebookPost(opts: {
  integrationId: string;
  postId: string;
  imageUrl?: string | null;
  targetId?: string | null;
  caption?: string | null;
  postedAt?: string | null;
}): Promise<string | null> {
  const rawPhotoId = opts.postId.includes("_") ? opts.postId.split("_")[1] : opts.postId;

  // 1. Check exact external_post_id or alt_post_ids
  const directMatch = await sql(
    `SELECT id FROM public.social_posts
     WHERE integration_id = $1
       AND (
         external_post_id = $2
         OR external_post_id = $3
         OR metadata->'alt_post_ids' ? $2
         OR metadata->'alt_post_ids' ? $3
       )
     ORDER BY (CASE WHEN external_post_id = $2 THEN 0 ELSE 1 END) ASC
     LIMIT 1;`,
    [opts.integrationId, opts.postId, rawPhotoId],
  );
  if (directMatch.rows[0]?.id) return directMatch.rows[0].id;

  // 2. Check target_id, permalink, or share_url matching photoId or targetId
  const candidateIds = [rawPhotoId, opts.targetId].filter(Boolean) as string[];
  for (const cid of candidateIds) {
    const targetMatch = await sql(
      `SELECT id FROM public.social_posts
       WHERE integration_id = $1
         AND external_post_id != $2
         AND (
           metadata->>'target_id' = $3
           OR permalink LIKE '%' || $3 || '%'
           OR metadata->>'share_url' LIKE '%' || $3 || '%'
           OR external_post_id LIKE '%' || $3 || '%'
         )
       LIMIT 1;`,
      [opts.integrationId, opts.postId, cid],
    );
    if (targetMatch.rows[0]?.id) return targetMatch.rows[0].id;
  }

  // 3. Check clean media key (Facebook CDN image filename without dynamic signed query params)
  const cleanKey = extractCleanMediaKey(opts.imageUrl);
  if (cleanKey) {
    const mediaMatch = await sql(
      `SELECT id FROM public.social_posts
       WHERE integration_id = $1
         AND external_post_id != $2
         AND (
           media_url LIKE '%' || $3 || '%'
           OR metadata->>'image_url' LIKE '%' || $3 || '%'
         )
       LIMIT 1;`,
      [opts.integrationId, opts.postId, cleanKey],
    );
    if (mediaMatch.rows[0]?.id) return mediaMatch.rows[0].id;
  }

  // 4. Proximity match for cover photo or profile picture updates within 5 minutes
  const normCap = (opts.caption || "").trim();
  const isCoverOrProfile =
    normCap.toLowerCase().includes("cover photo") ||
    normCap.toLowerCase().includes("profile picture");

  if (normCap && opts.postedAt && isCoverOrProfile) {
    const proximityMatch = await sql(
      `SELECT id FROM public.social_posts
       WHERE integration_id = $1
         AND external_post_id != $2
         AND caption = $3
         AND ABS(EXTRACT(EPOCH FROM (posted_at - $4::timestamptz))) <= 300
       ORDER BY ABS(EXTRACT(EPOCH FROM (posted_at - $4::timestamptz))) ASC
       LIMIT 1;`,
      [opts.integrationId, opts.postId, normCap, opts.postedAt],
    );
    if (proximityMatch.rows[0]?.id) return proximityMatch.rows[0].id;
  }

  return null;
}

/**
 * Consolidates comments from a duplicate post row into the canonical post row
 * and safely deletes the duplicate post row.
 */
export async function consolidateDuplicatePost(
  canonicalPostId: string,
  duplicatePostId: string,
  duplicateExternalId: string,
  opts?: {
    integrationId?: string;
    extraMetadata?: any;
    mediaUrl?: string | null;
    permalink?: string | null;
  },
): Promise<void> {
  if (canonicalPostId === duplicatePostId) return;

  // Move all comments from duplicate post to canonical post
  await sql(
    `UPDATE public.social_comments
     SET post_id = $1
     WHERE post_id = $2;`,
    [canonicalPostId, duplicatePostId],
  );

  // Delete duplicate post
  await sql(
    `DELETE FROM public.social_posts
     WHERE id = $1;`,
    [duplicatePostId],
  );

  // Update canonical post with alternate IDs, comments count, and missing media
  const altIds = [duplicateExternalId];
  if (duplicateExternalId.includes("_")) {
    altIds.push(duplicateExternalId.split("_")[1]);
  }

  await sql(
    `UPDATE public.social_posts
     SET comments_count = (SELECT COUNT(*) FROM public.social_comments WHERE post_id = $1 AND is_deleted = false),
         media_url = COALESCE(social_posts.media_url, $2),
         permalink = COALESCE(social_posts.permalink, $3),
         metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || jsonb_build_object(
           'alt_post_ids', (
             SELECT jsonb_agg(DISTINCT elem)
             FROM jsonb_array_elements_text(
               COALESCE(social_posts.metadata->'alt_post_ids', '[]'::jsonb) || $4::jsonb
             ) AS elem
           )
         ),
         updated_at = NOW()
     WHERE id = $1;`,
    [canonicalPostId, opts?.mediaUrl || null, opts?.permalink || null, JSON.stringify(altIds)],
  );
}

/**
 * Scans public.social_posts for an integration or workspace and consolidates
 * any duplicate posts (e.g. cover photo story vs photo object, identical media keys, or proximity timestamps).
 */
export async function deduplicateSocialPosts(opts?: {
  integrationId?: string;
  workspaceId?: string;
}): Promise<{ mergedCount: number }> {
  let query = `
    SELECT id, integration_id, external_post_id, caption, media_url, permalink, metadata, posted_at, created_at,
           (SELECT COUNT(*) FROM public.social_comments c WHERE c.post_id = social_posts.id AND c.is_deleted = false) AS comment_count
    FROM public.social_posts
    WHERE 1=1
  `;
  const params: any[] = [];
  if (opts?.integrationId) {
    params.push(opts.integrationId);
    query += ` AND integration_id = $${params.length}`;
  } else if (opts?.workspaceId) {
    params.push(opts.workspaceId);
    query += ` AND workspace_id = $${params.length}`;
  }
  query += ` ORDER BY posted_at DESC, created_at DESC;`;

  const res = await sql(query, params);
  const posts = res.rows;
  if (posts.length < 2) return { mergedCount: 0 };

  let mergedCount = 0;
  const deletedIds = new Set<string>();

  for (let i = 0; i < posts.length; i++) {
    const p1 = posts[i];
    if (deletedIds.has(p1.id)) continue;

    const p1PhotoId = p1.external_post_id.includes("_") ? p1.external_post_id.split("_")[1] : p1.external_post_id;
    const p1CleanKey = extractCleanMediaKey(p1.media_url);
    const p1TargetId = (p1.metadata as any)?.target_id;
    const p1Cap = (p1.caption || "").trim();
    const p1IsCoverOrProfile = p1Cap.toLowerCase().includes("cover photo") || p1Cap.toLowerCase().includes("profile picture");

    for (let j = i + 1; j < posts.length; j++) {
      const p2 = posts[j];
      if (deletedIds.has(p2.id)) continue;
      if (p1.integration_id !== p2.integration_id) continue;

      const p2PhotoId = p2.external_post_id.includes("_") ? p2.external_post_id.split("_")[1] : p2.external_post_id;
      const p2CleanKey = extractCleanMediaKey(p2.media_url);
      const p2TargetId = (p2.metadata as any)?.target_id;
      const p2Cap = (p2.caption || "").trim();

      let isDuplicate = false;

      // Match 1: identical clean media filename
      if (p1CleanKey && p2CleanKey && p1CleanKey === p2CleanKey) {
        isDuplicate = true;
      }
      // Match 2: target_id matches external_post_id or photo ID
      else if (
        (p1TargetId && (p1TargetId === p2PhotoId || p1TargetId === p2.external_post_id)) ||
        (p2TargetId && (p2TargetId === p1PhotoId || p2TargetId === p1.external_post_id))
      ) {
        isDuplicate = true;
      }
      // Match 3: permalink contains the other's photo ID
      else if (
        (p1.permalink && p2PhotoId && p1.permalink.includes(p2PhotoId)) ||
        (p2.permalink && p1PhotoId && p2.permalink.includes(p1PhotoId))
      ) {
        isDuplicate = true;
      }
      // Match 4: cover photo / profile picture with identical caption and posted_at within 300s
      else if (
        p1IsCoverOrProfile &&
        p1Cap === p2Cap &&
        p1.posted_at &&
        p2.posted_at &&
        Math.abs(new Date(p1.posted_at).getTime() - new Date(p2.posted_at).getTime()) <= 300_000
      ) {
        isDuplicate = true;
      }

      if (isDuplicate) {
        // Decide canonical: prefer the one that already has comments, or the feed story ID (has underscore)
        const p1Count = Number(p1.comment_count || 0);
        const p2Count = Number(p2.comment_count || 0);

        let canonical = p1;
        let duplicate = p2;

        if (p2Count > p1Count) {
          canonical = p2;
          duplicate = p1;
        } else if (p1Count === p2Count) {
          if (!p1.media_url && p2.media_url) {
            canonical = p2;
            duplicate = p1;
          }
        }

        await consolidateDuplicatePost(canonical.id, duplicate.id, duplicate.external_post_id, {
          integrationId: canonical.integration_id,
          mediaUrl: canonical.media_url || duplicate.media_url,
          permalink: canonical.permalink || duplicate.permalink,
        });

        deletedIds.add(duplicate.id);
        mergedCount++;

        // If p1 was the one deleted, stop checking against p1
        if (duplicate.id === p1.id) {
          break;
        }
      }
    }
  }

  return { mergedCount };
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
  const rawPhotoId = opts.postId.includes("_") ? opts.postId.split("_")[1] : opts.postId;

  // Deduplication check: on Facebook, cover photos, profile pictures, and album photos
  // have both a feed post ID and a photo post ID. If an existing post in this page
  // already has the same target ID, clean media URL key, or same cover timestamp, unify them.
  const existingPostId = await findMatchingExistingFacebookPost({
    integrationId: opts.integrationId,
    postId: p.id || opts.postId,
    imageUrl,
    targetId,
    caption,
    postedAt: truePostedAt,
  });

  if (existingPostId) {
    // If any duplicate post row exists under p.id or rawPhotoId, consolidate comments and remove the duplicate row
    const duplicateRows = await sql(
      `SELECT id, external_post_id FROM public.social_posts
       WHERE integration_id = $1
         AND (external_post_id = $2 OR external_post_id = $3)
         AND id != $4;`,
      [opts.integrationId, p.id, rawPhotoId, existingPostId],
    );

    for (const d of duplicateRows.rows) {
      await consolidateDuplicatePost(existingPostId, d.id, d.external_post_id, {
        integrationId: opts.integrationId,
        mediaUrl,
        permalink,
      });
    }

    // Update canonical post with alternate IDs, latest metadata, and comments count
    await sql(
      `UPDATE public.social_posts
       SET comments_count = (SELECT COUNT(*) FROM public.social_comments WHERE post_id = $1 AND is_deleted = false),
           media_url = COALESCE(social_posts.media_url, $2),
           permalink = COALESCE(social_posts.permalink, $3),
           metadata = COALESCE(social_posts.metadata, '{}'::jsonb) || jsonb_build_object(
             'alt_post_ids', (
               SELECT jsonb_agg(DISTINCT elem)
               FROM jsonb_array_elements_text(
                 COALESCE(social_posts.metadata->'alt_post_ids', '[]'::jsonb) || $4::jsonb
               ) AS elem
             )
           ) || $5::jsonb,
           updated_at = NOW()
       WHERE id = $1;`,
      [
        existingPostId,
        mediaUrl,
        permalink,
        JSON.stringify([opts.postId, p.id, rawPhotoId].filter(Boolean)),
        JSON.stringify(postMetadata),
      ],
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

