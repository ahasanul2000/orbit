import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const payloadSchema = z.record(z.string(), z.unknown());

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/**
 * Public inbound trigger endpoint. Any external system can POST here to fire an automation.
 *
 * If the webhook was created with a secret, the caller MUST send:
 *   x-orbit-timestamp: <unix seconds>
 *   x-orbit-signature: sha256=<hex hmac of `${timestamp}.${rawBody}` using the secret>
 *
 * Timestamps older than 5 minutes are rejected to prevent replay.
 */
export const Route = createFileRoute("/api/public/webhooks/automation/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) =>
        jsonResponse({ ok: true, slug: params.slug, method: "POST to trigger" }),
      POST: async ({ params, request }) => {
        const started = Date.now();
        const rawBody = await request.text();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: hook, error } = await supabaseAdmin
          .from("automation_webhooks")
          .select("*, automations(status)")
          .eq("slug", params.slug)
          .maybeSingle();

        if (error || !hook) return jsonResponse({ error: "not_found" }, 404);
        if (!hook.is_active) return jsonResponse({ error: "webhook_disabled" }, 403);

        // Signature verification when a secret exists
        let signatureValid = true;
        if (hook.secret) {
          const sigHeader = request.headers.get("x-orbit-signature") ?? "";
          const tsHeader = request.headers.get("x-orbit-timestamp") ?? "";
          const ts = Number(tsHeader);
          if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) {
            signatureValid = false;
          } else {
            const expected =
              "sha256=" +
              createHmac("sha256", hook.secret).update(`${tsHeader}.${rawBody}`).digest("hex");
            try {
              const a = Buffer.from(sigHeader);
              const b = Buffer.from(expected);
              signatureValid = a.length === b.length && timingSafeEqual(a, b);
            } catch {
              signatureValid = false;
            }
          }
          if (!signatureValid) {
            await supabaseAdmin.from("webhook_deliveries").insert({
              workspace_id: hook.workspace_id,
              automation_id: hook.automation_id,
              webhook_id: hook.id,
              direction: "inbound",
              status: "failed",
              signature_valid: false,
              duration_ms: Date.now() - started,
              request_preview: rawBody.slice(0, 2000),
              error: "Invalid signature or stale timestamp",
            });
            return jsonResponse({ error: "invalid_signature" }, 401);
          }
        }

        // Parse payload (JSON preferred, but allow empty body)
        let payload: Record<string, unknown> = {};
        if (rawBody) {
          try {
            const parsed = JSON.parse(rawBody);
            payload = payloadSchema.parse(parsed);
          } catch {
            payload = { raw: rawBody.slice(0, 4000) };
          }
        }

        // Record a run
        const { data: run } = await supabaseAdmin
          .from("automation_runs")
          .insert({
            workspace_id: hook.workspace_id,
            automation_id: hook.automation_id,
            status: "success",
            trigger_source: "webhook",
            duration_ms: Date.now() - started,
            context: payload as never,
          })
          .select("*")
          .single();

        // Bump counters
        const { data: cur } = await supabaseAdmin
          .from("automations")
          .select("runs")
          .eq("id", hook.automation_id)
          .single();
        await supabaseAdmin
          .from("automations")
          .update({ runs: (cur?.runs ?? 0) + 1, last_run_at: new Date().toISOString() })
          .eq("id", hook.automation_id);

        await supabaseAdmin
          .from("automation_webhooks")
          .update({ last_triggered_at: new Date().toISOString() })
          .eq("id", hook.id);

        await supabaseAdmin.from("webhook_deliveries").insert({
          workspace_id: hook.workspace_id,
          automation_id: hook.automation_id,
          webhook_id: hook.id,
          direction: "inbound",
          status: "success",
          signature_valid: signatureValid,
          duration_ms: Date.now() - started,
          request_preview: rawBody.slice(0, 2000),
        });

        return jsonResponse({ ok: true, run_id: run?.id ?? null });
      },
    },
  },
});
