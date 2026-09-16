import { createFileRoute } from '@tanstack/react-router';
import { getGoogleAuthUrl } from '@/lib/google-oauth.server';

export const Route = createFileRoute('/api/public/oauth/google/start')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const redirectTo = url.searchParams.get('redirect_to') || undefined;
          const authUrl = await getGoogleAuthUrl({ redirectTo });

          return new Response(null, {
            status: 302,
            headers: {
              Location: authUrl,
            },
          });
        } catch (err: any) {
          console.error('[oauth/google/start] Error:', err);
          return new Response(
            `<!doctype html><html><body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
              <h2>Google Sign-in Configuration Error</h2>
              <p style="color:#b91c1c">${(err?.message || 'Failed to initialize Google sign-in').replace(/</g, '&lt;')}</p>
              <p><a href="/auth">Back to Sign In</a></p>
            </body></html>`,
            {
              status: 400,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          );
        }
      },
    },
  },
});
