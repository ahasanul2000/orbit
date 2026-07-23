import { createFileRoute } from "@tanstack/react-router";

/**
 * SSLCommerz IPN (Instant Payment Notification) receiver.
 * URL: /api/public/webhooks/sslcommerz/ipn
 *
 * SSLCommerz posts form-urlencoded body. We validate with their
 * validator API using val_id + store credentials, then mark session
 * paid, create invoice, and upgrade the workspace plan.
 */

export const Route = createFileRoute("/api/public/webhooks/sslcommerz/ipn")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const storeId = process.env.SSLCOMMERZ_STORE_ID;
        const storePass = process.env.SSLCOMMERZ_STORE_PASSWORD;
        const isLive = (process.env.SSLCOMMERZ_MODE ?? "sandbox") === "live";
        if (!storeId || !storePass) {
          return new Response("Gateway not configured", { status: 500 });
        }

        const raw = await request.text();
        const params = new URLSearchParams(raw);
        const payload: Record<string, string> = {};
        params.forEach((v, k) => (payload[k] = v));

        const tranId = payload.tran_id;
        const valId = payload.val_id;
        const status = payload.status;
        if (!tranId || !status) {
          return new Response("Missing fields", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: session } = await supabaseAdmin
          .from("payment_sessions")
          .select("*")
          .eq("tran_id", tranId)
          .maybeSingle();

        if (!session) return new Response("Unknown transaction", { status: 404 });

        // Validate with SSLCommerz — do NOT trust the raw POST alone
        let validated = false;
        let validatorPayload: Record<string, unknown> = {};
        if (valId && status === "VALID") {
          const host = isLive ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com";
          const url = new URL(`${host}/validator/api/validationserverAPI.php`);
          url.searchParams.set("val_id", valId);
          url.searchParams.set("store_id", storeId);
          url.searchParams.set("store_passwd", storePass);
          url.searchParams.set("format", "json");
          const res = await fetch(url.toString());
          validatorPayload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          const vstatus = String(validatorPayload.status ?? "");
          const vamount = Number(validatorPayload.amount ?? 0);
          const expected = session.amount_cents / 100;
          validated =
            (vstatus === "VALID" || vstatus === "VALIDATED") &&
            String(validatorPayload.tran_id ?? "") === tranId &&
            Math.abs(vamount - expected) < 0.01;
        }

        const finalStatus =
          status === "VALID" && validated
            ? "paid"
            : status === "FAILED"
              ? "failed"
              : status === "CANCELLED"
                ? "canceled"
                : "invalid";

        await supabaseAdmin
          .from("payment_sessions")
          .update({ status: finalStatus, raw_response: { ipn: payload, validator: validatorPayload } as never })
          .eq("id", session.id);

        if (finalStatus === "paid") {
          // Create invoice
          const { data: seq } = await supabaseAdmin.rpc("nextval" as never, {} as never).single().then(
            () => ({ data: null }),
            () => ({ data: null }),
          );
          void seq;
          // Simpler: use timestamp-based number
          const number = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${tranId.slice(-6).toUpperCase()}`;

          await supabaseAdmin.from("invoices").insert({
            workspace_id: session.workspace_id,
            session_id: session.id,
            number,
            gateway: "sslcommerz",
            gateway_tran_id: tranId,
            gateway_bank_tran_id: payload.bank_tran_id ?? null,
            amount_cents: session.amount_cents,
            currency: session.currency,
            status: "paid",
            plan_code: session.plan_code,
            billing_interval: session.billing_interval,
            card_type: payload.card_type ?? null,
            card_issuer: payload.card_issuer ?? null,
            paid_at: new Date().toISOString(),
            raw_payload: payload,
          });

          // Upgrade workspace plan via existing RPC
          await supabaseAdmin.rpc("admin_set_workspace_plan", {
            _workspace_id: session.workspace_id,
            _plan_code: session.plan_code,
            _interval: session.billing_interval,
            _status: "active",
          });

          await supabaseAdmin
            .from("subscriptions")
            .update({
              provider: "sslcommerz",
              provider_subscription_id: tranId,
            })
            .eq("workspace_id", session.workspace_id);
        }

        return new Response("OK", { status: 200 });
      },
    },
  },
});
