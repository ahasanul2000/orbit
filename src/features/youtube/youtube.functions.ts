import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { YouTubeChannel, YouTubeCommonReply, YouTubeCommentLog, YouTubeVideoItem } from "./types";

const personaSchema = z.enum([
  "customer_support",
  "tech_review",
  "vlog_creator",
  "educational",
  "sales",
  "custom",
]);

const replyModeSchema = z.enum(["hybrid", "ai_only", "common_only"]);

/**
 * List all connected YouTube channels in the workspace.
 */
export const listYoutubeChannelsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }): Promise<YouTubeChannel[]> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { listWorkspaceChannels } = await import("./youtube.server");
    return listWorkspaceChannels(data.workspaceId);
  });

/**
 * Update YouTube Channel settings (Persona, custom prompt, auto-reply toggle, delay).
 */
export const updateYoutubeChannelSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid(),
        channel_type: personaSchema.optional(),
        ai_instructions: z.string().optional(),
        auto_reply_enabled: z.boolean().optional(),
        auto_like_enabled: z.boolean().optional(),
        reply_mode: replyModeSchema.optional(),
        delay_seconds: z.number().min(0).max(3600).optional(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<YouTubeChannel | null> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { updateChannelSettings } = await import("./youtube.server");
    return updateChannelSettings(data.channelId, data.workspaceId, data);
  });

/**
 * Disconnect a YouTube Channel.
 */
export const disconnectYoutubeChannelFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { disconnectChannel } = await import("./youtube.server");
    const ok = await disconnectChannel(data.channelId, data.workspaceId);
    return { ok };
  });

/**
 * List Common Replies for the workspace / channel.
 */
export const listYoutubeCommonRepliesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid().optional().nullable(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<YouTubeCommonReply[]> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { listCommonReplies } = await import("./youtube.server");
    return listCommonReplies(data.workspaceId, data.channelId);
  });

/**
 * Save (create or update) a YouTube Common Reply.
 */
export const saveYoutubeCommonReplyFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        id: z.string().uuid().optional(),
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid().optional().nullable(),
        title: z.string().trim().min(1, "Title is required"),
        keywords: z.array(z.string().trim().min(1)).min(1, "At least one keyword is required"),
        reply_text: z.string().trim().min(1, "Reply text is required"),
        match_mode: z.enum(["short_message", "anywhere"]).optional(),
        is_enabled: z.boolean().optional(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<YouTubeCommonReply> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { saveCommonReply } = await import("./youtube.server");
    return saveCommonReply({
      id: data.id,
      workspace_id: data.workspaceId,
      channel_id: data.channelId,
      title: data.title,
      keywords: data.keywords,
      reply_text: data.reply_text,
      match_mode: data.match_mode || "short_message",
      is_enabled: data.is_enabled ?? true,
    });
  });

/**
 * Delete a YouTube Common Reply.
 */
export const deleteYoutubeCommonReplyFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        replyId: z.string().uuid(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { deleteCommonReply } = await import("./youtube.server");
    const ok = await deleteCommonReply(data.replyId, data.workspaceId);
    return { ok };
  });

/**
 * List uploaded videos for a connected YouTube channel.
 */
export const listYoutubeChannelVideosFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid(),
        pageToken: z.string().optional(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ videos: YouTubeVideoItem[]; nextPageToken?: string }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { listChannelVideos } = await import("./youtube.server");
    return listChannelVideos(data.channelId, data.workspaceId, data.pageToken);
  });

/**
 * List paginated comments & automation logs.
 */
export const listYoutubeCommentsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid().optional(),
        videoId: z.string().optional(),
        search: z.string().optional(),
        status: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ logs: YouTubeCommentLog[]; totalCount: number }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { listCommentLogs } = await import("./youtube.server");
    return listCommentLogs(data);
  });

/**
 * Trigger manual or silent auto-sync of comments for a YouTube channel or a specific video.
 */
export const syncYoutubeCommentsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid(),
        videoId: z.string().optional(),
        silent: z.boolean().optional(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ syncedCount: number; repliedCount: number }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { syncChannelComments } = await import("./youtube.server");
    return syncChannelComments(data.channelId, data.workspaceId, data.videoId, data.silent);
  });

/**
 * Send a manual reply to a YouTube comment from the dashboard.
 */
export const sendManualYoutubeReplyFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        channelId: z.string().uuid(),
        commentId: z.string(),
        threadId: z.string(),
        replyText: z.string().trim().min(1, "Reply text cannot be empty"),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");
    const { sendManualReply } = await import("./youtube.server");
    return sendManualReply(data);
  });

/**
 * Generate Google OAuth URL for connecting YouTube channel.
 */
export const getYoutubeConnectUrlFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .validator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        redirectPath: z.string().optional(),
      })
      .parse(i)
  )
  .handler(async ({ data, context }): Promise<{ authUrl: string }> => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "comments");

    const { getGoogleOAuthUrlForYoutube } = await import("./youtube-api.server");
    const baseUrl =
      process.env.APP_URL ||
      process.env.PUBLIC_APP_URL ||
      "https://orbitchatbot.com";

    // Route through /auth/v1/callback which is already authorized in Google Cloud Console for Orbit
    const redirectUri = `${baseUrl.replace(/\/$/, "")}/auth/v1/callback`;

    const statePayload = JSON.stringify({
      type: "youtube",
      workspaceId: data.workspaceId,
      userId: context.userId,
      redirectTo: data.redirectPath || "/youtube",
      redirectUri,
      nonce: Math.random().toString(36).substring(2),
    });
    const state = Buffer.from(statePayload).toString("base64url");

    const authUrl = await getGoogleOAuthUrlForYoutube({
      state,
      redirectUri,
    });

    return { authUrl };
  });

