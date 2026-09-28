import { createFileRoute } from "@tanstack/react-router";

/**
 * [AI-POSTS · Ahasanul] Cron endpoint — call every minute, like the campaigns
 * and journeys crons. Publishes approved AI posts whose time has come. Safe to
 * call twice at once: posts are claimed with SKIP LOCKED.
 */
export const Route = createFileRoute("/api/public/cron/ai-posts")({
  server: {
    handlers: {
      POST: async () => {
        const { runDuePosts } = await import("@/features/ai-posts/publish.server");
        try {
          const result = await runDuePosts();
          return new Response(JSON.stringify({ ok: true, ...result }), {
            headers: { "content-type": "application/json" },
          });
        } catch (e) {
          console.error("cron ai-posts failed", (e as Error).message);
          return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500 });
        }
      },
      GET: async () =>
        new Response(JSON.stringify({ ok: true }), {
          headers: { "content-type": "application/json" },
        }),
    },
  },
});
