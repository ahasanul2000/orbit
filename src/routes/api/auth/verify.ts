import { createFileRoute } from '@tanstack/react-router';
import { verifyEmailToken } from '@/lib/auth.server';

export const Route = createFileRoute('/api/auth/verify')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const token = url.searchParams.get('token');

          if (!token) {
            return new Response('Missing verification token', { status: 400 });
          }

          const result = await verifyEmailToken(token);

          if (!result.success || !result.session) {
            // Redirect to auth page with error
            return new Response(null, {
              status: 302,
              headers: {
                Location: `/auth?error=${encodeURIComponent(result.error || 'Verification failed')}`,
              },
            });
          }

          // Successfully verified! Auto-login and redirect to dashboard
          const session = result.session;
          const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Verifying and Signing in...</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; background: #fafafa; }
    .loader { width: 32px; height: 32px; border: 3px solid #e5e7eb; border-top-color: #2563eb; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div style="text-align: center;">
    <div class="loader"></div>
    <h2 style="margin: 0 0 8px; font-size: 18px; color: #111827;">Email confirmed! Signing you in...</h2>
    <p style="margin: 0; font-size: 14px; color: #6b7280;">Redirecting to your Orbit workspace.</p>
  </div>
  <script>
    try {
      const session = ${JSON.stringify(session)};
      localStorage.setItem('orbit_token', session.access_token);
      localStorage.setItem('orbit_session', JSON.stringify(session));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {
      console.error('Failed to store session in localStorage', e);
    }
    window.location.replace('/dashboard');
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
          return new Response(null, {
            status: 302,
            headers: {
              Location: `/auth?error=${encodeURIComponent(err?.message || 'Verification error')}`,
            },
          });
        }
      },
    },
  },
});
