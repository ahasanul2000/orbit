import { getGoogleCredentials } from "@/lib/google-oauth.server";
import { sql } from "@/lib/db.server";

export type YouTubeChannelProfile = {
  channelId: string;
  title: string;
  customUrl: string | null;
  thumbnailUrl: string | null;
  subscriberCount: number;
  videoCount: number;
};

export type YouTubeCommentThreadItem = {
  threadId: string;
  videoId: string;
  videoTitle?: string | null;
  videoThumbnail?: string | null;
  topLevelCommentId: string;
  authorName: string;
  authorAvatar: string | null;
  authorChannelUrl: string | null;
  authorChannelId: string | null;
  text: string;
  publishedAt: string;
  totalReplyCount: number;
  existingReplies: Array<{
    replyId: string;
    authorName: string;
    authorChannelId: string | null;
    text: string;
    publishedAt: string;
  }>;
};

/**
 * Retrieve YouTube OAuth credentials.
 * Prioritizes custom YouTube Google API credentials uploaded in Admin (platform_settings),
 * and seamlessly falls back to platform Google credentials.
 */
export async function getYoutubeCredentials(): Promise<{
  clientId: string;
  clientSecret: string;
  projectId?: string;
  jsonFilename?: string;
  isCustom: boolean;
}> {
  let clientId = "";
  let clientSecret = "";
  let projectId = "";
  let jsonFilename = "";

  try {
    const res = await sql<{ key: string; value: any }>(
      `SELECT key, value FROM public.platform_settings 
       WHERE key IN (
         'youtube_oauth_client_id',
         'youtube_oauth_client_secret',
         'youtube_oauth_project_id',
         'youtube_oauth_json_filename'
       )`
    );
    for (const row of res.rows) {
      const val = typeof row.value === "object" && row.value !== null ? row.value.value : row.value;
      const strVal = String(val ?? "").trim();
      if (row.key === "youtube_oauth_client_id") clientId = strVal;
      if (row.key === "youtube_oauth_client_secret") clientSecret = strVal;
      if (row.key === "youtube_oauth_project_id") projectId = strVal;
      if (row.key === "youtube_oauth_json_filename") jsonFilename = strVal;
    }
  } catch (e) {
    console.error("[youtube-api] Failed to load youtube credentials from DB:", e);
  }

  if (clientId && clientSecret) {
    return { clientId, clientSecret, projectId, jsonFilename, isCustom: true };
  }

  // Fallback to platform Google credentials if custom YouTube credentials are not configured
  const google = await getGoogleCredentials();
  return {
    clientId: google.clientId,
    clientSecret: google.clientSecret,
    isCustom: false,
  };
}

/**
 * Build the Google OAuth URL for YouTube integration.
 * Requires offline access and force-ssl scope to reply to comments.
 */
