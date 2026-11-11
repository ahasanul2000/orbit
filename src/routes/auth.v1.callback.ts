import { createFileRoute } from '@tanstack/react-router';
import { handleGoogleCallback } from '@/lib/google-oauth.server';

export const Route = createFileRoute('/auth/v1/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const code = url.searchParams.get('code');
          const error = url.searchParams.get('error_description') || url.searchParams.get('error');

          if (error) {
            return new Response(
              `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
                <h2>Google Sign-in Failed</h2>
                <p style="color:#b91c1c">${error.replace(/</g, '&lt;')}</p>
                <p><a href="/auth">Back to Sign In</a></p>
              </body></html>`,
              { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            );
          }

          if (!code) {
            return new Response('Missing authorization code', { status: 400 });
          }

          const stateParam = url.searchParams.get('state');
          let redirectUri = 'https://orbitchatbot.com/auth/v1/callback';
          let targetRedirect = '/dashboard';
          let statePayload: any = null;

          if (stateParam) {
            try {
              const stateJson = Buffer.from(stateParam, 'base64url').toString('utf8');
              statePayload = JSON.parse(stateJson);
              if (statePayload?.redirectUri) redirectUri = statePayload.redirectUri;
              if (statePayload?.redirectTo) targetRedirect = statePayload.redirectTo;
            } catch (e) {
              console.warn('[auth/v1/callback] could not parse state:', e);
            }
          }

          // If this callback is for connecting a YouTube Channel
          if (statePayload?.type === 'youtube' && statePayload?.workspaceId) {
            const { exchangeYoutubeCode, fetchMyYouTubeChannels } = await import(
              '@/features/youtube/youtube-api.server'
            );
            const { upsertYoutubeChannel } = await import('@/features/youtube/youtube.server');

            try {
              const tokenData = await exchangeYoutubeCode(code, redirectUri);
              const channels = await fetchMyYouTubeChannels(tokenData.access_token);

              if (!channels || channels.length === 0) {
                return new Response(
                  `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
                    <h2 style="color:#b91c1c">No YouTube Channel Found</h2>
                    <p style="color:#374151">No YouTube channel was found under this Google account. Please create or verify your channel on YouTube first.</p>
                    <p><a href="/youtube" style="color:#2563eb;text-decoration:underline">Back to YouTube Automation</a></p>
                  </body></html>`,
                  { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                );
              }

              const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();
              for (const ch of channels) {
                await upsertYoutubeChannel({
                  workspace_id: statePayload.workspaceId,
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

              const targetUrl = statePayload.redirectTo || '/youtube';
              const separator = targetUrl.includes('?') ? '&' : '?';
              return new Response(null, {
                status: 302,
                headers: { location: `${targetUrl}${separator}connected=true` },
              });
            } catch (youtubeErr: unknown) {
              console.error('[auth/v1/callback] YouTube connection error:', youtubeErr);
              const msg = youtubeErr instanceof Error ? youtubeErr.message : 'Failed to connect YouTube channel';
              return new Response(
                `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
                  <h2 style="color:#b91c1c">YouTube Connection Failed</h2>
                  <p style="color:#374151">${msg.replace(/</g, '&lt;')}</p>
                  <p><a href="/youtube" style="color:#2563eb;text-decoration:underline">Back to YouTube Automation</a></p>
                </body></html>`,
                { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
              );
            }
          }

          const { session, redirectTo, hasWorkspace } = await handleGoogleCallback(code, redirectUri);
          const finalDestination = redirectTo || targetRedirect || '/dashboard';

          // Return auto-login HTML page that sets localStorage and redirects
          const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Signing in to Orbit...</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; background: #fafafa; }
    .loader { width: 32px; height: 32px; border: 3px solid #e5e7eb; border-top-color: #2563eb; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div style="text-align: center;">
    <div class="loader"></div>
    <h2 style="margin: 0 0 8px; font-size: 18px; color: #111827;">Completing sign in...</h2>
    <p style="margin: 0; font-size: 14px; color: #6b7280;">Redirecting to your Orbit workspace.</p>
  </div>
  <script>
    try {
      const session = ${JSON.stringify(session)};
      localStorage.setItem('orbit_token', session.access_token);
      localStorage.setItem('orbit_session', JSON.stringify(session));
      if (${Boolean(hasWorkspace)}) {
        localStorage.setItem('orbit:has_ws:' + session.user.id, 'true');
      }
      // Dispatch storage event for active tabs
      window.dispatchEvent(new Event('storage'));
    } catch (e) {
      console.error('Failed to store session in localStorage', e);
    }
    window.location.replace('${finalDestination}');
  </script>
</body>
</html>`;

          return new Response(html, {
            status: 200,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Set-Cookie': `orbit_token=${session.access_token}; Path=/; Max-Age=2592000; SameSite=Lax; Secure`,
            },
          });
        } catch (err: any) {
          console.error('[auth/v1/callback] Error:', err);
          return new Response(
            `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
              <h2>Authentication Failed</h2>
              <p style="color:#b91c1c">${(err?.message || 'Google sign-in could not be completed').replace(/</g, '&lt;')}</p>
              <p><a href="/auth">Back to Sign In</a></p>
            </body></html>`,
            { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      },
    },
  },
});
