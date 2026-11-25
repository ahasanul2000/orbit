import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertCircle, Check, CreditCard, Download, Loader2, Minus, Plus, Receipt, Sparkles, Zap } from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { UsageMeter } from "@/components/orbit/usage-meter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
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
import { usePlans, usePlanSnapshot, useLimits, useToggleWorkspaceBillingMode } from "@/hooks/use-billing";

type SslczResult = "success" | "fail" | "cancel";

export const Route = createFileRoute("/_app/billing")({
  head: () => ({ meta: [{ title: "Billing — Orbit Chatbot" }] }),
  validateSearch: (s: Record<string, unknown>): {
    sslcz?: SslczResult;
    tran?: string;
    overdue?: string;
  } => ({
    sslcz: (s.sslcz as SslczResult | undefined) ?? undefined,
    tran: (s.tran as string | undefined) ?? undefined,
    overdue: (s.overdue as string | undefined) ?? undefined,
  }),
  component: BillingPage,
});

function BillingPage() {
  const { workspace, role, profile, primaryWorkspace, isPrimaryWorkspace, setWorkspace } = useOrbit();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const plans = usePlans();
  const snap = usePlanSnapshot();
  const limits = useLimits();
  const search = useSearch({ from: "/_app/billing" });
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [confirmPlan, setConfirmPlan] = useState<string | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null);
  const [subMonths, setSubMonths] = useState<number>(1);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const canManage = role === "owner" || role === "admin";
  const toggleModeMutation = useToggleWorkspaceBillingMode();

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

  // Handle overdue alert from route guard redirect
  useEffect(() => {
    if (search.overdue) {
      toast.error(
        "Your monthly subscription bill is overdue. Please renew below to unlock Inbox, Posts, and Comments.",
        { id: "sub-overdue-toast", duration: 8000 }
      );
    }
  }, [search.overdue]);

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
          planCode: checkoutPlan!,
          interval: checkoutPlan === "special_sub_onetime" ? "one_time" : interval,
          customerName: form.name,
          customerEmail: form.email,
          customerPhone: form.phone,
          months: checkoutPlan === "special_sub_monthly" ? subMonths : 1,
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

  const isSubMode = snap.data?.active_billing_mode === "subscription";
  const hasPurchasedSub = Boolean(snap.data?.has_purchased_sub_system);
  const isSubValid = snap.data?.sub_system_status === "active";
  const subPeriodEnd = snap.data?.sub_system_valid_until
    ? new Date(snap.data.sub_system_valid_until).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "—";
  const subMonthlyFee = snap.data?.sub_system_config?.monthly_fee ?? 1000;
  const subOnetimeFee = snap.data?.sub_system_config?.onetime_fee ?? 5000;
  const subSysName = snap.data?.sub_system_config?.name || "Special System License";
  const subSysDesc = snap.data?.sub_system_config?.description || "Lifetime access license with first month subscription free.";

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

  if (!isPrimaryWorkspace && primaryWorkspace) {
    return (
      <PageShell title="Billing" description="Plan, invoices, payment methods and usage.">
        <Card className="max-w-2xl p-6 space-y-5">
          <div className="flex items-start gap-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Subscription Managed by Primary Workspace
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                All subscriptions, invoices, and billing payments are centralized in your primary workspace (<strong>{primaryWorkspace.name}</strong>).
                This workspace (<strong>{workspace?.name}</strong>) is covered under your primary account subscription with zero extra fees.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t">
            <Button
              size="sm"
              onClick={() => setWorkspace(primaryWorkspace.id)}
              className="gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Manage Billing in {primaryWorkspace.name}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate({ to: "/dashboard" })}
              className="text-xs"
            >
              Go to Dashboard
            </Button>
          </div>
        </Card>
      </PageShell>
    );
  }

  return (
    <PageShell title="Billing" description="Plan, invoices, payment methods and usage.">
      {isSubMode && !isSubValid && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive shadow-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
            <div className="text-sm">
              <span className="font-semibold">Subscription Bill Overdue: </span>
              Access to Inbox, Posts, and Comments is temporarily locked. Pay the monthly renewal bill below to reactivate immediately.
            </div>
          </div>
          <Button
            size="sm"
            variant="destructive"
            className="shrink-0 font-medium"
            onClick={() => {
              const el = document.getElementById("monthly-bill-card");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            Pay Now
          </Button>
        </div>
      )}

      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              Current plan
              <Badge
                variant={isSubMode ? (isSubValid ? "default" : "destructive") : (status === "trialing" ? "secondary" : status === "past_due" ? "destructive" : "outline")}
                className="capitalize"
              >
                {isSubMode ? (isSubValid ? "Active" : "Overdue") : status}
              </Badge>
              {hasPurchasedSub && (
                <Badge variant={isSubMode ? "default" : "secondary"} className="text-[10px]">
                  {isSubMode ? "Subscription Mode" : "Plan Mode"}
                </Badge>
              )}
            </div>
            <div className="mt-1 text-2xl font-semibold capitalize">
              {isSubMode ? subSysName : (snap.data?.plan_name ?? activeCode ?? "Free")}
            </div>
            <div className="text-xs text-muted-foreground">
              {isSubMode
                ? `Subscription validity: ${subPeriodEnd}`
                : status === "trialing" && trialEnd ? `Trial ends ${trialEnd}` : `Renews on ${periodEnd}`}
              {!isSubMode && snap.data?.cancel_at_period_end && " · Will cancel"}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Lifetime Switch Toggle - ONLY visible for workspaces that have purchased the one-time subscription */}
            {hasPurchasedSub && (
              <div className="flex items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-1.5 shadow-2xs">
                <span
                  onClick={() => {
                    if (canManage && isSubMode && !toggleModeMutation.isPending) {
                      toggleModeMutation.mutate(
                        { workspaceId: workspace!.id, mode: "plan" },
                        {
                          onSuccess: () => {
                            qc.invalidateQueries({ queryKey: ["billing"] });
                            toast.success("Switched to Standard Plan mode");
                          },
                          onError: (e) => toast.error(e.message),
                        }
                      );
                    }
                  }}
                  className={cn("text-xs cursor-pointer font-medium transition-colors", !isSubMode ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  Plan Mode
                </span>
                <Switch
                  checked={isSubMode}
                  onCheckedChange={(checked) => {
                    toggleModeMutation.mutate(
                      { workspaceId: workspace!.id, mode: checked ? "subscription" : "plan" },
                      {
                        onSuccess: () => {
                          qc.invalidateQueries({ queryKey: ["billing"] });
                          toast.success(`Switched to ${checked ? "Subscription" : "Standard Plan"} mode`);
                        },
                        onError: (e) => toast.error(e.message),
                      }
                    );
                  }}
                  disabled={toggleModeMutation.isPending || !canManage}
                />
                <span
                  onClick={() => {
                    if (canManage && !isSubMode && !toggleModeMutation.isPending) {
                      toggleModeMutation.mutate(
                        { workspaceId: workspace!.id, mode: "subscription" },
                        {
                          onSuccess: () => {
                            qc.invalidateQueries({ queryKey: ["billing"] });
                            toast.success("Switched to Subscription mode");
                          },
                          onError: (e) => toast.error(e.message),
                        }
                      );
                    }
                  }}
                  className={cn("text-xs cursor-pointer font-medium flex items-center gap-1 transition-colors", isSubMode ? "font-bold text-primary" : "text-muted-foreground hover:text-foreground")}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Subscription Mode
                </span>
              </div>
            )}

            <Button variant="outline" disabled>Manage payment</Button>
            <Button className="gap-1.5" disabled={!canManage} onClick={() => openCheckout("professional")}>
              <Zap className="h-4 w-4" /> Upgrade
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {limits.isLoading
            ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />)
            : limits.data.slice(0, 6).map((l: any) => <UsageMeter key={l.metric} state={l} />)}
        </div>
      </Card>

      {/* Monthly Subscription Bill Card (Only for workspaces with subscription license) */}
      {hasPurchasedSub && (
        <Card id="monthly-bill-card" className={cn(
          "mt-4 p-5 border transition-all scroll-mt-20",
          !isSubValid && isSubMode ? "border-destructive/60 bg-destructive/5" : "border-primary/30 bg-card/60"
        )}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold">Monthly Subscription Bill</span>
                <Badge variant={isSubValid ? "outline" : "destructive"} className="text-xs">
                  {isSubValid ? `Valid until ${subPeriodEnd}` : "Overdue · Access Locked"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Monthly fee: ৳{subMonthlyFee.toLocaleString()} BDT. Choose the number of months to pay and extend validity.
              </p>
              {!isSubValid && isSubMode && (
                <p className="text-xs font-medium text-destructive">
                  ⚠️ Your monthly subscription bill is overdue. Inbox, Posts, and Comments are currently locked. Pay below to instantly reactivate.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-lg border bg-background p-1 shadow-2xs">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  disabled={subMonths <= 1}
                  onClick={() => setSubMonths((m) => Math.max(1, m - 1))}
                >
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <span className="w-20 text-center text-xs font-semibold select-none">
                  {subMonths} {subMonths === 1 ? "Month" : "Months"}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => setSubMonths((m) => m + 1)}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>

              <Button
                className="gap-1.5 font-semibold"
                disabled={!canManage}
                onClick={() => setCheckoutPlan("special_sub_monthly")}
              >
                <CreditCard className="h-4 w-4" />
                Pay ৳{(subMonthlyFee * subMonths).toLocaleString()} BDT
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Special Subscription Package Offer (When publicly listed and workspace has not purchased yet) */}
      {!hasPurchasedSub && snap.data?.sub_system_config?.enabled && (
        <Card className="mt-4 p-5 border-2 border-primary/50 bg-gradient-to-r from-primary/10 via-card to-card">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Badge className="bg-primary text-primary-foreground font-semibold text-xs">
                  <Sparkles className="mr-1 h-3.5 w-3.5" /> Special Subscription Package
                </Badge>
                <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-medium">
                  Includes 1st Month Free
                </Badge>
              </div>
              <div className="text-lg font-bold text-foreground">
                {subSysName}
              </div>
              <p className="text-xs text-muted-foreground max-w-xl">
                {subSysDesc} One-time access fee is ৳{subOnetimeFee.toLocaleString()} BDT (includes your first month free), then ৳{subMonthlyFee.toLocaleString()} BDT / month thereafter.
              </p>
              <div className="flex items-center gap-4 text-xs font-medium pt-1">
                <span>One-time setup: <strong>৳{subOnetimeFee.toLocaleString()} BDT</strong></span>
                <span>Monthly thereafter: <strong>৳{subMonthlyFee.toLocaleString()} BDT</strong></span>
              </div>
            </div>

            <Button
              size="lg"
              className="gap-2 font-semibold shrink-0"
              disabled={!canManage}
              onClick={() => setCheckoutPlan("special_sub_onetime")}
            >
              <Zap className="h-4 w-4" />
              Get Special License (৳{subOnetimeFee.toLocaleString()})
            </Button>
          </div>
        </Card>
      )}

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
        {plans.data?.map((p: any) => {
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
                {(p.features as string[] | null)?.map((f: string) => (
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
            {invoices.data.map((inv: any) => (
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
            <DialogTitle>
              {checkoutPlan === "special_sub_onetime"
                ? `Checkout · ${subSysName}`
                : checkoutPlan === "special_sub_monthly"
                ? `Checkout · S. Bills (${subMonths} Month${subMonths > 1 ? "s" : ""})`
                : `Checkout · ${checkoutPlan}`}
            </DialogTitle>
            <DialogDescription>
              {checkoutPlan === "special_sub_onetime"
                ? `One-time setup fee: ৳${subOnetimeFee.toLocaleString()} BDT (Includes 1st month free). You'll be redirected to SSLCommerz to complete payment.`
                : checkoutPlan === "special_sub_monthly"
                ? `Total for ${subMonths} month${subMonths > 1 ? "s" : ""}: ৳${(subMonthlyFee * subMonths).toLocaleString()} BDT. You'll be redirected to SSLCommerz to complete payment.`
                : "Enter billing details. You'll be redirected to SSLCommerz to complete payment."}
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
