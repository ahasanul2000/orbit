import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Open pixel & click tracker for campaign emails.
 *   /api/public/campaigns/track/o/:campaignId/:recipientId/:sig  → 1x1 gif, marks opened
 *   /api/public/campaigns/track/c/:campaignId/:recipientId/:sig?u=<url> → 302 to url, marks clicked
 *
 * `sig` is HMAC-SHA256 of `${campaignId}.${recipientId}` using APP_SIGNING_SECRET,
 * hex-encoded and truncated to 20 chars.
 */

const PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

function sign(campaignId: string, recipientId: string): string {
  const secret = process.env.APP_SIGNING_SECRET ?? "orbit-fallback-secret-change-me";
  return createHmac("sha256", secret).update(`${campaignId}.${recipientId}`).digest("hex").slice(0, 20);
}

function verify(campaignId: string, recipientId: string, sig: string): boolean {
  const expected = sign(campaignId, recipientId);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/campaigns/track/$kind/$campaignId/$recipientId/$sig")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { kind, campaignId, recipientId, sig } = params;
        if (!verify(campaignId, recipientId, sig)) {
          return new Response("Invalid signature", { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        if (kind === "o") {
          const now = new Date().toISOString();
          const { data: existing } = await supabaseAdmin
            .from("campaign_recipients")
            .select("opened_at, campaign_id")
            .eq("id", recipientId)
            .maybeSingle();
          if (existing && !existing.opened_at) {
            await supabaseAdmin.from("campaign_recipients").update({ opened_at: now }).eq("id", recipientId);
            const { data: cur } = await supabaseAdmin
              .from("campaigns")
              .select("opened_count")
              .eq("id", campaignId)
              .single();
            await supabaseAdmin
              .from("campaigns")
              .update({ opened_count: (cur?.opened_count ?? 0) + 1 })
              .eq("id", campaignId);
          }
          return new Response(PIXEL, {
            status: 200,
            headers: { "content-type": "image/gif", "cache-control": "no-store, no-cache, must-revalidate" },
          });
        }

        if (kind === "c") {
          const target = new URL(request.url).searchParams.get("u");
          if (!target) return new Response("Missing url", { status: 400 });
          const now = new Date().toISOString();
          const { data: existing } = await supabaseAdmin
            .from("campaign_recipients")
            .select("clicked_at")
            .eq("id", recipientId)
            .maybeSingle();
          if (existing && !existing.clicked_at) {
            await supabaseAdmin.from("campaign_recipients").update({ clicked_at: now }).eq("id", recipientId);
            const { data: cur } = await supabaseAdmin
              .from("campaigns")
              .select("clicked_count")
              .eq("id", campaignId)
              .single();
            await supabaseAdmin
              .from("campaigns")
              .update({ clicked_count: (cur?.clicked_count ?? 0) + 1 })
              .eq("id", campaignId);
          }
          return Response.redirect(target, 302);
        }

        return new Response("Unknown kind", { status: 400 });
      },
    },
  },
});
