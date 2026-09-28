import { createFileRoute } from "@tanstack/react-router";

// [AI-POSTS · Ahasanul] Where Facebook sends the browser back after "Enable
// posting" on the AI Posts page. Separate from /api/public/oauth/meta/callback
// so the inbox connection flow is untouched. This URL must be listed under
// "Valid OAuth Redirect URIs" in the Meta app's Facebook Login settings.

function page(title: string, message: string, ok: boolean): Response {
  const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="font-family:system-ui;padding:2rem;max-width:520px;margin:auto">
    <h2>${safe(title)}</h2>
    <p style="color:${ok ? "#15803d" : "#b91c1c"}">${safe(message)}</p>
    <p><a href="/posts">Back to AI Posts</a></p>
    ${ok ? `<script>setTimeout(function(){location.href="/posts?connected=1"},1200)</script>` : ""}
  </body></html>`;
  return new Response(html, {
    status: ok ? 200 : 400,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export const Route = createFileRoute("/api/public/oauth/meta-posting/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const err = url.searchParams.get("error_description") ?? url.searchParams.get("error");
        if (err) return page("Facebook connection cancelled", err, false);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state)
          return page(
            "Facebook connection failed",
            "Missing sign-in details. Please try again.",
            false,
          );

        try {
          const { completePostingConnect } =
            await import("@/features/ai-posts/meta-posting.server");
          const { pages } = await completePostingConnect({ code, state, origin: url.origin });
          return page(
            "Posting enabled",
            `${pages} Facebook Page${pages === 1 ? "" : "s"} connected. Taking you back…`,
            true,
          );
        } catch (e) {
          return page("Facebook connection failed", (e as Error).message, false);
        }
      },
    },
  },
});
