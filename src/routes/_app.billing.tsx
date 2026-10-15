import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, CreditCard, Download, Loader2, Zap } from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { UsageMeter } from "@/components/orbit/usage-meter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOrbit } from "@/lib/orbit-context";
import { changePlan } from "@/lib/billing.functions";
import { initiateSslczCheckout, listWorkspaceInvoices } from "@/lib/sslcommerz.functions";
import { usePlans, usePlanSnapshot, useLimits } from "@/hooks/use-billing";

type SslczResult = "success" | "fail" | "cancel";

export const Route = createFileRoute("/_app/billing")({
  head: () => ({ meta: [{ title: "Billing — Orbit Chatbot" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    sslcz: (s.sslcz as SslczResult | undefined) ?? undefined,
    tran: (s.tran as string | undefined) ?? undefined,
  }),
  component: BillingPage,
});

function BillingPage() {
  const { workspace, role, profile } = useOrbit();
  const qc = useQueryClient();
  const plans = usePlans();
  const snap = usePlanSnapshot();
  const limits = useLimits();
  const search = useSearch({ from: "/_app/billing" });
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [confirmPlan, setConfirmPlan] = useState<string | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const canManage = role === "owner" || role === "admin";

  useEffect(() => {
    if (profile) {
      setForm((f) => ({
        name: f.name || profile.full_name || "",
        email: f.email || profile.email || "",
        phone: f.phone,
      }));
    }
  }, [profile]);

  // Handle gateway return
  useEffect(() => {
    if (!search.sslcz) return;
    if (search.sslcz === "success") toast.success("Payment received — your plan will activate shortly");
    if (search.sslcz === "fail") toast.error("Payment failed. Please try again");
    if (search.sslcz === "cancel") toast("Checkout cancelled");
    qc.invalidateQueries({ queryKey: ["billing"] });
    qc.invalidateQueries({ queryKey: ["invoices"] });
  }, [search.sslcz, qc]);

  const changeFn = useServerFn(changePlan);
  const changeMutation = useMutation({
    mutationFn: async (planCode: string) =>
      changeFn({ data: { workspaceId: workspace!.id, planCode: planCode as never, interval } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["billing"] });
      toast.success("Plan updated");
      setConfirmPlan(null);
    },
    onError: (e: Error) => {
      toast.error(e?.message ?? "Failed to update plan");
      setConfirmPlan(null);
    },
  });

  const initFn = useServerFn(initiateSslczCheckout);
  const checkoutMutation = useMutation({
    mutationFn: async () =>
      initFn({
        data: {
          workspaceId: workspace!.id,
          planCode: checkoutPlan as "starter" | "professional" | "business",
          interval,
          customerName: form.name,
          customerEmail: form.email,
          customerPhone: form.phone,
        },
      }),
    onSuccess: (res) => {
      window.location.href = res.gatewayUrl;
    },
    onError: (e: Error) => toast.error(e?.message ?? "Failed to start checkout"),
  });

  const invoicesFn = useServerFn(listWorkspaceInvoices);
  const invoices = useQuery({
    queryKey: ["invoices", workspace?.id],
    queryFn: () => invoicesFn({ data: { workspaceId: workspace!.id } }),
    enabled: !!workspace?.id,
  });

  const activeCode = snap.data?.plan_code ?? workspace?.plan;
  const status = snap.data?.status ?? "active";
  const periodEnd = snap.data?.current_period_end
    ? new Date(snap.data.current_period_end).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "—";
  const trialEnd = snap.data?.trial_ends_at
    ? new Date(snap.data.trial_ends_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : null;

  const isPaidPlan = activeCode !== "free" && activeCode !== "trial";
  const isPeriodActive = snap.data?.current_period_end
    ? new Date(snap.data.current_period_end).getTime() > Date.now()
    : false;
  const hasActivePaidPlan = isPaidPlan && status === "active" && isPeriodActive;
  const hasUsedTrial = Boolean((snap.data as any)?.has_used_trial || snap.data?.trial_ends_at || activeCode === "trial");

  const openCheckout = (code: string) => {
    if (code === "trial" && hasUsedTrial) {
      toast.error(
        "You have already used the 14-day free trial on this workspace. Reclaiming the free trial is not permitted."
      );
      return;
    }
    if ((code === "free" || code === "trial") && hasActivePaidPlan) {
      toast.error(
        `Your ${snap.data?.plan_name ?? activeCode} plan is active until ${periodEnd}. Manual downgrade is disabled while active; it will automatically downgrade upon expiry.`
      );
      return;
    }
    if (code === "free" || code === "trial" || code === "enterprise") {
      setConfirmPlan(code);
    } else {
      setCheckoutPlan(code);
    }
  };

  return (
    <PageShell title="Billing" description="Plan, invoices, payment methods and usage.">
      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              Current plan
              <Badge variant={status === "trialing" ? "secondary" : status === "past_due" ? "destructive" : "outline"} className="capitalize">
                {status}
              </Badge>
            </div>
            <div className="mt-1 text-2xl font-semibold capitalize">{snap.data?.plan_name ?? activeCode ?? "Free"}</div>
            <div className="text-xs text-muted-foreground">
              {status === "trialing" && trialEnd ? `Trial ends ${trialEnd}` : `Renews on ${periodEnd}`}
              {snap.data?.cancel_at_period_end && " · Will cancel"}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" disabled>Manage payment</Button>
            <Button className="gap-1.5" disabled={!canManage} onClick={() => openCheckout("professional")}>
              <Zap className="h-4 w-4" /> Upgrade
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {limits.isLoading
            ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />)
            : limits.data.slice(0, 6).map((l) => <UsageMeter key={l.metric} state={l} />)}
        </div>
      </Card>

      <div className="mt-8 flex items-end justify-between">
        <h2 className="text-sm font-semibold">Plans</h2>
        <Tabs value={interval} onValueChange={(v) => setInterval(v as "monthly" | "yearly")}>
          <TabsList>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="yearly">Yearly · save 15%</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        {plans.data?.map((p) => {
          const isCurrent = p.code === activeCode;
          const priceCents = interval === "yearly" ? p.price_yearly_cents : p.price_monthly_cents;
          const monthly = interval === "yearly" ? Math.round(p.price_yearly_cents / 12) : p.price_monthly_cents;
          const popular = p.code === "professional";
          const isEnterprise = p.code === "enterprise";
          const isPaid = !isEnterprise && priceCents > 0;
          const isFreeOrTrial = p.code === "free" || p.code === "trial" || priceCents === 0;
          const isDowngradeBlocked = isFreeOrTrial && hasActivePaidPlan;
          const isTrial = p.code === "trial";
          const isTrialUsed = isTrial && hasUsedTrial;

          return (
            <Card key={p.id} className={"relative flex flex-col p-5 " + (popular ? "border-primary shadow-elevated" : "")}>
              {popular && <Badge className="absolute -top-2 right-4">Popular</Badge>}
              {isTrialUsed && !isCurrent && (
                <Badge variant="secondary" className="absolute -top-2 right-4 text-[10px] bg-muted text-muted-foreground border">
                  Trial Used
                </Badge>
              )}
              <div className="text-xs uppercase text-muted-foreground">{p.description}</div>
              <div className="mt-1 text-lg font-semibold">{p.name}</div>
              <div className="mt-3">
                {isEnterprise ? (
                  <div className="text-2xl font-semibold">Custom</div>
                ) : priceCents === 0 ? (
                  <div className="text-2xl font-semibold">Free</div>
                ) : (
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-semibold">৳{monthly.toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground">/mo</span>
                    {interval === "yearly" && (
                      <span className="ml-1 text-[11px] text-muted-foreground">billed yearly</span>
                    )}
                  </div>
                )}
              </div>
              <ul className="mt-4 flex-1 space-y-2 text-xs">
                {(p.features as string[] | null)?.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 text-emerald-500" /> {f}
                  </li>
                ))}
              </ul>
              <Button
                variant={isCurrent ? "outline" : popular ? "default" : "outline"}
                className="mt-5 w-full gap-1.5"
                size="sm"
                disabled={isCurrent || !canManage || isEnterprise || isDowngradeBlocked || isTrialUsed}
                onClick={() => openCheckout(p.code)}
              >
                {isCurrent ? (
                  "Current plan"
                ) : isEnterprise ? (
                  "Contact sales"
                ) : isDowngradeBlocked ? (
                  "Active until expiry"
                ) : isTrialUsed ? (
                  "Trial already used"
                ) : isPaid ? (
                  <><CreditCard className="h-3.5 w-3.5" /> Pay with SSLCommerz</>
                ) : (
                  "Choose plan"
                )}
              </Button>
              {isDowngradeBlocked && (
                <p className="mt-2 text-center text-[11px] leading-tight text-muted-foreground">
                  Auto-downgrades on {periodEnd}
                </p>
              )}
              {isTrialUsed && !isDowngradeBlocked && !isCurrent && (
                <p className="mt-2 text-center text-[11px] leading-tight text-muted-foreground">
                  14-day trial already claimed
                </p>
              )}
            </Card>
          );
        })}
      </div>

      {!canManage && (
        <p className="mt-4 text-xs text-muted-foreground">Only workspace owners and admins can change the plan.</p>
      )}

      {/* Invoices */}
      <h2 className="mt-8 mb-3 text-sm font-semibold">Invoices</h2>
      <Card>
        {invoices.isLoading ? (
          <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>
        ) : !invoices.data?.length ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            No invoices yet. Complete a payment and invoices will appear here.
            <div className="mt-2 flex justify-center">
              <Button size="sm" variant="ghost" disabled><Download className="mr-1 h-3.5 w-3.5" /> Export all</Button>
            </div>
          </div>
        ) : (
          <div className="divide-y">
            {invoices.data.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between p-4 text-sm">
                <div>
                  <div className="font-medium">{inv.number}</div>
                  <div className="text-xs text-muted-foreground">
                    {inv.plan_code} · {inv.billing_interval} · {inv.paid_at ? new Date(inv.paid_at).toLocaleDateString() : "—"}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={inv.status === "paid" ? "outline" : "destructive"}>{inv.status}</Badge>
                  <span className="font-semibold">৳{Number(inv.amount_cents).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Confirm free/trial plan change */}
      <AlertDialog open={!!confirmPlan} onOpenChange={(o) => !o && setConfirmPlan(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch to {confirmPlan}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will change your subscription immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmPlan && changeMutation.mutate(confirmPlan)}>
              {changeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* SSLCommerz checkout dialog */}
      <Dialog open={!!checkoutPlan} onOpenChange={(o) => !o && setCheckoutPlan(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Checkout · {checkoutPlan}</DialogTitle>
            <DialogDescription>
              Enter billing details. You'll be redirected to SSLCommerz to complete payment.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="cus-name">Full name</Label>
              <Input id="cus-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="cus-email">Email</Label>
              <Input id="cus-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="cus-phone">Phone</Label>
              <Input id="cus-phone" placeholder="01XXXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckoutPlan(null)}>Cancel</Button>
            <Button
              disabled={!form.name || !form.email || !form.phone || checkoutMutation.isPending}
              onClick={() => checkoutMutation.mutate()}
            >
              {checkoutMutation.isPending ? <><Loader2 className="mr-1 h-4 w-4 animate-spin" /> Redirecting…</> : "Continue to payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
