import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const initInput = z.object({
  workspaceId: z.string().uuid(),
  planCode: z.enum(["starter", "professional", "business"]),
  interval: z.enum(["monthly", "yearly"]).default("monthly"),
  customerName: z.string().min(1).max(120),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(4).max(30),
});

const HOSTS = {
  sandbox: "https://sandbox.sslcommerz.com",
  live: "https://securepay.sslcommerz.com",
};

/** Initiate an SSLCommerz checkout session and return the gateway redirect URL. */
export const initiateSslczCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => initInput.parse(input))
  .handler(async ({ data, context }) => {
    const storeId = process.env.SSLCOMMERZ_STORE_ID;
    const storePass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    const mode = (process.env.SSLCOMMERZ_MODE ?? "sandbox") as "sandbox" | "live";
    const baseUrl = process.env.APP_URL ?? process.env.SUPABASE_URL?.replace(".supabase.co", ".lovable.app");
    if (!storeId || !storePass) throw new Error("SSLCommerz is not configured. Add SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD.");
    if (!baseUrl) throw new Error("APP_URL not set");

    // Membership check via RLS-scoped client
    const { data: mem } = await context.supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!mem || !["owner", "admin"].includes(mem.role))
      throw new Error("Only owners or admins can start a checkout");

    // Look up plan price
    const { data: plan, error: planErr } = await context.supabase
      .from("plans")
      .select("code, name, price_monthly_cents, price_yearly_cents, currency")
      .eq("code", data.planCode)
      .maybeSingle();
    if (planErr || !plan) throw new Error("Plan not found");
    const priceCents = data.interval === "yearly" ? plan.price_yearly_cents : plan.price_monthly_cents;
    if (!priceCents || priceCents <= 0) throw new Error("Plan has no price");

    const tranId = `orbit_${data.workspaceId.slice(0, 8)}_${Date.now()}`;
    const currency = (plan as { currency?: string }).currency ?? "BDT";

    // Insert session row FIRST via service role
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: insErr } = await supabaseAdmin.from("payment_sessions").insert({
      workspace_id: data.workspaceId,
      user_id: context.userId,
      gateway: "sslcommerz",
      tran_id: tranId,
      plan_code: data.planCode,
      billing_interval: data.interval,
      amount_cents: priceCents,
      currency,
      status: "pending",
    });
    if (insErr) throw new Error(insErr.message);

    const host = HOSTS[mode];
    const body = new URLSearchParams({
      store_id: storeId,
      store_passwd: storePass,
      total_amount: (priceCents / 100).toFixed(2),
      currency,
      tran_id: tranId,
      success_url: `${baseUrl}/billing?sslcz=success&tran=${tranId}`,
      fail_url: `${baseUrl}/billing?sslcz=fail&tran=${tranId}`,
      cancel_url: `${baseUrl}/billing?sslcz=cancel&tran=${tranId}`,
      ipn_url: `${baseUrl}/api/public/webhooks/sslcommerz/ipn`,
      cus_name: data.customerName,
      cus_email: data.customerEmail,
      cus_phone: data.customerPhone,
      cus_add1: "N/A",
      cus_city: "N/A",
      cus_country: "Bangladesh",
      shipping_method: "NO",
      product_name: `${plan.name} — ${data.interval}`,
      product_category: "SaaS Subscription",
      product_profile: "non-physical-goods",
      num_of_item: "1",
    });

    const res = await fetch(`${host}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const json = (await res.json().catch(() => null)) as {
      status?: string;
      GatewayPageURL?: string;
      sessionkey?: string;
      failedreason?: string;
    } | null;

    if (!json || json.status !== "SUCCESS" || !json.GatewayPageURL) {
      await supabaseAdmin
        .from("payment_sessions")
        .update({ status: "failed", raw_response: json ?? {} })
        .eq("tran_id", tranId);
      throw new Error(json?.failedreason ?? "Failed to create SSLCommerz session");
    }

    await supabaseAdmin
      .from("payment_sessions")
      .update({
        gateway_session_key: json.sessionkey ?? null,
        gateway_url: json.GatewayPageURL,
        raw_response: json,
      })
      .eq("tran_id", tranId);

    return { gatewayUrl: json.GatewayPageURL, tranId };
  });

/** List invoices for a workspace. */
export const listWorkspaceInvoices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("invoices")
      .select("id, number, amount_cents, currency, status, plan_code, billing_interval, gateway, gateway_tran_id, paid_at, created_at, hosted_invoice_url")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Check payment status by tran_id (used by success redirect). */
export const getPaymentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ tranId: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("payment_sessions")
      .select("tran_id, status, plan_code, billing_interval, amount_cents, currency")
      .eq("tran_id", data.tranId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });
