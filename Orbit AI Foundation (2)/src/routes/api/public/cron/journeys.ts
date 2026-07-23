import { createFileRoute } from "@tanstack/react-router";

/** Cron: advance due journey enrollments. Called every minute by pg_cron. */
export const Route = createFileRoute("/api/public/cron/journeys")({
  server: {
    handlers: {
      POST: async () => {
        const { processDueEnrollments } = await import("@/lib/journeys.server");
        try {
          // Sync segment-triggered journeys before advancing steps
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: syncRows } = await supabaseAdmin.rpc("sync_segment_journeys", {
            _limit_journeys: 20,
          } as never);
          const r = await processDueEnrollments(50);
          const segEnrolled = (syncRows ?? []).reduce(
            (a: number, x: { enrolled: number }) => a + (x?.enrolled ?? 0),
            0,
          );
          return new Response(JSON.stringify({ ok: true, segmentEnrolled: segEnrolled, ...r }), {
            headers: { "content-type": "application/json" },
          });
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: (e as Error).message }), {
            status: 500, headers: { "content-type": "application/json" },
          });
        }
      },
      GET: async () => new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json" },
      }),
    },
  },
});
