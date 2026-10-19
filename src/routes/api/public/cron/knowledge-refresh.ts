import { createFileRoute } from "@tanstack/react-router";

/**
 * [KNOWLEDGE-UPLOAD · Ahasanul] Cron endpoint — call once a day. Reads linked
 * knowledge sources (web pages, Google Sheets/Docs, Drive files) again. Only
 * sources older than 20 hours are refreshed, so extra calls do nothing.
 *   0 4 * * * curl -s -X POST https://orbitchatbot.com/api/public/cron/knowledge-refresh
 */
export const Route = createFileRoute("/api/public/cron/knowledge-refresh")({
  server: {
    handlers: {
      POST: async () => {
        const { refreshLinkedKnowledge } =
          await import("@/features/knowledge-import/refresh.server");
        try {
          const result = await refreshLinkedKnowledge();
          return new Response(JSON.stringify({ ok: true, ...result }), {
            headers: { "content-type": "application/json" },
          });
        } catch (e) {
          console.error("cron knowledge-refresh failed", (e as Error).message);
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
