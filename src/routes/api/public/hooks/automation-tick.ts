import { createFileRoute } from "@tanstack/react-router";

/**
 * pg_cron hits this every minute. Pulls due `automation_queue` entries and
 * resumes them. Auth: Supabase anon `apikey` header.
 */
export const Route = createFileRoute("/api/public/hooks/automation-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey") ?? request.headers.get("authorization")?.replace("Bearer ", "");
        const expectedKey = process.env.ORBIT_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!apikey || (expectedKey && apikey !== expectedKey)) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { processDueQueue } = await import("@/lib/automation-dispatcher.server");
        const result = await processDueQueue(25);
        return Response.json({ ok: true, ...result, at: new Date().toISOString() });
      },
      GET: async () => Response.json({ ok: true, hint: "POST with apikey to tick" }),
    },
  },
});
