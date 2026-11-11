import { createFileRoute } from "@tanstack/react-router";

function errorPage(message: string): Response {
  const html = `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
    <h2 style="color:#b91c1c">YouTube Connection Failed</h2>
    <p style="color:#374151">${message.replace(/</g, "&lt;")}</p>
    <p><a href="/youtube" style="color:#2563eb;text-decoration:underline">Back to YouTube Automation</a></p>
  </body></html>`;
  return new Response(html, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

export const Route = createFileRoute("/api/public/oauth/youtube/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const err = url.searchParams.get("error_description") ?? url.searchParams.get("error");

        if (err) return errorPage(`Google OAuth Error: ${err}`);
        if (!code || !state) return errorPage("Missing OAuth code or state parameter");

        let statePayload: { workspaceId?: string; userId?: string; redirectTo?: string };
        try {
          const jsonStr = Buffer.from(state, "base64url").toString("utf8");
          statePayload = JSON.parse(jsonStr);
        } catch (e) {
          return errorPage("Invalid OAuth state parameter");
        }

        const workspaceId = statePayload.workspaceId;
        if (!workspaceId) {
          return errorPage("Missing workspace in OAuth state");
        }

        const baseUrl =
          process.env.APP_URL ||
          process.env.PUBLIC_APP_URL ||
          url.origin;
        const redirectUri =
          (statePayload as { redirectUri?: string })?.redirectUri ||
          `${baseUrl.replace(/\/$/, "")}/api/public/oauth/youtube/callback`;

        const {
          exchangeYoutubeCode,
          fetchMyYouTubeChannels,
        } = await import("@/features/youtube/youtube-api.server");
        const { upsertYoutubeChannel } = await import("@/features/youtube/youtube.server");

        try {
          const tokenData = await exchangeYoutubeCode(code, redirectUri);
          const channels = await fetchMyYouTubeChannels(tokenData.access_token);

          if (!channels || channels.length === 0) {
            return errorPage("No YouTube channel found for this Google account. Please create or select an active YouTube channel.");
          }

          const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();

          // Connect each channel associated with the Google Account (usually 1 channel per account)
          for (const ch of channels) {
            await upsertYoutubeChannel({
              workspace_id: workspaceId,
              channel_id: ch.channelId,
              title: ch.title,
              custom_url: ch.customUrl,
              thumbnail_url: ch.thumbnailUrl,
              subscriber_count: ch.subscriberCount,
              video_count: ch.videoCount,
              access_token: tokenData.access_token,
              refresh_token: tokenData.refresh_token,
              token_expires_at: expiresAt,
              auto_reply_enabled: true,
            });
          }

          const targetUrl = statePayload.redirectTo || "/youtube";
          const separator = targetUrl.includes("?") ? "&" : "?";
          return new Response(null, {
            status: 302,
            headers: { location: `${targetUrl}${separator}connected=true` },
          });
        } catch (authErr: unknown) {
          console.error("[youtube-oauth] Callback error:", authErr);
          const errorMsg = authErr instanceof Error ? authErr.message : "Failed to link YouTube channel.";
          return errorPage(errorMsg);
        }
      },
    },
  },
});