export async function getGoogleOAuthUrlForYoutube(options: {
  state: string;
  redirectUri: string;
}): Promise<string> {
  const { clientId } = await getYoutubeCredentials();
  if (!clientId) {
    throw new Error("Google OAuth for YouTube is not configured. Please upload credentials in Admin > Auth > YouTube Automation.");
  }

  const scopes = [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/youtube.readonly",
  ];

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: options.redirectUri,
    response_type: "code",
    scope: scopes.join(" "),
    access_type: "offline",
    prompt: "consent",
    state: options.state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Exchange an OAuth authorization code for access and refresh tokens.
 */
export async function exchangeYoutubeCode(
  code: string,
  redirectUri: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}> {
  const { clientId, clientSecret } = await getYoutubeCredentials();
  if (!clientId || !clientSecret) {
    throw new Error("YouTube Google OAuth credentials missing on platform. Please upload JSON in Admin > Auth > YouTube Automation.");
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    const errorMsg = data?.error_description || data?.error || "Failed to exchange YouTube OAuth code";
    console.error("[youtube-api] Token exchange failed:", data);
    throw new Error(errorMsg);
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: Number(data.expires_in) || 3600,
  };
}

/**
 * Refresh an expired access token using the channel's refresh token.
 */
export async function refreshYoutubeAccessToken(refreshToken: string): Promise<{
  access_token: string;
  expires_in: number;
}> {
  const { clientId, clientSecret } = await getYoutubeCredentials();
  if (!clientId || !clientSecret) {
    throw new Error("YouTube Google OAuth credentials missing on platform. Please upload JSON in Admin > Auth > YouTube Automation.");
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    const errorMsg = data?.error_description || data?.error || "Failed to refresh YouTube token";
    console.error("[youtube-api] Token refresh failed:", data);
    throw new Error(errorMsg);
  }

  return {
    access_token: data.access_token,
    expires_in: Number(data.expires_in) || 3600,
  };
}

/**
 * Helper to ensure a channel has a fresh, valid access token.
 * Refreshes and updates DB automatically if within 3 minutes of expiry.
 */
export async function ensureFreshAccessToken(channel: {
  id: string;
  access_token: string;
  refresh_token: string | null;
  token_expires_at: string | null;
}): Promise<string> {
  const expiryTime = channel.token_expires_at ? new Date(channel.token_expires_at).getTime() : 0;
  const now = Date.now();
  const bufferMs = 3 * 60 * 1000; // 3 minutes buffer

  if (expiryTime && expiryTime > now + bufferMs) {
    return channel.access_token;
  }

  if (!channel.refresh_token) {
    return channel.access_token;
  }

  try {
    const refreshed = await refreshYoutubeAccessToken(channel.refresh_token);
    const newExpiresAt = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();

    await sql(
      `UPDATE public.youtube_channels
       SET access_token = $1, token_expires_at = $2, updated_at = now()
       WHERE id = $3`,
      [refreshed.access_token, newExpiresAt, channel.id]
    );

    return refreshed.access_token;
  } catch (err) {
    console.error(`[youtube-api] Error refreshing token for channel ${channel.id}:`, err);
    return channel.access_token;
  }
}

type GoogleChannelItem = {
  id: string;
  snippet?: {
    title?: string;
    customUrl?: string;
    thumbnails?: {
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  statistics?: {
    subscriberCount?: string | number;
    videoCount?: string | number;
  };
};

type GoogleCommentReplyItem = {
  id: string;
  snippet?: {
    authorDisplayName?: string;
    authorChannelId?: { value?: string };
    textDisplay?: string;
    textOriginal?: string;
    publishedAt?: string;
  };
};

type GoogleThreadItem = {
  id: string;
  snippet?: {
    videoId?: string;
    totalReplyCount?: number;
    topLevelComment?: {
      id: string;
      snippet?: {
        authorDisplayName?: string;
        authorProfileImageUrl?: string;
        authorChannelUrl?: string;
        authorChannelId?: { value?: string };
        textDisplay?: string;
        textOriginal?: string;
        publishedAt?: string;
      };
    };
  };
  replies?: {
    comments?: GoogleCommentReplyItem[];
  };
};

/**
 * Fetch authenticated user's YouTube Channel details.
 */
export async function fetchMyYouTubeChannels(
  accessToken: string
): Promise<YouTubeChannelProfile[]> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    }
  );

  const data = (await res.json().catch(() => null)) as { items?: GoogleChannelItem[]; error?: { message?: string } } | null;
  if (!res.ok || !data?.items) {
    console.error("[youtube-api] Fetch channels failed:", data);
    throw new Error(data?.error?.message || "Could not retrieve YouTube channel");
  }

  return data.items.map((item) => ({
    channelId: item.id,
    title: item.snippet?.title ?? "YouTube Channel",
    customUrl: item.snippet?.customUrl ?? null,
    thumbnailUrl:
      item.snippet?.thumbnails?.medium?.url ||
      item.snippet?.thumbnails?.default?.url ||
      null,
    subscriberCount: Number(item.statistics?.subscriberCount) || 0,
    videoCount: Number(item.statistics?.videoCount) || 0,
  }));
}

/**
 * Fetch video snippet details (title & thumbnail) in batch.
 */
export async function fetchVideoDetails(
  accessToken: string,
  videoIds: string[]
): Promise<Map<string, { title: string; thumbnailUrl: string | null }>> {
  const result = new Map<string, { title: string; thumbnailUrl: string | null }>();
  const uniqueIds = Array.from(new Set(videoIds.filter(Boolean))).slice(0, 50);
  if (uniqueIds.length === 0) return result;

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("id", uniqueIds.join(","));

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    });

    const data = await res.json().catch(() => null);
    if (res.ok && Array.isArray(data?.items)) {
      for (const item of data.items) {
        const title = item.snippet?.title ?? "";
        const thumb =
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          null;
        result.set(item.id, { title, thumbnailUrl: thumb });
      }
    }
  } catch (err) {
    console.warn("[youtube-api] Failed to fetch video details:", err);
  }

  return result;
}

