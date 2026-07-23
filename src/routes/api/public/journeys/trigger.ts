import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";

/**
 * Public API for triggered journey enrollment.
 *
 * External callers POST here with an HMAC-signed body. This lets any app/webhook
 * enroll a contact into a journey by event.
 *
 * Body: { workspaceId, journeyId, email, contactId?, metadata? }
 * Headers: x-signature = hex(HMAC-SHA256(rawBody, secret))
 *   Secret: platform_settings key "journey_trigger_secret" for the workspace's platform.
 */
const bodySchema = z.object({
  workspaceId: z.string().uuid(),
  journeyId: z.string().uuid(),
  email: z.string().email(),
  contactId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const Route = createFileRoute("/api/public/journeys/trigger")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const signature = request.headers.get("x-signature") ?? "";
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: secretRow } = await supabaseAdmin
          .from("platform_settings").select("value").eq("key", "journey_trigger_secret").maybeSingle();
        const secret = (secretRow?.value as { value?: string } | null)?.value;
        if (!secret) return new Response("Trigger not configured", { status: 503 });

        const expected = createHmac("sha256", secret).update(raw).digest("hex");
        const a = Buffer.from(signature);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let parsed;
        try { parsed = bodySchema.parse(JSON.parse(raw)); }
        catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: 400 }); }

        const { data: id, error } = await supabaseAdmin.rpc("enroll_in_journey", {
          _workspace_id: parsed.workspaceId,
          _journey_id: parsed.journeyId,
          _email: parsed.email,
          _contact_id: parsed.contactId ?? undefined,
          _metadata: parsed.metadata ?? {},
        } as never);
        if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
        return new Response(JSON.stringify({ ok: true, enrollment_id: id }), {
          headers: { "content-type": "application/json" },
        });
      },
    },
  },
});
