import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron endpoint — invoked by pg_cron every minute.
 * Finds campaigns with status='scheduled' whose scheduled_for <= now(),
 * marks them 'sending', and triggers the send loop.
 */
export const Route = createFileRoute("/api/public/cron/campaigns")({
  server: {
    handlers: {
      POST: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: due, error } = await supabaseAdmin
          .from("campaigns")
          .select("id, workspace_id")
          .eq("status", "scheduled")
          .lte("scheduled_for", new Date().toISOString())
          .limit(20);
        if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

        const { runCampaignSend } = await import("@/lib/campaign-send.server");
        const results: Array<{ id: string; sent: number; failed: number }> = [];
        for (const c of due ?? []) {
          try {
            const r = await runCampaignSend(c.id as string, c.workspace_id as string);
            results.push({ id: c.id as string, sent: r.sent, failed: r.failed });
          } catch (e) {
            await supabaseAdmin
              .from("campaigns")
              .update({ status: "failed" })
              .eq("id", c.id as string);
            results.push({ id: c.id as string, sent: 0, failed: -1 });
            console.error("cron campaign send failed", c.id, (e as Error).message);
          }
        }
        return new Response(JSON.stringify({ ok: true, processed: results.length, results }), {
          headers: { "content-type": "application/json" },
        });
      },
      GET: async () => new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } }),
    },
  },
});