/**
 * Fetch videos uploaded to a YouTube channel via its uploads playlist (quota-efficient).
 */
export async function fetchChannelVideos(
  accessToken: string,
  channelId: string,
  maxResults: number = 25,
  pageToken?: string
): Promise<{
  videos: Array<{
    videoId: string;
    title: string;
    description: string;
    thumbnailUrl: string | null;
    publishedAt: string;
    viewCount: number;
    likeCount: number;
    commentCount: number;
  }>;
  nextPageToken?: string;
}> {
  // 1. Resolve the channel's uploads playlist ID
  const chUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
  chUrl.searchParams.set("part", "contentDetails");
  chUrl.searchParams.set("id", channelId);

  const chRes = await fetch(chUrl.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  const chData = await chRes.json().catch(() => null);
  if (!chRes.ok) {
    console.error("[youtube-api] Fetch channel contentDetails failed:", chData);
    throw new Error(chData?.error?.message || "Failed to fetch YouTube channel details");
  }

  const uploadsPlaylistId =
    chData?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads ||
    (channelId.startsWith("UC") ? `UU${channelId.slice(2)}` : "");

  if (!uploadsPlaylistId) {
    return { videos: [] };
  }

  // 2. List items in the uploads playlist
  const plUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
  plUrl.searchParams.set("part", "snippet,contentDetails");
  plUrl.searchParams.set("playlistId", uploadsPlaylistId);
  plUrl.searchParams.set("maxResults", String(Math.min(Math.max(1, maxResults), 50)));
  if (pageToken) plUrl.searchParams.set("pageToken", pageToken);

  const plRes = await fetch(plUrl.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  const plData = await plRes.json().catch(() => null);
  if (!plRes.ok) {
    // A brand-new channel with 0 videos returns 404 playlistNotFound
    const reason = plData?.error?.errors?.[0]?.reason;
    if (plRes.status === 404 || reason === "playlistNotFound") {
      return { videos: [] };
    }
    console.error("[youtube-api] Fetch playlistItems failed:", plData);
    throw new Error(plData?.error?.message || "Failed to fetch channel videos");
  }

  const plItems: any[] = Array.isArray(plData?.items) ? plData.items : [];
  const videoIds = plItems
    .map((it) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) {
    return { videos: [], nextPageToken: plData?.nextPageToken };
  }

  // 3. Batch-fetch video statistics (views, likes, comment count) & snippet
  const vUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  vUrl.searchParams.set("part", "snippet,statistics");
  vUrl.searchParams.set("id", videoIds.join(","));

  const vRes = await fetch(vUrl.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  const vData = await vRes.json().catch(() => null);
  const statsMap = new Map<string, any>();
  if (vRes.ok && Array.isArray(vData?.items)) {
    for (const v of vData.items) {
      statsMap.set(v.id, v);
    }
  }

  const videos = videoIds.map((vid) => {
    const plItem = plItems.find(
      (it) => (it.contentDetails?.videoId || it.snippet?.resourceId?.videoId) === vid
    );
    const fullVideo = statsMap.get(vid);
    const snippet = fullVideo?.snippet || plItem?.snippet || {};
    const stats = fullVideo?.statistics || {};
    const thumb =
      snippet.thumbnails?.medium?.url ||
      snippet.thumbnails?.high?.url ||
      snippet.thumbnails?.default?.url ||
      null;

    return {
      videoId: vid,
      title: snippet.title || "Untitled Video",
      description: snippet.description || "",
      thumbnailUrl: thumb,
      publishedAt:
        fullVideo?.snippet?.publishedAt ||
        plItem?.contentDetails?.videoPublishedAt ||
        plItem?.snippet?.publishedAt ||
        new Date().toISOString(),
      viewCount: Number(stats.viewCount) || 0,
      likeCount: Number(stats.likeCount) || 0,
      commentCount: Number(stats.commentCount) || 0,
    };
  });

  return {
    videos,
    nextPageToken: plData?.nextPageToken,
  };
}

/**
 * Shared helper to fetch comment threads either for a whole channel or a specific video.
 */
async function fetchCommentThreads(
  accessToken: string,
  options: { channelId?: string; videoId?: string; maxResults?: number }
): Promise<YouTubeCommentThreadItem[]> {
  const url = new URL("https://www.googleapis.com/youtube/v3/commentThreads");
  url.searchParams.set("part", "snippet,replies");
  if (options.videoId) {
    url.searchParams.set("videoId", options.videoId);
  } else if (options.channelId) {
    url.searchParams.set("allThreadsRelatedToChannelId", options.channelId);
  }
  url.searchParams.set("maxResults", String(Math.min(options.maxResults ?? 30, 50)));
  url.searchParams.set("order", "time");

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  const data = (await res.json().catch(() => null)) as {
    items?: GoogleThreadItem[];
    error?: { message?: string; errors?: Array<{ reason?: string }> };
  } | null;

  if (!res.ok || !data?.items) {
    const reason = data?.error?.errors?.[0]?.reason;
    if (reason === "commentsDisabled") {
      return [];
    }
    console.error("[youtube-api] Fetch comment threads failed:", data);
    throw new Error(data?.error?.message || "Failed to fetch YouTube comments");
  }

  const items: YouTubeCommentThreadItem[] = [];

  for (const thread of data.items) {
    const top = thread.snippet?.topLevelComment;
    if (!top) continue;

    const topSnippet = top.snippet ?? {};
    const repliesList = (thread.replies?.comments ?? []).map((r) => ({
      replyId: r.id,
      authorName: r.snippet?.authorDisplayName ?? "Viewer",
      authorChannelId: r.snippet?.authorChannelId?.value ?? null,
      text: r.snippet?.textDisplay ?? r.snippet?.textOriginal ?? "",
      publishedAt: r.snippet?.publishedAt ?? new Date().toISOString(),
    }));

    items.push({
      threadId: thread.id,
      videoId: thread.snippet?.videoId ?? options.videoId ?? "",
      topLevelCommentId: top.id,
      authorName: topSnippet.authorDisplayName ?? "Viewer",
      authorAvatar: topSnippet.authorProfileImageUrl ?? null,
      authorChannelUrl: topSnippet.authorChannelUrl ?? null,
      authorChannelId: topSnippet.authorChannelId?.value ?? null,
      text: topSnippet.textDisplay ?? topSnippet.textOriginal ?? "",
      publishedAt: topSnippet.publishedAt ?? new Date().toISOString(),
      totalReplyCount: Number(thread.snippet?.totalReplyCount) || 0,
      existingReplies: repliesList,
    });
  }

  // Fetch video titles & thumbnails for all found video IDs
  const videoIds = items.map((i) => i.videoId).filter(Boolean);
  if (videoIds.length > 0) {
    const videoDetails = await fetchVideoDetails(accessToken, videoIds);
    for (const item of items) {
      if (item.videoId && videoDetails.has(item.videoId)) {
        const detail = videoDetails.get(item.videoId)!;
        item.videoTitle = detail.title;
        item.videoThumbnail = detail.thumbnailUrl;
      }
    }
  }

  return items;
}

/**
 * Fetch recent comment threads related to a YouTube channel.
 */
export async function fetchChannelCommentThreads(
  accessToken: string,
  channelId: string,
  maxResults: number = 30
): Promise<YouTubeCommentThreadItem[]> {
  return fetchCommentThreads(accessToken, { channelId, maxResults });
}

/**
 * Fetch recent comment threads for a specific YouTube video.
 */
export async function fetchVideoCommentThreads(
  accessToken: string,
  videoId: string,
  maxResults: number = 30
): Promise<YouTubeCommentThreadItem[]> {
  return fetchCommentThreads(accessToken, { videoId, maxResults });
}

/**
 * Post a reply to a YouTube comment thread.
 */
export async function postYouTubeCommentReply(
  accessToken: string,
  parentId: string,
  text: string
): Promise<{ replyId: string; publishedAt: string }> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/comments?part=snippet", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      snippet: {
        parentId,
        textOriginal: text,
      },
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    console.error("[youtube-api] Reply failed:", data);
    throw new Error(data?.error?.message || "Failed to post reply to YouTube");
  }

  return {
    replyId: data.id,
    publishedAt: data.snippet?.publishedAt ?? new Date().toISOString(),
  };
}

/**
 * Like a YouTube comment (rating: "like").
 */
export async function likeYouTubeComment(
  accessToken: string,
  commentId: string
): Promise<boolean> {
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/comments/setRating");
    url.searchParams.set("id", commentId);
    url.searchParams.set("rating", "like");

    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Length": "0",
      },
    });

    return res.ok;
  } catch (err) {
    console.error(`[youtube-api] Failed to like comment ${commentId}:`, err);
    return false;
  }
}

