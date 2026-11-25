import { createFileRoute } from "@tanstack/react-router";
import React, { useEffect, useMemo, useState } from "react";

import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAiProviderStatus, verifyAiProviderModels } from "@/lib/admin.functions";
import { formatDistanceToNowStrict, format } from "date-fns";
import {
  Activity, AlertCircle, AlertTriangle, Bell, Bot, Building2, CheckCircle2, Copy, CreditCard, Database, ExternalLink, Flag, Globe,
  LayoutDashboard, Loader2, Mail, Megaphone, MessageCircle, MoreHorizontal, Percent, Plus,
  Calculator, Plug, Power, PowerOff, Receipt, RefreshCw, Save, Search, Shield, ShieldCheck, Sparkles,
  Tag, Trash2, TrendingUp, Users, FileText, ChevronLeft, ChevronRight, Eye, Radio,
  Server, Cpu, HardDrive, Zap, Clock, ArrowDownLeft, ArrowUpRight, X, Upload, FileCode, Youtube, type LucideIcon,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useAdminAnnouncements, useAdminAuditLogs, useAdminCoupons, useAdminInvoices,
  useAdminPlans, useAdminStats, useAdminSubscriptions, useAdminUsers,
  useAdminWorkspaces, useAiCostLeaderboard, useClaimSuperAdmin, useDeleteAnnouncement,
  useDeleteCoupon, useDeleteWorkspace, useDeleteAdminUser, useDeleteWorkspaceFlag, useGrantPlatformAdmin, useCreatePlatformAdmin,
  useGrowthDaily, usePlatformAdmins, usePlatformRole, useRefundInvoice,
  useRevenueTrend, useRevokePlatformAdmin, useSetWorkspaceFlag, useSetWorkspacePlan,
  useSystemHealth, useUpdateAdminPlan, useCreateAdminPlan, useDeleteAdminPlan, useUpsertAnnouncement, useUpsertCoupon,
  useGlobalTrialDays, useUpdateGlobalTrialDays,
  useSubscriptionSystemAdminSettings, useUpdateSubscriptionSystemAdminSettings,
  useWorkspaceDetail, useWorkspaceFlags,
  usePlatformSettings, useSetPlatformSetting, useRotateMetaWebhookVerifyToken, useEmailAdminOverview, useSocialAdminOverview,
  useSaveYoutubeCredentials, useRemoveYoutubeCredentials,
  useTestEmailProvider, useRunMetaIntegrationDiagnostics, useMetaIntegrationDiagnosticsQuery,
  useSetWorkspaceStatus, useAdminWebChatWidgets,
  useAdminEmailDeliveryLogs, useToggleWorkspaceEmailMarketing,
  usePreviewAdminBroadcastAudience, useSendAdminBroadcast, useAdminBroadcasts,
  useAdminConnectedChannels, useToggleChannelSuspension, type AdminConnectedChannelRow,
} from "@/hooks/use-admin";
import { isAdminSectionValue, type AdminSectionValue } from "@/lib/admin-sections";
import { ChangePasswordCard } from "@/components/orbit/change-password-card";
import { AccountingTab } from "@/features/accounting/components/accounting-tab"; // [ACCOUNTING · Ahasanul]
import { LogIn } from "lucide-react"; // [ADMIN-WORKSPACE · Ahasanul]
import { WorkspaceAccessTab } from "@/features/admin-workspace/components/workspace-access-tab"; // [ADMIN-WORKSPACE · Ahasanul]
import { AgentDefaultsTab } from "@/features/agent-defaults/components/agent-defaults-tab"; // [AGENT-DEFAULTS · Ahasanul]
import { YouTubeIcon } from "@/components/orbit/youtube-icon";
import { useOrbit } from "@/lib/orbit-context";

export const Route = createFileRoute("/_app/admin")({
  head: () => ({ meta: [{ title: "Super Admin — Orbit Chatbot" }] }),
  validateSearch: (search: Record<string, unknown>): { section: AdminSectionValue } => {
    const raw = typeof search.section === "string" ? search.section : "overview";
    const section = isAdminSectionValue(raw) ? raw : "overview";
    return { section };
  },
  component: AdminPage,
});


function fmtMoney(amount: number) {
  return `৳${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function Spinner() {
  return (
    <div className="flex items-center justify-center p-16">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function AdminPage() {
  const { data: role, isLoading } = usePlatformRole();
  const claim = useClaimSuperAdmin();

  if (isLoading) {
    return <Spinner />;
  }

  if (!role) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <Card className="mx-auto max-w-lg p-8 text-center">
          <Shield className="mx-auto h-10 w-10 text-muted-foreground" />
          <h2 className="mt-4 text-lg font-semibold">Restricted</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This area is for platform operators. If no super admin exists yet,
            you can claim the role now — this can only happen once.
          </p>
          <Button className="mt-6" disabled={claim.isPending} onClick={() => claim.mutate()}>
            {claim.isPending ? "Claiming…" : "Claim super admin"}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
      <AdminShell />
    </div>
  );
}

type AdminSection = {
  value: AdminSectionValue;
  label: string;
  icon: LucideIcon;
  group: string;
  render: () => React.ReactElement;
};

const ADMIN_SECTIONS: AdminSection[] = [
  { value: "overview", label: "Overview", icon: LayoutDashboard, group: "Insights", render: () => <OverviewTab /> },
  { value: "revenue", label: "Revenue", icon: TrendingUp, group: "Insights", render: () => <RevenueTab /> },
  // { value: "health", label: "System health", icon: Activity, group: "Insights", render: () => <HealthTab /> },

  { value: "users", label: "Users", icon: Users, group: "Customers", render: () => <UsersTab /> },
  { value: "workspaces", label: "Users", icon: Users, group: "Customers", render: () => <UsersTab /> },
  { value: "connected-channels", label: "Connected Channels", icon: Radio, group: "Customers", render: () => <ConnectedChannelsTab /> },
  { value: "subscriptions", label: "Subscriptions", icon: RefreshCw, group: "Customers", render: () => <SubscriptionsTab /> },

  { value: "plans", label: "Plans", icon: Tag, group: "Billing", render: () => <PlansTab /> },
  { value: "billing", label: "Invoices", icon: Receipt, group: "Billing", render: () => <InvoicesTab /> },
  // { value: "coupons", label: "Coupons", icon: Percent, group: "Billing", render: () => <CouponsTab /> }, // Temporarily hidden
  // [ACCOUNTING · Ahasanul] Per-user AI cost by model; the module lives in src/features/accounting.
  { value: "accounting", label: "Accounting", icon: Calculator, group: "Billing", render: () => <AccountingTab /> },

  { value: "announcements", label: "Announcements", icon: Megaphone, group: "Platform", render: () => <AnnouncementsTab /> },
  { value: "audit", label: "Audit log", icon: Shield, group: "Platform", render: () => <AuditTab /> },
  { value: "admins", label: "Platform owners", icon: ShieldCheck, group: "Platform", render: () => <AdminsTab /> },


  { value: "auth-google", label: "Google sign-in", icon: ShieldCheck, group: "Auth", render: () => <GoogleAuthCard /> },
  { value: "auth-youtube", label: "YouTube Automation", icon: Youtube, group: "Auth", render: () => <YouTubeAuthCard /> },

  { value: "ai-providers", label: "Model API keys", icon: Bot, group: "AI", render: () => <AiProviderTab /> },
  // [AGENT-DEFAULTS · Ahasanul] What new agents start with; the module lives in src/features/agent-defaults.
  { value: "agent-defaults", label: "Agent defaults", icon: Bot, group: "AI", render: () => <AgentDefaultsTab /> },
  // [ADMIN-WORKSPACE · Ahasanul] Every workspace, its channels, and Enter workspace; the module lives in src/features/admin-workspace.
  { value: "workspace-access", label: "Workspace access", icon: LogIn, group: "AI", render: () => <WorkspaceAccessTab /> },

  { value: "social-meta", label: "Meta app config", icon: Plug, group: "Social", render: () => <SocialMetaTab /> },
  { value: "social-accounts", label: "Connected accounts", icon: ShieldCheck, group: "Social", render: () => <SocialAccountsTab /> },

  { value: "webchat", label: "Websites & Overview", icon: Globe, group: "Web chat", render: () => <WebchatOverviewTab /> },
  { value: "webchat-config", label: "Global Settings", icon: ShieldCheck, group: "Web chat", render: () => <WebchatConfigTab /> },

  { value: "email", label: "Email overview", icon: Mail, group: "Email", render: () => <EmailOverviewTab /> },
  { value: "email-broadcasts", label: "Broadcast Emails", icon: Megaphone, group: "Email", render: () => <BroadcastEmailsTab /> },
  { value: "email-logs", label: "Delivery logs", icon: FileText, group: "Email", render: () => <EmailDeliveryLogsTab /> },
  { value: "email-provider", label: "Provider config", icon: Plug, group: "Email", render: () => <EmailProviderTab /> },
  { value: "email-senders", label: "Verified senders", icon: ShieldCheck, group: "Email", render: () => <EmailSendersTab /> },
  { value: "email-suppressions", label: "Suppressions", icon: Shield, group: "Email", render: () => <EmailSuppressionsTab /> },
];

function AdminShell() {
  const { section: active } = Route.useSearch();
  const current = ADMIN_SECTIONS.find((s) => s.value === active) ?? ADMIN_SECTIONS[0];

  return (
    <div className="space-y-5">

      {/* Active section header + body */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 ring-1 ring-primary/20">
          <current.icon className="h-4 w-4 text-primary" />
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {current.group}
          </div>
          <h2 className="text-lg font-semibold tracking-tight">{current.label}</h2>
        </div>
      </div>

      <div className="min-w-0">{current.render()}</div>
    </div>
  );
}

function MiniStat({
  label, value, icon: Icon, tone = "default",
}: { label: string; value: string; icon: LucideIcon; tone?: "default" | "ok" | "bad" | "warn" }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <Icon
          className={cn(
            "h-3.5 w-3.5",
            tone === "ok" && "text-emerald-500",
            tone === "bad" && "text-red-500",
            tone === "warn" && "text-amber-500",
            tone === "default" && "text-muted-foreground",
          )}
        />
      </div>
      <div className="mt-1 text-lg font-semibold tracking-tight">{value}</div>
    </div>
  );
}




/* =============== OVERVIEW =============== */

function OverviewTab() {
  const { data, isLoading } = useAdminStats();
  const { data: growth = [] } = useGrowthDaily(30);
  if (isLoading || !data) return <Spinner />;
  const stats = [
    { label: "BDT", value: fmtMoney(data.mrr_cents), icon: TrendingUp, sub: `${fmtMoney(data.mrr_cents * 12)} Annual` },
    { label: "Workspaces", value: data.workspaces_total, icon: Building2, sub: `+${data.workspaces_new_30d} last 30d` },
    { label: "Users", value: data.users_total, icon: Users, sub: `+${data.users_new_30d} last 30d` },
    { label: "Active subs", value: data.subs_active, icon: CreditCard, sub: `${data.subs_trialing} trialing · ${data.subs_past_due} past due` },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</span>
              <s.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-2 text-2xl font-semibold">{s.value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{s.sub}</div>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 text-sm font-semibold">Growth · last 30 days</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={growth}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="day" tickFormatter={(v) => format(new Date(v), "MMM d")} tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="new_workspaces" name="Workspaces" fill="hsl(var(--primary))" />
                <Bar dataKey="new_users" name="Users" fill="hsl(var(--muted-foreground))" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="mb-3 text-sm font-semibold">Plan breakdown</div>
          <div className="space-y-2">
            {Object.entries(data.plan_breakdown ?? {}).map(([code, n]) => (
              <div key={code} className="flex items-center justify-between text-sm">
                <span className="capitalize">{code}</span>
                <Badge variant="outline">{n}</Badge>
              </div>
            ))}
            {Object.keys(data.plan_breakdown ?? {}).length === 0 && (
              <span className="text-xs text-muted-foreground">No subscriptions yet.</span>
            )}
          </div>
        </Card>
      </div>

      <div className="space-y-3 pt-2">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold tracking-tight">Social Channels Overview</h3>
        </div>
        <SocialOverviewTab />
      </div>
    </div>
  );
}

/* =============== REVENUE =============== */

function RevenueTab() {
  const { data: trend = [], isLoading } = useRevenueTrend(12);
  const { data: ai = [] } = useAiCostLeaderboard();
  if (isLoading) return <Spinner />;
  const totalCost = ai.reduce((s, r) => s + Number(r.est_cost_cents || 0), 0);
  const chartData = trend.map((r) => ({
    ...r,
    month: format(new Date(r.month), "MMM"),
    mrr: Number(r.mrr_cents),
  }));
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-1 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">BDT trend · 12 months</div>
            <div className="text-xs text-muted-foreground">BDT revenue snapshot at each month-end</div>
          </div>
        </div>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="mrr" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `৳${v}`} />
              <Tooltip formatter={(v: number) => `৳${v.toLocaleString()}`} />
              <Area type="monotone" dataKey="mrr" name="BDT" stroke="hsl(var(--primary))" fill="url(#mrr)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 text-sm font-semibold">New vs churned subs</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="new_subs" name="New" fill="hsl(142 76% 45%)" />
                <Bar dataKey="churned_subs" name="Churned" fill="hsl(0 84% 60%)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-sm font-semibold">AI cost this month</div>
            <Badge variant="outline">{fmtMoney(totalCost)} est.</Badge>
          </div>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-2">
            {ai.length === 0 && <div className="text-xs text-muted-foreground">No AI usage this month.</div>}
            {ai.map((r) => (
              <div key={r.workspace_id} className="flex items-center justify-between rounded border p-2 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{r.workspace_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {Number(r.tokens).toLocaleString()} tokens · {Number(r.messages).toLocaleString()} msgs
                  </div>
                </div>
                <div className="ml-2 text-right text-xs font-medium">{fmtMoney(Number(r.est_cost_cents))}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* =============== WORKSPACES =============== */

type WorkspaceRow = {
  id: string; name: string; slug: string; plan: string;
  owner_email: string | null; member_count: number; created_at: string;
  subscription_status: string | null;
  has_purchased_sub_system?: boolean;
  active_billing_mode?: string;
  sub_system_valid_until?: string | null;
  plan_name?: string;
};

function ChangePlanDialog({
  target, plans, onClose, onSubmit, pending,
}: {
  target: WorkspaceRow | null;
  plans: Array<{ code: string; name: string }>;
  onClose: () => void;
  onSubmit: (
    planCode: string,
    interval: "monthly" | "yearly",
    status: "active" | "trialing" | "past_due" | "canceled" | "incomplete",
    subSystemEnabled?: boolean,
    activeBillingMode?: "plan" | "subscription",
    subSystemValidUntil?: string | null,
  ) => void;
  pending: boolean;
}) {
  const [planCode, setPlanCode] = useState<string>("");
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [status, setStatus] = useState<"active" | "trialing" | "past_due" | "canceled" | "incomplete">("active");
  const [subSystemEnabled, setSubSystemEnabled] = useState<boolean>(false);
  const [activeBillingMode, setActiveBillingMode] = useState<"plan" | "subscription">("plan");
  const [validUntil, setValidUntil] = useState<string>("");

  useEffect(() => {
    if (target) {
      setPlanCode(target.plan || "free");
      setSubSystemEnabled(Boolean(target.has_purchased_sub_system));
      setActiveBillingMode((target.active_billing_mode || "plan") as "plan" | "subscription");
      if (target.sub_system_valid_until) {
        setValidUntil(new Date(target.sub_system_valid_until).toISOString().slice(0, 10));
      } else {
        const d = new Date();
        d.setMonth(d.getMonth() + 1);
        setValidUntil(d.toISOString().slice(0, 10));
      }
    }
  }, [target]);

  const addMonths = (n: number) => {
    const base = validUntil ? new Date(validUntil) : new Date();
    const curr = isNaN(base.getTime()) ? new Date() : base;
    const targetDate = curr.getTime() < Date.now() ? new Date() : curr;
    targetDate.setMonth(targetDate.getMonth() + n);
    setValidUntil(targetDate.toISOString().slice(0, 10));
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change plan · {target?.name}</DialogTitle>
          <DialogDescription>Override this workspace's subscription and license immediately.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Plan</Label>
            <Select value={planCode} onValueChange={setPlanCode}>
              <SelectTrigger><SelectValue placeholder="Select plan" /></SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.code} value={p.code}>{p.name} ({p.code})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Interval</Label>
              <Select value={interval} onValueChange={(v) => setInterval(v as "monthly" | "yearly")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="yearly">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="trialing">Trialing</SelectItem>
                  <SelectItem value="past_due">Past due</SelectItem>
                  <SelectItem value="canceled">Canceled</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Dual-Track Subscription System Controls */}
          <div className="mt-4 rounded-lg border bg-muted/30 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Special Subscription System License
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Grants lifetime access license & unlocks switch toggle in billing.
                </div>
              </div>
              <Switch
                checked={subSystemEnabled}
                onCheckedChange={setSubSystemEnabled}
              />
            </div>

            {subSystemEnabled && (
              <div className="pt-2 border-t space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Active Mode</Label>
                    <Select value={activeBillingMode} onValueChange={(v) => setActiveBillingMode(v as any)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="plan">Standard Plan Mode</SelectItem>
                        <SelectItem value="subscription">Subscription Mode</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Subscription Validity</Label>
                    <Input
                      type="date"
                      className="h-8 text-xs font-medium"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-muted-foreground mr-1">Extend:</span>
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => addMonths(1)}>
                    +1 Month
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => addMonths(3)}>
                    +3 Months
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => addMonths(12)}>
                    +1 Year
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!planCode || pending}
            onClick={() => {
              const parsedDate = validUntil ? new Date(validUntil) : null;
              const isoDate = parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
              onSubmit(
                planCode,
                interval,
                status,
                subSystemEnabled,
                activeBillingMode,
                isoDate
              );
            }}
          >
            {pending ? "Saving…" : "Apply"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WorkspaceDetailSheet({ workspaceId, onClose }: { workspaceId: string | null; onClose: () => void }) {
  const { data, isLoading } = useWorkspaceDetail(workspaceId);
  const { data: flags = [] } = useWorkspaceFlags(workspaceId);
  const setFlag = useSetWorkspaceFlag();
  const delFlag = useDeleteWorkspaceFlag();
  const [newKey, setNewKey] = useState("");
  return (
    <Sheet open={!!workspaceId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{data?.workspace?.name ?? "Workspace"}</SheetTitle>
          <SheetDescription>{data?.workspace?.slug}</SheetDescription>
        </SheetHeader>
        {isLoading && <div className="p-8"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></div>}
        {data && (
          <div className="mt-4 space-y-5 text-sm">
            <div>
              <div className="text-xs font-semibold uppercase text-muted-foreground">Owner</div>
              <div>{data.owner?.full_name ?? "—"}</div>
              <div className="text-xs text-muted-foreground">{data.owner?.email}</div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-muted-foreground">Subscription</div>
              <div className="capitalize">
                {data.plan?.name ?? "—"} · {data.subscription?.status ?? "—"} · {data.subscription?.billing_interval ?? "—"}
              </div>
              {data.subscription?.current_period_end && (
                <div className="text-xs text-muted-foreground">
                  Renews {formatDistanceToNowStrict(new Date(data.subscription.current_period_end), { addSuffix: true })}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-muted-foreground">Members ({data.members.length})</div>
              <ul className="mt-1 space-y-1">
                {data.members.map((m) => (
                  <li key={m.user_id} className="flex justify-between">
                    <span>{m.full_name ?? m.email}</span>
                    <Badge variant="outline" className="capitalize">{m.role}</Badge>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-muted-foreground">Data</div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {Object.entries(data.counts).map(([k, v]) => (
                  <div key={k} className="rounded border p-2">
                    <div className="text-xs capitalize text-muted-foreground">{k}</div>
                    <div className="font-semibold">{v as number}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-lg border p-3 bg-muted/20 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase text-muted-foreground">Email Marketing Permission</div>
                  <div className="text-sm font-medium mt-0.5">
                    {flags.some((f) => f.flag_key === "disable_email_marketing" && f.enabled) ? (
                      <span className="text-destructive font-medium flex items-center gap-1.5">
                        <PowerOff className="h-3.5 w-3.5" /> Suspended by Super Admin
                      </span>
                    ) : (
                      <span className="text-emerald-500 font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Allowed & Active
                      </span>
                    )}
                  </div>
                </div>
                <Switch
                  checked={!flags.some((f) => f.flag_key === "disable_email_marketing" && f.enabled)}
                  onCheckedChange={(allowed) => {
                    setFlag.mutate({
                      workspaceId: workspaceId!,
                      flagKey: "disable_email_marketing",
                      enabled: !allowed,
                    });
                  }}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                When turned off, outgoing marketing campaigns and journey emails for this workspace are immediately blocked.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="text-xs font-semibold uppercase text-muted-foreground">Feature flags</div>
              </div>
              <div className="space-y-1.5">
                {flags.length === 0 && <div className="text-xs text-muted-foreground">No custom flags.</div>}
                {flags.map((f) => (
                  <div key={f.id} className="flex items-center gap-2 rounded border p-2">
                    <Flag className="h-3.5 w-3.5 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-xs">{f.flag_key}</div>
                      {f.notes && <div className="truncate text-[11px] text-muted-foreground">{f.notes}</div>}
                    </div>
                    <Switch
                      checked={f.enabled}
                      onCheckedChange={(v) => setFlag.mutate({ workspaceId: workspaceId!, flagKey: f.flag_key, enabled: v })}
                    />
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => delFlag.mutate(f.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Input placeholder="flag_key (e.g. beta_workflows)" value={newKey} onChange={(e) => setNewKey(e.target.value)} className="h-8" />
                <Button size="sm" disabled={!newKey.trim() || setFlag.isPending}
                  onClick={() => {
                    setFlag.mutate({ workspaceId: workspaceId!, flagKey: newKey.trim(), enabled: true },
                      { onSuccess: () => setNewKey("") });
                  }}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* =============== USERS =============== */

type SubUserWorkspaceInfo = {
  workspace_id: string;
  workspace_name: string;
  member_role: string;
  role_title?: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
};

type CombinedUserRow = {
  id: string;
  name: string;
  email: string;
  plan: string;
  createdAt: string;
  status: string;
  isPlatformAdmin: boolean;
  isSubUser: boolean;
  subUserWorkspaces?: SubUserWorkspaceInfo[] | null;
  workspace?: WorkspaceRow;
};

function UsersTab() {
  const [q, setQ] = useState("");
  const { data: usersData = [], isLoading: usersLoading } = useAdminUsers();
  const { data: workspacesData = [], isLoading: workspacesLoading } = useAdminWorkspaces();
  const { data: plans = [] } = useAdminPlans();

  const setPlan = useSetWorkspacePlan();
  const setStatus = useSetWorkspaceStatus();
  const del = useDeleteWorkspace();
  const delUser = useDeleteAdminUser();

  const [detailId, setDetailId] = useState<string | null>(null);
  const [planTarget, setPlanTarget] = useState<WorkspaceRow | null>(null);
  const [delTarget, setDelTarget] = useState<WorkspaceRow | null>(null);
  const [userDelTarget, setUserDelTarget] = useState<{
    id: string;
    name: string;
    email: string;
    isSubUser: boolean;
  } | null>(null);

  const isLoading = usersLoading || workspacesLoading;

  const users = usersData as Array<{
    id: string;
    email: string;
    full_name: string | null;
    created_at: string;
    workspace_count: number;
    is_platform_admin: boolean;
    is_workspace_owner?: boolean;
    sub_user_workspaces?: SubUserWorkspaceInfo[] | null;
  }>;

  const workspaces = workspacesData as WorkspaceRow[];

  // Merge users with workspaces into a single unified list
  const mergedRows: CombinedUserRow[] = useMemo(() => {
    const list: CombinedUserRow[] = [];
    const seenWorkspaces = new Set<string>();

    for (const u of users) {
      const isSubUser =
        !u.is_platform_admin &&
        !u.is_workspace_owner &&
        Boolean(u.sub_user_workspaces && u.sub_user_workspaces.length > 0);

      // Super admin / Owner accounts only have admin panel access, no client workspace
      // Sub-users do not own client workspaces directly
      const ws = (u.is_platform_admin || isSubUser)
        ? undefined
        : workspaces.find(
            (w) =>
              (w.owner_id && w.owner_id === u.id) ||
              (w.owner_email && w.owner_email.toLowerCase() === u.email.toLowerCase()),
          );
      if (ws) seenWorkspaces.add(ws.id);

      const plan = u.is_platform_admin
        ? "Owner"
        : isSubUser
          ? "Sub-User"
          : ws?.active_billing_mode === "subscription"
            ? (ws?.plan_name || "Special System License")
            : (ws?.plan_name || ws?.plan || "free");
      const status = u.is_platform_admin ? "active" : (ws?.subscription_status || "active");
      const name = u.full_name || (isSubUser ? u.email.split("@")[0] : ws?.name) || u.email.split("@")[0];

      list.push({
        id: u.id,
        name,
        email: u.email,
        plan,
        createdAt: u.created_at,
        status,
        isPlatformAdmin: u.is_platform_admin,
        isSubUser,
        subUserWorkspaces: u.sub_user_workspaces,
        workspace: ws,
      });
    }

    // Include any workspaces without an auth user match
    for (const ws of workspaces) {
      if (!seenWorkspaces.has(ws.id) && ws.owner_email) {
        list.push({
          id: ws.owner_id || ws.id,
          name: ws.name,
          email: ws.owner_email,
          plan: ws.active_billing_mode === "subscription"
            ? (ws.plan_name || "Special System License")
            : (ws.plan_name || ws.plan || "free"),
          createdAt: ws.created_at,
          status: ws.subscription_status || "active",
          isPlatformAdmin: false,
          isSubUser: false,
          subUserWorkspaces: null,
          workspace: ws,
        });
      }
    }

    return list;
  }, [users, workspaces]);

  const filteredRows = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return mergedRows;
    return mergedRows.filter(
      (r) =>
        r.name.toLowerCase().includes(query) ||
        r.email.toLowerCase().includes(query) ||
        r.plan.toLowerCase().includes(query) ||
        r.status.toLowerCase().includes(query) ||
        (r.isSubUser && ("sub-user".includes(query) || "sub user".includes(query) || "subuser".includes(query))) ||
        (r.subUserWorkspaces &&
          r.subUserWorkspaces.some(
            (sw) =>
              sw.workspace_name.toLowerCase().includes(query) ||
              sw.owner_name.toLowerCase().includes(query) ||
              sw.owner_email.toLowerCase().includes(query) ||
              (sw.role_title && sw.role_title.toLowerCase().includes(query)),
          )),
    );
  }, [mergedRows, q]);

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between gap-3 border-b p-3">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search users by name, email, or plan…"
              className="h-9 pl-8"
            />
          </div>
          <div className="text-xs text-muted-foreground font-medium pr-1">
            {filteredRows.length} {filteredRows.length === 1 ? "user" : "users"}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3 text-left font-medium">User</th>
                <th className="p-3 text-left font-medium">Plan</th>
                <th className="p-3 text-left font-medium">Created</th>
                <th className="p-3 text-left font-medium">Status</th>
                <th className="p-3 text-right font-medium w-12" />
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={5} className="p-8 text-center">
                    <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" />
                  </td>
                </tr>
              )}
              {!isLoading && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-sm text-muted-foreground">
                    No users found.
                  </td>
                </tr>
              )}
              {!isLoading &&
                filteredRows.map((row) => {
                  const isActive = row.status === "active";
                  return (
                    <tr key={row.id} className="border-t hover:bg-muted/30 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary uppercase">
                            {(row.name || row.email)[0]}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium text-foreground">
                              <span className="truncate">{row.name}</span>
                              {row.isPlatformAdmin && (
                                <Badge
                                  variant="default"
                                  className="h-4 px-1.5 text-[10px] bg-amber-500/15 text-amber-500 border-amber-500/30 hover:bg-amber-500/20"
                                >
                                  Admin
                                </Badge>
                              )}
                              {row.isSubUser && (
                                <Badge
                                  variant="outline"
                                  className="h-4 px-1.5 text-[10px] bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30 font-semibold"
                                >
                                  Sub-User
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">{row.email}</div>
                            {row.isSubUser && row.subUserWorkspaces && row.subUserWorkspaces.length > 0 && (
                              <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                                <span className="font-semibold text-sky-600 dark:text-sky-400">Sub-user of:</span>
                                {row.subUserWorkspaces.map((sw, idx) => (
                                  <span
                                    key={sw.workspace_id}
                                    className="inline-flex items-center gap-1 bg-secondary/80 px-1.5 py-0.5 rounded text-[11px] text-foreground border border-border/60"
                                    title={`Owner: ${sw.owner_name} (${sw.owner_email})\nWorkspace: ${sw.workspace_name}\nRole: ${sw.role_title || sw.member_role}`}
                                  >
                                    <span className="font-semibold text-foreground">{sw.owner_name || sw.owner_email}</span>
                                    <span className="text-muted-foreground text-[10px]">({sw.workspace_name})</span>
                                    {idx < row.subUserWorkspaces!.length - 1 && <span>,</span>}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="p-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            "capitalize font-medium text-xs",
                            row.isSubUser &&
                              "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30 font-semibold",
                            (row.plan.toLowerCase().includes("special") || row.plan.toLowerCase().includes("license") || row.plan.toLowerCase().includes("subscription")) &&
                              "bg-primary/10 text-primary border-primary/30",
                            row.plan.toLowerCase() === "enterprise" &&
                              "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30",
                            row.plan.toLowerCase() === "pro" &&
                              "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30",
                            row.plan.toLowerCase() === "starter" &&
                              "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
                            (row.plan.toLowerCase() === "owner" || row.isPlatformAdmin) &&
                              "bg-amber-500/15 text-amber-500 border-amber-500/30",
                          )}
                        >
                          {row.plan}
                        </Badge>
                      </td>

                      <td
                        className="p-3 text-xs text-muted-foreground"
                        title={new Date(row.createdAt).toLocaleString()}
                      >
                        {formatDistanceToNowStrict(new Date(row.createdAt), { addSuffix: true })}
                      </td>

                      <td className="p-3">
                        {isActive ? (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20">
                            Active
                          </Badge>
                        ) : row.status === "canceled" || row.status === "paused" ? (
                          <Badge variant="outline" className="bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30">
                            Inactive
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="capitalize text-muted-foreground">
                            {row.status}
                          </Badge>
                        )}
                      </td>

                      <td className="p-3 text-right">
                        {!row.isPlatformAdmin && row.plan.toLowerCase() !== "owner" ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                                <MoreHorizontal className="h-4 w-4" />
                                <span className="sr-only">Actions</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuLabel className="truncate">{row.name}</DropdownMenuLabel>
                              {row.workspace ? (
                                <>
                                  {isActive ? (
                                    <DropdownMenuItem
                                      className="text-amber-600 focus:text-amber-600 dark:text-amber-400 dark:focus:text-amber-400 cursor-pointer font-medium"
                                      disabled={setStatus.isPending}
                                      onClick={() =>
                                        setStatus.mutate({ workspaceId: row.workspace!.id, status: "canceled" })
                                      }
                                    >
                                      <PowerOff className="mr-2 h-4 w-4" />
                                      Deactivate
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem
                                      className="text-emerald-600 focus:text-emerald-600 dark:text-emerald-400 dark:focus:text-emerald-400 cursor-pointer font-medium"
                                      disabled={setStatus.isPending}
                                      onClick={() =>
                                        setStatus.mutate({ workspaceId: row.workspace!.id, status: "active" })
                                      }
                                    >
                                      <Power className="mr-2 h-4 w-4" />
                                      Activate
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="cursor-pointer"
                                    onClick={() => setPlanTarget(row.workspace!)}
                                  >
                                    Change plan…
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="cursor-pointer"
                                    onClick={() => setDetailId(row.workspace!.id)}
                                  >
                                    View details & flags
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive cursor-pointer"
                                    onClick={() => setDelTarget(row.workspace!)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete workspace
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              ) : null}

                              {/* Delete sub-user or orphan user account */}
                              {(row.isSubUser || !row.workspace) && (
                                <>
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive cursor-pointer font-medium"
                                    onClick={() =>
                                      setUserDelTarget({
                                        id: row.id,
                                        name: row.name,
                                        email: row.email,
                                        isSubUser: row.isSubUser,
                                      })
                                    }
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    {row.isSubUser ? "Delete sub-user" : "Delete user"}
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              )}

                              <DropdownMenuItem
                                className="cursor-pointer"
                                onClick={() => {
                                  navigator.clipboard.writeText(row.email);
                                  toast.success("Email copied to clipboard");
                                }}
                              >
                                <Copy className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                                Copy email
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="cursor-pointer"
                                onClick={() => {
                                  navigator.clipboard.writeText(row.id);
                                  toast.success("User ID copied to clipboard");
                                }}
                              >
                                <Copy className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                                Copy User ID
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <span className="text-xs text-muted-foreground pr-2">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Card>

      <WorkspaceDetailSheet workspaceId={detailId} onClose={() => setDetailId(null)} />

      <ChangePlanDialog
        target={planTarget}
        plans={plans as Array<{ code: string; name: string }>}
        onClose={() => setPlanTarget(null)}
        onSubmit={(planCode, interval, status, subSystemEnabled, activeBillingMode, subSystemValidUntil) => {
          if (!planTarget) return;
          setPlan.mutate(
            {
              workspaceId: planTarget.id,
              planCode,
              interval,
              status,
              subSystemEnabled,
              activeBillingMode,
              subSystemValidUntil,
            },
            { onSuccess: () => setPlanTarget(null) },
          );
        }}
        pending={setPlan.isPending}
      />

      <Dialog open={!!delTarget} onOpenChange={(o) => !o && setDelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete workspace</DialogTitle>
            <DialogDescription>
              This permanently deletes <b>{delTarget?.name}</b> and all its data. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={del.isPending}
              onClick={() => {
                if (!delTarget) return;
                del.mutate(delTarget.id, { onSuccess: () => setDelTarget(null) });
              }}
            >
              {del.isPending ? "Deleting…" : "Delete workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!userDelTarget} onOpenChange={(o) => !o && setUserDelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {userDelTarget?.isSubUser ? "Delete sub-user" : "Delete user"}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete <b>{userDelTarget?.name}</b> ({userDelTarget?.email})?
              {userDelTarget?.isSubUser
                ? " This will permanently delete their account and revoke their access from all workspaces."
                : " This action cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUserDelTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={delUser.isPending}
              onClick={() => {
                if (!userDelTarget) return;
                delUser.mutate(
                  { userId: userDelTarget.id },
                  { onSuccess: () => setUserDelTarget(null) },
                );
              }}
            >
              {delUser.isPending
                ? "Deleting…"
                : userDelTarget?.isSubUser
                  ? "Delete sub-user"
                  : "Delete user"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* =============== SUBSCRIPTIONS =============== */

function SubscriptionsTab() {
  const { data = [], isLoading } = useAdminSubscriptions();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const allSubscriptions = data as Array<{
    workspace_id: string;
    workspace_name: string;
    owner_email?: string | null;
    plan_code: string;
    plan_name: string;
    status: string;
    billing_interval: string | null;
    current_period_end: string | null;
    mrr_cents: number;
  }>;

  const filteredSubscriptions = useMemo(() => {
    return allSubscriptions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        s.workspace_name?.toLowerCase().includes(q) ||
        (s.owner_email && s.owner_email.toLowerCase().includes(q)) ||
        s.plan_name?.toLowerCase().includes(q) ||
        s.plan_code?.toLowerCase().includes(q) ||
        s.workspace_id?.toLowerCase().includes(q) ||
        s.status?.toLowerCase().includes(q) ||
        (s.billing_interval && s.billing_interval.toLowerCase().includes(q))
      );
    });
  }, [allSubscriptions, search, statusFilter]);

  const total = useMemo(
    () => allSubscriptions.reduce((s, r) => s + (Number(r.mrr_cents) || 0), 0),
    [allSubscriptions],
  );

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search workspace, email, or plan…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 pr-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="trialing">Trialing</SelectItem>
              <SelectItem value="past_due">Past due</SelectItem>
              <SelectItem value="canceled">Canceled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Badge variant="outline" className="font-normal">
            {filteredSubscriptions.length} of {allSubscriptions.length} subscriptions
          </Badge>
          <Badge variant="secondary" className="font-medium">
            Total MRR: {fmtMoney(total)} BDT
          </Badge>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3 text-left font-medium">Workspace & Owner</th>
              <th className="p-3 text-left font-medium">Plan</th>
              <th className="p-3 text-left font-medium">Status</th>
              <th className="p-3 text-left font-medium">Interval</th>
              <th className="p-3 text-left font-medium">BDT</th>
              <th className="p-3 text-left font-medium">Renews</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="p-8 text-center">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </td>
              </tr>
            )}
            {!isLoading && filteredSubscriptions.map((s) => (
              <tr key={s.workspace_id} className="border-t hover:bg-muted/20">
                <td className="p-3">
                  <div className="font-medium text-foreground">{s.workspace_name}</div>
                  <div className="text-xs text-muted-foreground">{s.owner_email || "—"}</div>
                </td>
                <td className="p-3">
                  <div>{s.plan_name}</div>
                  <div className="text-xs text-muted-foreground">{s.plan_code}</div>
                </td>
                <td className="p-3">
                  <Badge variant={s.status === "active" ? "default" : "secondary"}>
                    {s.status}
                  </Badge>
                </td>
                <td className="p-3 capitalize text-muted-foreground">{s.billing_interval ?? "—"}</td>
                <td className="p-3 font-medium">{fmtMoney(Number(s.mrr_cents) || 0)}</td>
                <td className="p-3 text-xs text-muted-foreground">
                  {s.current_period_end ? formatDistanceToNowStrict(new Date(s.current_period_end), { addSuffix: true }) : "—"}
                </td>
              </tr>
            ))}
            {!isLoading && filteredSubscriptions.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-muted-foreground">
                  {search || statusFilter !== "all" ? "No matching subscriptions found." : "No subscriptions found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* =============== PLANS =============== */

type PlanRow = {
  id: string; code: string; name: string; description: string | null;
  is_public: boolean; price_monthly_cents: number; price_yearly_cents: number;
  trial_days?: number;
  limit_monthly_messages: number;
  limit_ai_tokens: number;
  limit_automations: number;
  limit_campaigns: number;
  limit_inventory_items?: number | null;
  limit_team_members?: number;
  limit_contacts?: number;
  limit_storage_mb?: number;
  limit_kb_mb?: number;
  limit_channels?: number;
  sort_order: number | null;
};

const PLAN_PRESETS = [
  {
    label: "Starter",
    name: "Starter Package",
    code: "starter",
    description: "Great for individuals and small businesses starting out.",
    monthly: 1500,
    yearly: 15000,
    messages: 1000,
    tokens: 25000,
    automations: 2,
    campaigns: 2,
    inventoryLimit: 50,
    storage: 100,
  },
  {
    label: "Growth",
    name: "Growth Pro",
    code: "growth",
    description: "For expanding businesses needing higher AI quota and automations.",
    monthly: 3500,
    yearly: 35000,
    messages: 5000,
    tokens: 100000,
    automations: 10,
    campaigns: 10,
    inventoryLimit: 200,
    storage: 500,
  },
  {
    label: "Enterprise",
    name: "Enterprise Custom",
    code: "enterprise",
    description: "Full-scale corporate package with high volume automation & inventory.",
    monthly: 8500,
    yearly: 85000,
    messages: 25000,
    tokens: 500000,
    automations: 50,
    campaigns: 50,
    inventoryLimit: 1000,
    storage: 2000,
  },
];

function PlansTab() {
  const { data = [], isLoading } = useAdminPlans();
  const { data: globalTrialDays = 14 } = useGlobalTrialDays();
  const updateTrial = useUpdateGlobalTrialDays();
  const [trialDaysInput, setTrialDaysInput] = useState<number | null>(null);

  const { data: subSysData, isLoading: isSubSysLoading } = useSubscriptionSystemAdminSettings();
  const updateSubSys = useUpdateSubscriptionSystemAdminSettings();
  const [subSysEnabled, setSubSysEnabled] = useState<boolean>(false);
  const [subSysOnetime, setSubSysOnetime] = useState<number>(5000);
  const [subSysMonthly, setSubSysMonthly] = useState<number>(1000);
  const [subSysInitialized, setSubSysInitialized] = useState<boolean>(false);

  useEffect(() => {
    if (subSysData && !subSysInitialized) {
      setSubSysEnabled(subSysData.enabled);
      setSubSysOnetime(subSysData.onetime_fee);
      setSubSysMonthly(subSysData.monthly_fee);
      setSubSysInitialized(true);
    }
  }, [subSysData, subSysInitialized]);

  const hasSubSysChanges = subSysData && (
    subSysEnabled !== subSysData.enabled ||
    subSysOnetime !== subSysData.onetime_fee ||
    subSysMonthly !== subSysData.monthly_fee
  );

  const handleSaveSubSys = () => {
    updateSubSys.mutate({
      enabled: subSysEnabled,
      name: subSysData?.name || "Special System License",
      description: subSysData?.description || "Lifetime access license with first month subscription free.",
      onetime_fee: subSysOnetime,
      monthly_fee: subSysMonthly,
    });
  };

  const [editing, setEditing] = useState<PlanRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlanRow | null>(null);
  const deletePlan = useDeleteAdminPlan();

  const currentTrialDays = trialDaysInput !== null ? trialDaysInput : globalTrialDays;

  if (isLoading || isSubSysLoading) return <Spinner />;

  const plans = data as PlanRow[];
  const publicCount = plans.filter((p) => p.is_public).length;
  const privateCount = plans.length - publicCount;

  return (
    <div className="space-y-4">
      {/* Special Subscription System (Dual-Track Model) Setup Card */}
      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 lg:flex-row lg:items-center lg:justify-between shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">Special Subscription System (Dual-Track Setup)</span>
            <Badge variant={subSysEnabled ? "default" : "secondary"} className="text-xs">
              {subSysEnabled ? "Publicly Listed (Visible)" : "Hidden (Unlisted)"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure the one-time access fee (1st month free) and recurring monthly fee. When publicly listed, it appears on the Landing Page and in User Billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="sub-onetime-fee" className="text-xs text-muted-foreground font-medium">1. One-time Fee:</Label>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">৳</span>
              <Input
                id="sub-onetime-fee"
                type="number"
                min={0}
                className="w-28 h-9 pl-6 text-sm font-semibold"
                value={subSysOnetime}
                onChange={(e) => setSubSysOnetime(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Label htmlFor="sub-monthly-fee" className="text-xs text-muted-foreground font-medium">2. Monthly Fee:</Label>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">৳</span>
              <Input
                id="sub-monthly-fee"
                type="number"
                min={0}
                className="w-28 h-9 pl-6 text-sm font-semibold"
                value={subSysMonthly}
                onChange={(e) => setSubSysMonthly(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 border-l pl-3">
            <Switch
              id="sub-public-toggle"
              checked={subSysEnabled}
              onCheckedChange={setSubSysEnabled}
            />
            <Label htmlFor="sub-public-toggle" className="text-xs cursor-pointer font-medium">
              Publicly Listed
            </Label>
          </div>

          <Button
            size="sm"
            disabled={updateSubSys.isPending || !hasSubSysChanges}
            onClick={handleSaveSubSys}
            className="gap-1.5 h-9"
          >
            {updateSubSys.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save System
          </Button>
        </div>
      </div>
      {/* Global Free Trial Configuration Card */}
      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">Global Free Trial Duration</span>
            <Badge variant="secondary" className="text-xs">One-Time Per Workspace</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure the platform-wide trial period (in days). Every workspace gets this trial once upon claiming.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Input
              type="number"
              min={0}
              max={365}
              className="w-24 h-9 text-sm font-semibold"
              value={currentTrialDays}
              onChange={(e) => setTrialDaysInput(e.target.value === "" ? 0 : Number(e.target.value))}
            />
            <span className="text-xs font-medium text-muted-foreground">Days</span>
          </div>
          <Button
            size="sm"
            disabled={updateTrial.isPending || currentTrialDays === globalTrialDays}
            onClick={() => {
              updateTrial.mutate(currentTrialDays, {
                onSuccess: () => setTrialDaysInput(null),
              });
            }}
            className="gap-1.5 h-9"
          >
            {updateTrial.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Duration
          </Button>
        </div>
      </div>

      {/* Action Header */}
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-semibold tracking-tight">Subscription Plans & Packages</div>
          <div className="text-xs text-muted-foreground">
            Configure subscription packages, prices in Taka, resource limits, and visibility.
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Badge variant="outline" className="text-xs">
              {plans.length} Total Plans
            </Badge>
            <Badge variant="secondary" className="text-xs">
              {publicCount} Public
            </Badge>
            {privateCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                {privateCount} Private
              </Badge>
            )}
          </div>
        </div>

        <Button onClick={() => setCreating(true)} className="gap-1.5 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Create Plan
        </Button>
      </div>

      {/* Plan Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.id} className="relative flex flex-col p-5 transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-base font-semibold">{p.name}</div>
                <div className="font-mono text-xs text-muted-foreground">{p.code}</div>
              </div>
              <Badge variant={p.is_public ? "default" : "secondary"} className="shrink-0">
                {p.is_public ? "Public" : "Private"}
              </Badge>
            </div>

            {p.description && (
              <p className="mt-2 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                {p.description}
              </p>
            )}

            <div className="mt-4 rounded-md border bg-muted/30 p-3">
              <div className="text-2xl font-bold tracking-tight">
                {fmtMoney(p.price_monthly_cents)}
                <span className="text-xs font-normal text-muted-foreground"> /month</span>
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {fmtMoney(p.price_yearly_cents)} /year
              </div>
            </div>

            <div className="mt-4 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Resource Quotas & Limits
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                <div><span className="text-foreground font-medium">Monthly Messages:</span> {p.limit_monthly_messages?.toLocaleString()}/mo</div>
                <div><span className="text-foreground font-medium">AI Tokens:</span> {p.limit_ai_tokens?.toLocaleString()}</div>
                <div><span className="text-foreground font-medium">Automations:</span> {p.limit_automations}</div>
                <div><span className="text-foreground font-medium">Campaigns:</span> {p.limit_campaigns}</div>
                <div><span className="text-foreground font-medium">Inventory Limit:</span> {p.limit_inventory_items != null ? p.limit_inventory_items : 50}</div>
                <div><span className="text-foreground font-medium">Storage (MB):</span> {p.limit_storage_mb === -1 ? "Unlimited" : `${p.limit_storage_mb ?? 100} MB`}</div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 border-t pt-3">
              <Button size="sm" variant="outline" className="flex-1" onClick={() => setEditing(p)}>
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => setDeleteTarget(p)}
                title="Delete Plan"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Create Plan Sheet */}
      <CreatePlanSheet open={creating} onClose={() => setCreating(false)} />

      {/* Edit Plan Sheet */}
      <PlanEditor plan={editing} onClose={() => setEditing(null)} />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Plan · {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this plan? If any active workspaces or subscriptions are using the code <code className="font-mono font-semibold">{deleteTarget?.code}</code>, deletion will be blocked safely to preserve subscriber accounts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePlan.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deletePlan.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                deletePlan.mutate({ id: deleteTarget.id }, {
                  onSuccess: () => setDeleteTarget(null),
                });
              }}
            >
              {deletePlan.isPending ? "Deleting…" : "Confirm Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CreatePlanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateAdminPlan();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [monthlyPrice, setMonthlyPrice] = useState(1500);
  const [yearlyPrice, setYearlyPrice] = useState(15000);

  const [messages, setMessages] = useState(1000);
  const [aiTokens, setAiTokens] = useState(25000);
  const [automations, setAutomations] = useState(2);
  const [campaigns, setCampaigns] = useState(2);
  const [inventoryLimit, setInventoryLimit] = useState(50);
  const [storageMb, setStorageMb] = useState(100);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!codeManuallyEdited) {
      setCode(val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
    }
  };

  const applyPreset = (preset: typeof PLAN_PRESETS[number]) => {
    setName(preset.name);
    setCode(preset.code);
    setCodeManuallyEdited(true);
    setDescription(preset.description);
    setMonthlyPrice(preset.monthly);
    setYearlyPrice(preset.yearly);
    setMessages(preset.messages);
    setAiTokens(preset.tokens);
    setAutomations(preset.automations);
    setCampaigns(preset.campaigns);
    setInventoryLimit(preset.inventoryLimit);
    setStorageMb(preset.storage);
  };

  const handleCreate = () => {
    if (!name.trim()) return;
    const finalCode = (code.trim() || name.toLowerCase()).replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-");

    create.mutate(
      {
        name: name.trim(),
        code: finalCode,
        description: description.trim() || undefined,
        is_public: isPublic,
        price_monthly_cents: monthlyPrice,
        price_yearly_cents: yearlyPrice,
        limit_monthly_messages: messages,
        limit_ai_tokens: aiTokens,
        limit_automations: automations,
        limit_campaigns: campaigns,
        limit_inventory_items: inventoryLimit,
        limit_storage_mb: storageMb,
        currency: "BDT",
      },
      {
        onSuccess: () => {
          onClose();
          // Reset form
          setName("");
          setCode("");
          setCodeManuallyEdited(false);
          setDescription("");
        },
      }
    );
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" />
            Create New Plan
          </SheetTitle>
          <SheetDescription>
            Create a custom subscription tier with tailored pricing in Taka and resource quotas.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {/* Quick Preset Buttons */}
          <div>
            <Label className="text-xs text-muted-foreground">Quick Fill Presets:</Label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {PLAN_PRESETS.map((p) => (
                <Button
                  key={p.code}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => applyPreset(p)}
                >
                  <Sparkles className="mr-1 h-3 w-3 text-primary" />
                  {p.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Plan Name *</Label>
              <Input
                placeholder="e.g. Agency Pro"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Plan Code / Slug *</Label>
              <Input
                placeholder="e.g. agency-pro"
                value={code}
                onChange={(e) => {
                  setCodeManuallyEdited(true);
                  setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "-"));
                }}
              />
              <span className="text-[10px] text-muted-foreground">Lowercase letters, numbers, hyphens only</span>
            </div>
          </div>

          <div>
            <Label className="text-xs">Description</Label>
            <Input
              placeholder="Short description of this package..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 rounded-md border p-3">
            <Switch checked={isPublic} onCheckedChange={setIsPublic} id="create-pub" />
            <div>
              <Label htmlFor="create-pub" className="text-sm font-medium">Publicly Listed</Label>
              <p className="text-xs text-muted-foreground">
                If enabled, workspaces can see and select this plan on the upgrade/billing page.
              </p>
            </div>
          </div>

          {/* Pricing */}
          <div className="rounded-md border p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Pricing
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <NumField label="Monthly (৳ Taka)" value={monthlyPrice} onChange={setMonthlyPrice} />
              <NumField label="Yearly (৳ Taka)" value={yearlyPrice} onChange={setYearlyPrice} />
            </div>
          </div>

          {/* Limits */}
          <div className="rounded-md border p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Resource Quotas & Subscriber Limits
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumField label="Monthly Messages" value={messages} onChange={setMessages} />
              <NumField label="AI Tokens" value={aiTokens} onChange={setAiTokens} />
              <NumField label="Automations" value={automations} onChange={setAutomations} />
              <NumField label="Campaigns" value={campaigns} onChange={setCampaigns} />
              <NumField label="Inventory Limit" value={inventoryLimit} onChange={setInventoryLimit} />
              <NumField label="Storage (MB)" value={storageMb} onChange={setStorageMb} />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button variant="outline" onClick={onClose} disabled={create.isPending}>
              Cancel
            </Button>
            <Button
              disabled={create.isPending || !name.trim()}
              onClick={handleCreate}
              className="gap-1.5"
            >
              {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {create.isPending ? "Creating…" : "Create Plan"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PlanEditor({ plan, onClose }: { plan: PlanRow | null; onClose: () => void }) {
  const update = useUpdateAdminPlan();
  const [form, setForm] = useState<PlanRow | null>(plan);
  if (plan && (!form || form.id !== plan.id)) setForm(plan);
  if (plan && form?.id !== plan.id) return null;
  const setField = <K extends keyof PlanRow>(k: K, v: PlanRow[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  return (
    <Sheet open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Edit plan · {plan?.name}</SheetTitle>
          <SheetDescription>Change pricing, limits, and visibility.</SheetDescription>
        </SheetHeader>
        {form && (
          <div className="mt-4 space-y-3">
            <div><Label className="text-xs">Name</Label><Input value={form.name} onChange={(e) => setField("name", e.target.value)} /></div>
            <div><Label className="text-xs">Description</Label><Input value={form.description ?? ""} onChange={(e) => setField("description", e.target.value)} /></div>
            <div className="flex items-center gap-2">
              <Switch checked={form.is_public} onCheckedChange={(v) => setField("is_public", v)} id="pub" />
              <Label htmlFor="pub" className="text-sm">Publicly listed</Label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumField label="Monthly (৳ Taka)" value={form.price_monthly_cents} onChange={(v) => setField("price_monthly_cents", v)} />
              <NumField label="Yearly (৳ Taka)" value={form.price_yearly_cents} onChange={(v) => setField("price_yearly_cents", v)} />
            </div>
            <div className="mt-2 text-xs font-semibold uppercase text-muted-foreground">Resource Quotas & Subscriber Limits</div>
            <div className="grid grid-cols-2 gap-3">
              <NumField label="Monthly Messages" value={form.limit_monthly_messages} onChange={(v) => setField("limit_monthly_messages", v)} />
              <NumField label="AI Tokens" value={form.limit_ai_tokens} onChange={(v) => setField("limit_ai_tokens", v)} />
              <NumField label="Automations" value={form.limit_automations} onChange={(v) => setField("limit_automations", v)} />
              <NumField label="Campaigns" value={form.limit_campaigns} onChange={(v) => setField("limit_campaigns", v)} />
              <NumField label="Inventory Limit" value={form.limit_inventory_items != null ? form.limit_inventory_items : 50} onChange={(v) => setField("limit_inventory_items", v)} />
              <NumField label="Storage (MB)" value={form.limit_storage_mb != null ? form.limit_storage_mb : 100} onChange={(v) => setField("limit_storage_mb", v)} />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button disabled={update.isPending}
                onClick={() => update.mutate({
                  id: form.id,
                  name: form.name,
                  description: form.description ?? undefined,
                  is_public: form.is_public,
                  price_monthly_cents: form.price_monthly_cents,
                  price_yearly_cents: form.price_yearly_cents,
                  limit_monthly_messages: form.limit_monthly_messages,
                  limit_ai_tokens: form.limit_ai_tokens,
                  limit_automations: form.limit_automations,
                  limit_campaigns: form.limit_campaigns,
                  limit_inventory_items: form.limit_inventory_items != null ? form.limit_inventory_items : 50,
                  limit_storage_mb: form.limit_storage_mb != null ? form.limit_storage_mb : 100,
                }, { onSuccess: onClose })}>
                {update.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

/* =============== INVOICES / BILLING OPS =============== */

type InvoiceRow = {
  id: string;
  workspace_id: string;
  workspace_name: string | null;
  user_email?: string | null;
  plan_code?: string | null;
  plan_name?: string | null;
  number: string | null;
  status: string;
  amount_cents: number;
  currency: string;
  created_at: string;
  paid_at: string | null;
};

function InvoicesTab() {
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const { data = [], isLoading } = useAdminInvoices(status === "all" ? undefined : status);
  const refund = useRefundInvoice();
  const [refundTarget, setRefundTarget] = useState<InvoiceRow | null>(null);
  const [reason, setReason] = useState("");

  const allInvoices = data as InvoiceRow[];

  const filteredInvoices = useMemo(() => {
    return allInvoices.filter((i) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (i.number && i.number.toLowerCase().includes(q)) ||
        (i.user_email && i.user_email.toLowerCase().includes(q)) ||
        (i.plan_name && i.plan_name.toLowerCase().includes(q)) ||
        (i.plan_code && i.plan_code.toLowerCase().includes(q)) ||
        (i.workspace_name && i.workspace_name.toLowerCase().includes(q)) ||
        i.id.toLowerCase().includes(q) ||
        (i.status && i.status.toLowerCase().includes(q)) ||
        (i.currency && i.currency.toLowerCase().includes(q)) ||
        (i.amount_cents != null && i.amount_cents.toString().includes(q))
      );
    });
  }, [allInvoices, search]);

  const totalPaid = allInvoices.filter((i) => i.status === "paid").reduce((s, i) => s + i.amount_cents, 0);
  const totalRefunded = allInvoices.filter((i) => i.status === "refunded").reduce((s, i) => s + i.amount_cents, 0);

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search workspace, email, invoice #, plan…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 pr-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className="font-normal">
            {filteredInvoices.length} of {allInvoices.length} Invoices
          </Badge>
          <Badge variant="outline">Collected: {fmtMoney(totalPaid)}</Badge>
          <Badge variant="outline">Refunded: {fmtMoney(totalRefunded)}</Badge>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3 text-left font-medium">Date</th>
              <th className="p-3 text-left font-medium">Invoice</th>
              <th className="p-3 text-left font-medium">Workspace & Customer</th>
              <th className="p-3 text-left font-medium">Plan</th>
              <th className="p-3 text-right font-medium">Amount</th>
              <th className="p-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={6} className="p-8 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>}
            {!isLoading && filteredInvoices.map((i) => (
              <tr key={i.id} className="border-t hover:bg-muted/20">
                <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                  {i.created_at ? (
                    <div>
                      <div className="font-medium text-foreground">
                        {format(new Date(i.created_at), "dd MMM yyyy")}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {format(new Date(i.created_at), "HH:mm")}
                      </div>
                    </div>
                  ) : "—"}
                </td>
                <td className="p-3 font-mono text-xs">{i.number ?? i.id.slice(0, 8)}</td>
                <td className="p-3">
                  <div className="font-medium text-foreground">{i.workspace_name || "Personal Workspace"}</div>
                  <div className="text-xs text-muted-foreground">{i.user_email || "—"}</div>
                </td>
                <td className="p-3">
                  <Badge variant="secondary" className="font-medium">
                    {i.plan_name ?? i.plan_code ?? "—"}
                  </Badge>
                </td>
                <td className="p-3 text-right font-medium">
                  {fmtMoney(i.amount_cents)} <span className="text-xs text-muted-foreground">{i.currency}</span>
                </td>
                <td className="p-3 text-right">
                  {i.status === "paid" ? (
                    <Button size="sm" variant="outline" onClick={() => { setRefundTarget(i); setReason(""); }}>Refund</Button>
                  ) : (
                    <span className="text-xs capitalize text-muted-foreground">{i.status}</span>
                  )}
                </td>
              </tr>
            ))}
            {!isLoading && filteredInvoices.length === 0 && (
              <tr><td colSpan={6} className="p-8 text-center text-sm text-muted-foreground">{search || status !== "all" ? "No matching invoices found." : "No invoices."}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!refundTarget} onOpenChange={(o) => !o && setRefundTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refund invoice</DialogTitle>
            <DialogDescription>
              Marks {refundTarget?.number ?? "invoice"} ({fmtMoney(refundTarget?.amount_cents ?? 0)}) as refunded. Process the payout with your PSP separately.
            </DialogDescription>
          </DialogHeader>
          <Textarea placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={refund.isPending}
              onClick={() => { if (!refundTarget) return; refund.mutate({ invoiceId: refundTarget.id, reason: reason || undefined }, { onSuccess: () => setRefundTarget(null) }); }}>
              {refund.isPending ? "Refunding…" : "Confirm refund"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* =============== COUPONS =============== */

type CouponRow = {
  id: string; code: string; description: string | null;
  discount_percent: number | null; discount_cents: number | null;
  duration: string; duration_months: number | null;
  max_redemptions: number | null; redeemed_count: number;
  valid_until: string | null; active: boolean; applies_to_plans: string[];
};

function CouponsTab() {
  const { data = [], isLoading } = useAdminCoupons();
  const del = useDeleteCoupon();
  const [editing, setEditing] = useState<CouponRow | null | "new">(null);
  return (
    <Card>
      <div className="flex items-center justify-between border-b p-3">
        <div className="text-sm font-medium">{(data as unknown[]).length} coupons</div>
        <Button size="sm" onClick={() => setEditing("new")}><Plus className="mr-1 h-3.5 w-3.5" /> New coupon</Button>
      </div>
      {isLoading ? <Spinner /> : (
        <div className="divide-y">
          {(data as CouponRow[]).length === 0 && (
            <div className="p-8 text-center text-sm text-muted-foreground">No coupons yet.</div>
          )}
          {(data as CouponRow[]).map((c) => (
            <div key={c.id} className="flex items-center gap-4 p-4">
              <Tag className="h-5 w-5 text-muted-foreground" />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <code className="rounded bg-secondary px-1.5 py-0.5 text-sm font-semibold">{c.code}</code>
                  <Badge variant={c.active ? "default" : "secondary"}>{c.active ? "Active" : "Inactive"}</Badge>
                  <Badge variant="outline" className="capitalize">{c.duration}</Badge>
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {c.discount_percent ? `${c.discount_percent}% off` : c.discount_cents ? `${fmtMoney(c.discount_cents)} off` : "—"}
                  {" · "}Redeemed {c.redeemed_count}{c.max_redemptions ? `/${c.max_redemptions}` : ""}
                  {c.valid_until ? ` · expires ${format(new Date(c.valid_until), "PP")}` : ""}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => setEditing(c)}>Edit</Button>
              <Button size="icon" variant="ghost" className="text-destructive"
                onClick={() => { if (confirm(`Delete coupon ${c.code}?`)) del.mutate(c.id); }}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <CouponEditor open={!!editing} coupon={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

function CouponEditor({ open, coupon, onClose }: { open: boolean; coupon: CouponRow | null; onClose: () => void }) {
  const upsert = useUpsertCoupon();
  const [form, setForm] = useState<{
    code: string; description: string; percent: string; cents: string;
    duration: "once" | "forever" | "repeating"; duration_months: string;
    max_redemptions: string; valid_until: string; active: boolean;
  }>({
    code: coupon?.code ?? "",
    description: coupon?.description ?? "",
    percent: coupon?.discount_percent?.toString() ?? "",
    cents: coupon?.discount_cents?.toString() ?? "",
    duration: (coupon?.duration as "once" | "forever" | "repeating") ?? "once",
    duration_months: coupon?.duration_months?.toString() ?? "",
    max_redemptions: coupon?.max_redemptions?.toString() ?? "",
    valid_until: coupon?.valid_until ? coupon.valid_until.slice(0, 10) : "",
    active: coupon?.active ?? true,
  });
  const submit = () => {
    upsert.mutate({
      id: coupon?.id ?? null,
      code: form.code.trim().toUpperCase(),
      description: form.description || undefined,
      discount_percent: form.percent ? Number(form.percent) : null,
      discount_cents: form.cents ? Number(form.cents) : null,
      duration: form.duration,
      duration_months: form.duration_months ? Number(form.duration_months) : null,
      max_redemptions: form.max_redemptions ? Number(form.max_redemptions) : null,
      valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
      active: form.active,
      applies_to_plans: [],
    }, { onSuccess: onClose });
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{coupon ? "Edit coupon" : "New coupon"}</DialogTitle>
          <DialogDescription>Discount codes applied at checkout.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Code</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="LAUNCH25" /></div>
            <div className="flex items-center gap-2 pt-6">
              <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} id="ca" />
              <Label htmlFor="ca">Active</Label>
            </div>
          </div>
          <div><Label className="text-xs">Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">% off (1–100)</Label><Input type="number" value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value, cents: "" })} /></div>
            <div><Label className="text-xs">Amount off (Taka)</Label><Input type="number" value={form.cents} onChange={(e) => setForm({ ...form, cents: e.target.value, percent: "" })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Duration</Label>
              <Select value={form.duration} onValueChange={(v) => setForm({ ...form, duration: v as typeof form.duration })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="once">Once</SelectItem>
                  <SelectItem value="repeating">Repeating (months)</SelectItem>
                  <SelectItem value="forever">Forever</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Months (if repeating)</Label><Input type="number" value={form.duration_months} onChange={(e) => setForm({ ...form, duration_months: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Max redemptions</Label><Input type="number" value={form.max_redemptions} onChange={(e) => setForm({ ...form, max_redemptions: e.target.value })} /></div>
            <div><Label className="text-xs">Expires</Label><Input type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} /></div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!form.code.trim() || upsert.isPending} onClick={submit}>
            {upsert.isPending ? "Saving…" : "Save coupon"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* =============== ANNOUNCEMENTS =============== */

type AnnouncementRow = {
  id: string; title: string; body: string; level: string;
  published: boolean; dismissible: boolean;
  starts_at: string; ends_at: string | null; created_at: string;
};

function AnnouncementsTab() {
  const { data = [], isLoading } = useAdminAnnouncements();
  const del = useDeleteAnnouncement();
  const [editing, setEditing] = useState<AnnouncementRow | null | "new">(null);
  return (
    <Card>
      <div className="flex items-center justify-between border-b p-3">
        <div className="text-sm font-medium">{(data as unknown[]).length} announcements</div>
        <Button size="sm" onClick={() => setEditing("new")}><Plus className="mr-1 h-3.5 w-3.5" /> Broadcast</Button>
      </div>
      {isLoading ? <Spinner /> : (
        <div className="divide-y">
          {(data as AnnouncementRow[]).length === 0 && (
            <div className="p-8 text-center text-sm text-muted-foreground">No announcements. Publish one to notify all workspaces.</div>
          )}
          {(data as AnnouncementRow[]).map((a) => {
            const Icon = a.level === "critical" ? AlertTriangle : a.level === "warning" ? Bell : a.level === "success" ? Sparkles : Megaphone;
            return (
              <div key={a.id} className="flex items-start gap-4 p-4">
                <Icon className="mt-0.5 h-5 w-5 text-muted-foreground" />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <div className="font-medium">{a.title}</div>
                    <Badge variant={a.published ? "default" : "secondary"}>{a.published ? "Published" : "Draft"}</Badge>
                    <Badge variant="outline" className="capitalize">{a.level}</Badge>
                  </div>
                  <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.body}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Created {formatDistanceToNowStrict(new Date(a.created_at), { addSuffix: true })}
                    {a.ends_at ? ` · ends ${format(new Date(a.ends_at), "PP")}` : ""}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => setEditing(a)}>Edit</Button>
                <Button size="icon" variant="ghost" className="text-destructive"
                  onClick={() => { if (confirm("Delete announcement?")) del.mutate(a.id); }}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
      <AnnouncementEditor open={!!editing} announcement={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

function AnnouncementEditor({ open, announcement, onClose }: { open: boolean; announcement: AnnouncementRow | null; onClose: () => void }) {
  const upsert = useUpsertAnnouncement();
  const [form, setForm] = useState({
    title: announcement?.title ?? "",
    body: announcement?.body ?? "",
    level: (announcement?.level as "info" | "warning" | "critical" | "success") ?? "info",
    published: announcement?.published ?? true,
    dismissible: announcement?.dismissible ?? true,
    ends_at: announcement?.ends_at ? announcement.ends_at.slice(0, 10) : "",
  });
  const submit = () => {
    upsert.mutate({
      id: announcement?.id ?? null,
      title: form.title, body: form.body, level: form.level,
      published: form.published, dismissible: form.dismissible,
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
    }, { onSuccess: onClose });
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{announcement ? "Edit announcement" : "Broadcast announcement"}</DialogTitle>
          <DialogDescription>Visible as a banner inside every workspace.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div><Label className="text-xs">Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div><Label className="text-xs">Body</Label><Textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Level</Label>
              <Select value={form.level} onValueChange={(v) => setForm({ ...form, level: v as typeof form.level })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="info">Info</SelectItem>
                  <SelectItem value="success">Success</SelectItem>
                  <SelectItem value="warning">Warning</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Expires</Label><Input type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></div>
          </div>
          <div className="flex gap-6">
            <div className="flex items-center gap-2">
              <Switch checked={form.published} onCheckedChange={(v) => setForm({ ...form, published: v })} id="pub2" />
              <Label htmlFor="pub2">Published</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.dismissible} onCheckedChange={(v) => setForm({ ...form, dismissible: v })} id="dis" />
              <Label htmlFor="dis">Dismissible</Label>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!form.title.trim() || !form.body.trim() || upsert.isPending} onClick={submit}>
            {upsert.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* =============== SYSTEM HEALTH =============== */

function fmtUptime(seconds?: number) {
  if (!seconds || seconds <= 0) return "Just started";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${Math.floor(seconds % 60)}s`;
}

function HealthTab() {
  const { data, isLoading, refetch, isFetching } = useSystemHealth();
  if (isLoading || !data) return <Spinner />;

  const hasWebhooks = (data.webhooks_24h?.total ?? 0) > 0;
  const webhookRate = data.webhooks_telemetry_24h?.success_rate ?? (hasWebhooks
    ? 100 - (data.webhooks_24h.failed / data.webhooks_24h.total) * 100
    : 100);

  const hasAutomations = (data.automation_runs_24h?.total ?? 0) > 0;
  const autoRate = hasAutomations
    ? 100 - (data.automation_runs_24h.failed / data.automation_runs_24h.total) * 100
    : 100;

  const totalDbBytes = data.database?.size_bytes || data.db_size_bytes || 1;
  const tableDetails = data.table_details || [];
  const maxTableBytes = tableDetails.length > 0
    ? Math.max(...tableDetails.map((t) => t.total_bytes), 1)
    : Math.max(...Object.values(data.table_sizes || {}), 1);

  const heapUsed = data.server?.memory_heap_used ?? 0;
  const heapTotal = data.server?.memory_heap_total ?? 1;
  const heapPct = Math.min(100, Math.round((heapUsed / heapTotal) * 100));

  const totalMessages24h = data.activity_24h?.messages_total ?? data.messages_24h ?? 0;
  const activeUsers24h = data.activity_24h?.active_users ?? data.active_users_24h ?? 0;

  return (
    <div className="space-y-6">
      {/* Top Header / Actions Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold leading-tight flex items-center gap-2">
              System Infrastructure & Health
              <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium">
                Operational
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live telemetry across PostgreSQL 18, Node.js runtime process, channel webhooks, and data storage.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-8 gap-1.5 text-xs font-medium"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            {isFetching ? "Refreshing..." : "Refresh Status"}
          </Button>
        </div>
      </div>

      {/* Primary Infrastructure Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Database Metric Card */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-primary" />
                PostgreSQL DB
              </span>
              <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 bg-emerald-500/10 text-[10px]">
                {data.database?.ping_ms ?? 0} ms ping
              </Badge>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">
              {fmtBytes(totalDbBytes)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {data.database?.version || "PostgreSQL 18.0"}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t text-[11px] text-muted-foreground flex items-center justify-between">
            <span>Cache Hit: <strong className="text-foreground">{data.database?.cache_hit_ratio ?? 99.9}%</strong></span>
            <span>Pool Clients: <strong className="text-foreground">{data.database?.active_connections ?? 1}</strong></span>
          </div>
        </Card>

        {/* Node.js Runtime Card */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-primary" />
                Server Runtime
              </span>
              <Badge variant="outline" className="text-[10px]">
                {data.server?.node_version || "Node.js"}
              </Badge>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">
              {fmtUptime(data.server?.uptime_seconds)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Process Uptime
            </div>
          </div>
          <div className="mt-4 pt-3 border-t">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1.5">
              <span>Heap: {fmtBytes(heapUsed)} / {fmtBytes(heapTotal)}</span>
              <span>RSS: {fmtBytes(data.server?.memory_rss ?? 0)}</span>
            </div>
            <Progress value={heapPct} className="h-1.5" />
          </div>
        </Card>

        {/* Webhooks & Channel Telemetry */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-primary" />
                Webhooks (24h)
              </span>
              <Badge variant={webhookRate >= 98 ? "default" : "destructive"} className="text-[10px]">
                {webhookRate.toFixed(1)}% success
              </Badge>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">
              {(data.webhooks_24h?.total ?? 0).toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Total inbound webhook events
            </div>
          </div>
          <div className="mt-4 pt-3 border-t">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1.5">
              <span>{data.webhooks_telemetry_24h?.channel_inbound ?? data.webhooks_24h.total} channels</span>
              <span className="text-destructive font-medium">{data.webhooks_24h.failed} failed</span>
            </div>
            <Progress value={webhookRate} className="h-1.5" />
          </div>
        </Card>

        {/* Messages Volume Card */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
                <MessageCircle className="h-3.5 w-3.5 text-primary" />
                Messages (24h)
              </span>
              <Badge variant="secondary" className="text-[10px]">
                {data.activity_24h?.active_conversations ?? 0} active chats
              </Badge>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">
              {totalMessages24h.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Inbound & outbound platform throughput
            </div>
          </div>
          <div className="mt-4 pt-3 border-t text-[11px] text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1">
              <ArrowDownLeft className="h-3 w-3 text-emerald-500" />
              {data.activity_24h?.messages_inbound ?? 0} in
            </span>
            <span className="flex items-center gap-1">
              <ArrowUpRight className="h-3 w-3 text-blue-500" />
              {data.activity_24h?.messages_outbound ?? 0} out
            </span>
            <span className="flex items-center gap-1">
              <Bot className="h-3 w-3 text-purple-500" />
              {data.activity_24h?.messages_ai ?? 0} AI
            </span>
          </div>
        </Card>
      </div>

      {/* Secondary Row: Users, AI Engine, and Automations */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" />
              Users & Activity (24h)
            </span>
            <Badge variant="secondary" className="text-[10px]">
              {data.signups_24h} new signup{data.signups_24h === 1 ? "" : "s"}
            </Badge>
          </div>
          <div className="mt-3 text-2xl font-bold">{activeUsers24h}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Active users interacting with the platform today
          </div>
          <div className="mt-3 pt-3 border-t text-[11px] text-muted-foreground">
            Total base: <strong className="text-foreground">{data.activity_24h?.total_users ?? 0}</strong> registered users across <strong className="text-foreground">{data.activity_24h?.total_workspaces ?? 0}</strong> workspaces.
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-purple-500" />
              AI Intelligence (24h)
            </span>
            <Badge variant="outline" className="text-[10px] text-purple-600 border-purple-500/30 bg-purple-500/10">
              {data.activity_24h?.messages_ai ?? 0} AI Replies
            </Badge>
          </div>
          <div className="mt-3 text-2xl font-bold">
            {(data.activity_24h?.ai_tokens ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Tokens processed in last 24 hours
          </div>
          <div className="mt-3 pt-3 border-t text-[11px] text-muted-foreground flex items-center justify-between">
            <span>Estimated Cost: <strong className="text-foreground">${(data.activity_24h?.ai_cost_usd ?? 0).toFixed(4)} USD</strong></span>
            <span>Avg: <strong className="text-foreground">{data.activity_24h?.messages_ai ? Math.round((data.activity_24h.ai_tokens || 0) / data.activity_24h.messages_ai) : 0} tok/msg</strong></span>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-muted-foreground font-medium flex items-center gap-1.5">
              <Bot className="h-3.5 w-3.5 text-blue-500" />
              Automations & Jobs (24h)
            </span>
            {hasAutomations ? (
              <Badge variant={autoRate >= 95 ? "default" : "destructive"} className="text-[10px]">
                {autoRate.toFixed(1)}% success
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground text-[10px]">
                No jobs queued
              </Badge>
            )}
          </div>
          <div className="mt-3 text-2xl font-bold">{data.automation_runs_24h.total}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Automation rule executions in last 24 hours
          </div>
          <div className="mt-3 pt-3 border-t text-[11px] text-muted-foreground">
            {data.automation_runs_24h.failed > 0 ? (
              <span className="text-destructive font-medium">{data.automation_runs_24h.failed} execution failures detected</span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 inline" /> Automation pipeline clean & ready
              </span>
            )}
          </div>
        </Card>
      </div>

      {/* Connected Channel Integrations Overview */}
      {data.channels_summary && data.channels_summary.length > 0 && (
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Plug className="h-4 w-4 text-primary" />
                Connected Messaging Channels
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Active customer communication gateways handling live incoming webhooks and dispatching replies.
              </p>
            </div>
            <Badge variant="secondary" className="text-xs">
              {data.channels_summary.reduce((acc, c) => acc + c.connected, 0)} Connected Gateways
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {data.channels_summary.map((ch) => {
              const displayName = ch.provider === "messenger"
                ? "Facebook Messenger"
                : ch.provider === "webchat"
                ? "Website Live Chat"
                : ch.provider === "whatsapp"
                ? "WhatsApp Business"
                : ch.provider === "tiktok"
                ? "TikTok Direct"
                : ch.provider === "youtube"
                ? "YouTube Automation"
                : ch.provider;

              return (
                <div key={ch.provider} className="rounded-lg border p-3 bg-card/60 hover:bg-card transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold capitalize truncate">{displayName}</span>
                    <Badge variant={ch.suspended > 0 ? "secondary" : "outline"} className="text-[10px]">
                      {ch.total} Total
                    </Badge>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> {ch.connected} Active
                    </span>
                    {ch.suspended > 0 && (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        {ch.suspended} Suspended
                      </span>
                    )}
                    {ch.error > 0 && (
                      <span className="text-destructive font-medium">
                        {ch.error} Error
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Database Tables & Storage Registry */}
      <Card className="p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Database className="h-4 w-4 text-primary" />
              PostgreSQL Table Storage & Live Row Count Registry
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live statistics from PostgreSQL catalog (`pg_stat_user_tables`) including table tuples, heap storage, and index footprint.
            </p>
          </div>
          <Badge variant="outline" className="text-xs font-mono self-start sm:self-auto">
            {fmtBytes(totalDbBytes)} Database Total
          </Badge>
        </div>

        {tableDetails.length > 0 ? (
          <div className="rounded-md border overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b">
                <tr>
                  <th className="p-3 text-left font-medium">Table Name</th>
                  <th className="p-3 text-right font-medium">Live Rows</th>
                  <th className="p-3 text-right font-medium">Table Data</th>
                  <th className="p-3 text-right font-medium">Indexes</th>
                  <th className="p-3 text-right font-medium">Total Size</th>
                  <th className="p-3 text-left font-medium w-40">Share of Database</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tableDetails.map((t) => {
                  const dbPct = ((t.total_bytes / totalDbBytes) * 100).toFixed(1);
                  const relativePct = (t.total_bytes / maxTableBytes) * 100;
                  return (
                    <tr key={t.table_name} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-mono font-medium text-foreground">
                        {t.table_name}
                      </td>
                      <td className="p-3 text-right font-mono font-semibold">
                        {t.row_count.toLocaleString()}
                      </td>
                      <td className="p-3 text-right font-mono text-muted-foreground">
                        {fmtBytes(t.table_bytes)}
                      </td>
                      <td className="p-3 text-right font-mono text-muted-foreground">
                        {fmtBytes(t.index_bytes)}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-foreground">
                        {fmtBytes(t.total_bytes)}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <Progress value={relativePct} className="h-1.5 flex-1" />
                          <span className="text-[11px] font-mono text-muted-foreground w-11 text-right">
                            {dbPct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-3">
            {Object.entries(data.table_sizes || {}).map(([name, size]) => {
              const numSize = Number(size);
              const relativePct = (numSize / maxTableBytes) * 100;
              const dbPct = ((numSize / totalDbBytes) * 100).toFixed(1);
              return (
                <div key={name}>
                  <div className="flex items-center justify-between text-xs">
                    <code className="font-semibold text-foreground">{name}</code>
                    <span className="text-muted-foreground">{fmtBytes(numSize)} · {dbPct}% of DB</span>
                  </div>
                  <Progress value={relativePct} className="mt-1.5 h-1.5" />
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

/* =============== AUDIT =============== */

function AuditTab() {
  const { data = [], isLoading } = useAdminAuditLogs();
  const [search, setSearch] = useState("");
  const allLogs = data as Array<{
    id: string;
    created_at: string;
    actor_email: string | null;
    workspace_name: string | null;
    action: string;
    target: string | null;
    metadata: Record<string, unknown> | null;
  }>;

  const filteredLogs = useMemo(() => {
    if (!search.trim()) return allLogs;
    const q = search.toLowerCase();
    return allLogs.filter((a) =>
      (a.actor_email && a.actor_email.toLowerCase().includes(q)) ||
      (a.workspace_name && a.workspace_name.toLowerCase().includes(q)) ||
      (a.action && a.action.toLowerCase().includes(q)) ||
      (a.target && a.target.toLowerCase().includes(q))
    );
  }, [allLogs, search]);

  if (isLoading) return <Spinner />;
  return (
    <Card>
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm font-medium">
          Recent activity · {filteredLogs.length} of {allLogs.length} events
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search actor, action, workspace…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 pr-7 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="max-h-[600px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-secondary/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3 text-left font-medium">When</th>
              <th className="p-3 text-left font-medium">Actor</th>
              <th className="p-3 text-left font-medium">Workspace</th>
              <th className="p-3 text-left font-medium">Action</th>
              <th className="p-3 text-left font-medium">Target / Detail</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.map((a) => (
              <tr key={a.id} className="border-t hover:bg-muted/20">
                <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">
                    {format(new Date(a.created_at), "dd MMM yyyy")}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {format(new Date(a.created_at), "HH:mm:ss")}
                  </div>
                </td>
                <td className="p-3 text-xs font-medium">{a.actor_email ?? "—"}</td>
                <td className="p-3 text-xs">{a.workspace_name ?? "—"}</td>
                <td className="p-3">
                  <Badge variant="outline" className="text-xs font-mono font-medium">
                    {a.action}
                  </Badge>
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">{a.target ?? "—"}</div>
                  {a.metadata && Object.keys(a.metadata).length > 0 && (
                    <div className="mt-0.5 max-w-xs truncate font-mono text-[10px] text-muted-foreground/80" title={JSON.stringify(a.metadata)}>
                      {JSON.stringify(a.metadata)}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filteredLogs.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-sm text-muted-foreground">
                {search ? "No matching audit events found." : "No audit events yet."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* =============== PLATFORM OWNERS =============== */

function CurrentOwnerCard() {
  const { profile, user } = useOrbit();
  const [copied, setCopied] = useState(false);

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "Super Admin";
  const initials = (displayName || "SA")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const handleCopyId = () => {
    if (!user?.id) return;
    navigator.clipboard.writeText(user.id);
    setCopied(true);
    toast.success("Account ID copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card className="flex flex-col justify-between p-6 space-y-5">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold leading-none">Active Admin Account</h3>
              <p className="text-xs text-muted-foreground">
                Details and session credentials for your signed-in account.
              </p>
            </div>
          </div>
          <Badge variant="default" className="gap-1 font-semibold shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Active Session
          </Badge>
        </div>

        {/* Profile Card Banner */}
        <div className="flex items-center gap-3.5 rounded-xl border bg-secondary/30 p-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-primary via-indigo-600 to-violet-500 text-sm font-bold text-white shadow-xs">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground text-sm truncate">{displayName}</span>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0">Owner</Badge>
            </div>
            <div className="text-xs text-muted-foreground truncate">{user?.email ?? "—"}</div>
          </div>
        </div>

        {/* Role Privileges Banner */}
        <div className="rounded-lg border bg-background/50 px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">Role Privileges</span>
          <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Super Admin
          </div>
        </div>

        {/* Account ID / UUID with copy button */}
        <div className="rounded-lg border bg-background/50 px-3.5 py-2.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">User ID</span>
            <button
              type="button"
              onClick={handleCopyId}
              className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  <span className="text-emerald-500 font-medium">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div className="font-mono text-[11px] text-muted-foreground truncate select-all">
            {user?.id ?? "—"}
          </div>
        </div>
      </div>

      {/* Security notice footer */}
      <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 font-medium text-foreground mb-1">
          <Shield className="h-3.5 w-3.5 text-primary" />
          <span>Security Protocol</span>
        </div>
        <p className="text-[11px] leading-relaxed">
          As a Platform Owner, you have complete authority over all workspaces and platform operations. Ensure your credentials remain confidential.
        </p>
      </div>
    </Card>
  );
}

function AdminsTab() {
  const { data = [], isLoading } = usePlatformAdmins();
  const { data: myRole } = usePlatformRole();
  const revoke = useRevokePlatformAdmin();
  const create = useCreatePlatformAdmin();
  const isSuper = myRole?.roles.includes("super_admin") ?? false;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", fullName: "" });

  const adminRows = data as Array<{ id: string; user_id: string; email: string; full_name: string | null; role: string; created_at: string; }>;
  const admins = useMemo(() => {
    const byUser = new Map<string, {
      user_id: string;
      email: string;
      full_name: string | null;
      id: string;
      created_at: string;
    }>();
    for (const row of adminRows) {
      if (!byUser.has(row.user_id)) {
        byUser.set(row.user_id, {
          user_id: row.user_id,
          email: row.email,
          full_name: row.full_name,
          id: row.id,
          created_at: row.created_at,
        });
      }
    }
    return Array.from(byUser.values()).sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }, [adminRows]);

  return (
    <div className="space-y-6">
      {/* Top 2-column grid: Active Admin Account on the left, Change Password on the right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CurrentOwnerCard />
        <ChangePasswordCard
          className="max-w-none w-full"
          title="Change Platform Owner Password"
          description="Update your super admin dashboard account password to maintain command center security."
        />
      </div>

      <Card>
        <div className="flex items-center justify-between border-b p-3">
          <div className="text-sm font-medium">Platform owners ({admins.length})</div>
          {isSuper && (
            <Button size="sm" onClick={() => setOpen(true)}>
              <ShieldCheck className="mr-2 h-4 w-4" /> Create owner
            </Button>
          )}
        </div>

        {!isSuper && (
          <div className="border-b bg-secondary/30 p-3 text-xs text-muted-foreground">
            Only owners can create or remove platform owners.
          </div>
        )}

        {isLoading && <div className="p-8 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></div>}
        {admins.map((pa, idx) => {
          const isPrimary = idx === 0;
          const canRemove = isSuper && !isPrimary && admins.length > 1;

          return (
            <div key={pa.user_id} className="flex flex-wrap items-center justify-between gap-4 border-t p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{pa.full_name ?? pa.email.split("@")[0]}</span>
                  {isPrimary && (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      Primary
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{pa.email}</div>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={isPrimary ? "default" : "secondary"}>
                  {isPrimary ? "Primary Owner" : "Owner"}
                </Badge>
                {canRemove && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={revoke.isPending}
                    onClick={() => {
                      if (confirm(`Remove owner access for ${pa.email}?`)) {
                        revoke.mutate({ userId: pa.user_id, role: "super_admin" });
                      }
                    }}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                  </Button>
                )}
              </div>
            </div>
          );
        })}

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create platform owner</DialogTitle>
              <DialogDescription>
                This creates a brand-new owner account with full access to the Command Center.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium">Full name</label>
                <Input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} placeholder="Faruk Hasan" />
              </div>
              <div>
                <label className="text-xs font-medium">Email</label>
                <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="owner@orbit.app" />
              </div>
              <div>
                <label className="text-xs font-medium">Temporary password</label>
                <Input type="text" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="At least 8 characters" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button
                disabled={create.isPending || !form.email || form.password.length < 8}
                onClick={() => create.mutate(
                  { email: form.email, password: form.password, fullName: form.fullName || undefined, role: "super_admin" },
                  { onSuccess: () => { setOpen(false); setForm({ email: "", password: "", fullName: "" }); } },
                )}
              >
                {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Create owner
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Card>
    </div>
  );
}


/* eslint-disable @typescript-eslint/no-unused-vars */
// Referenced via imports above but only used in future extensions:
const _unused = { Percent };

/* ─── Social channels (Meta / WhatsApp / Messenger / Instagram) ─── */

function SocialMetaTab() {
  return <MetaAppConfigCard />;
}

function SocialOverviewTab() {
  const { data, isLoading } = useSocialAdminOverview();
  const { data: settings } = usePlatformSettings();
  const configured = !!settings?.meta_app_id?.value && !!settings?.meta_app_secret?.value;
  if (isLoading) return <Spinner />;
  if (!data) return <Card className="p-8 text-sm text-muted-foreground">No social data yet.</Card>;

  const providerMeta: Record<string, { label: string; hue: string }> = {
    whatsapp: { label: "WhatsApp", hue: "text-emerald-500" },
    messenger: { label: "Messenger", hue: "text-blue-500" },
    instagram: { label: "Instagram", hue: "text-fuchsia-500" },
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Meta app" value={configured ? "Configured" : "Not set"} icon={Plug} tone={configured ? "ok" : "bad"} />
        <MiniStat label="Total connections" value={data.total.toLocaleString()} icon={MessageCircle} />
        <MiniStat label="Connected" value={data.connected.toLocaleString()} icon={ShieldCheck} tone="ok" />
        <MiniStat label="Errors" value={data.errors.toLocaleString()} icon={AlertTriangle} tone={data.errors ? "bad" : "default"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {(Object.entries(data.by_provider) as Array<[string, { total: number; connected: number; error: number }]>).map(([key, stats]) => {
          const meta = providerMeta[key] ?? { label: key, hue: "text-muted-foreground" };
          return (
            <Card key={key} className="p-5">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">{meta.label}</div>
                <MessageCircle className={cn("h-4 w-4", meta.hue)} />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-lg font-semibold">{stats.total}</div>
                  <div className="text-[11px] text-muted-foreground">Total</div>
                </div>
                <div>
                  <div className="text-lg font-semibold text-emerald-600">{stats.connected}</div>
                  <div className="text-[11px] text-muted-foreground">Connected</div>
                </div>
                <div>
                  <div className="text-lg font-semibold text-red-500">{stats.error}</div>
                  <div className="text-[11px] text-muted-foreground">Errors</div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Connected Channels Tab (Super Admin Moderation & Security) ─── */

function ConnectedChannelsTab() {
  const { data, isLoading, refetch, isFetching } = useAdminConnectedChannels();
  const toggleSuspension = useToggleChannelSuspension();

  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [pauseTarget, setPauseTarget] = useState<AdminConnectedChannelRow | null>(null);
  const [pauseReason, setPauseReason] = useState("");
  const [detailTarget, setDetailTarget] = useState<AdminConnectedChannelRow | null>(null);

  const allChannels: AdminConnectedChannelRow[] = data?.rows ?? [];

  const filteredChannels = useMemo(() => {
    return allChannels.filter((c) => {
      if (providerFilter !== "all" && c.provider !== providerFilter) return false;
      if (statusFilter === "connected" && (c.status !== "connected" || c.is_suspended)) return false;
      if (statusFilter === "suspended" && !c.is_suspended) return false;
      if (statusFilter === "disconnected" && c.status !== "disconnected") return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesName = c.display_name.toLowerCase().includes(q);
        const matchesExtId = c.external_account_id?.toLowerCase().includes(q) ?? false;
        const matchesWsName = c.workspace_name.toLowerCase().includes(q);
        const matchesWsSlug = c.workspace_slug.toLowerCase().includes(q);
        const matchesOwner = c.owner_email?.toLowerCase().includes(q) ?? false;
        if (!matchesName && !matchesExtId && !matchesWsName && !matchesWsSlug && !matchesOwner) {
          return false;
        }
      }

      return true;
    });
  }, [allChannels, providerFilter, statusFilter, search]);

  const totalCount = allChannels.length;
  const activeCount = allChannels.filter((c) => c.status === "connected" && !c.is_suspended).length;
  const suspendedCount = allChannels.filter((c) => c.is_suspended).length;
  const uniqueProviders = Array.from(new Set(allChannels.map((c) => c.provider))).length;

  const handleResume = async (channel: AdminConnectedChannelRow) => {
    if (!confirm(`Are you sure you want to lift the suspension for "${channel.display_name}"? This will resume all channel activities.`)) {
      return;
    }
    await toggleSuspension.mutateAsync({
      integrationId: channel.id,
      suspend: false,
    });
  };

  const handleConfirmPause = async () => {
    if (!pauseTarget) return;
    await toggleSuspension.mutateAsync({
      integrationId: pauseTarget.id,
      suspend: true,
      reason: pauseReason.trim() || undefined,
    });
    setPauseTarget(null);
    setPauseReason("");
  };

  const copy = (val: string, label = "Copied") => {
    navigator.clipboard.writeText(val);
    toast.success(label);
  };

  const QUICK_REASONS = [
    "Policy violation: Abusive or spam content",
    "Misleading or fraudulent representation",
    "Suspected unauthorized account compromise",
    "Violation of Meta Platform Terms",
    "Platform administrator security review",
  ];

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-5">
      {/* KPI stats strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat
          label="Total Channels"
          value={String(totalCount)}
          icon={Radio}
        />
        <MiniStat
          label="Active Channels"
          value={String(activeCount)}
          icon={CheckCircle2}
          tone="ok"
        />
        <MiniStat
          label="Paused by Admin"
          value={String(suspendedCount)}
          icon={AlertTriangle}
          tone={suspendedCount > 0 ? "warn" : "default"}
        />
        <MiniStat
          label="Channel Types"
          value={`${uniqueProviders} Providers`}
          icon={Globe}
        />
      </div>

      {/* Main card */}
      <Card className="p-0">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold">Workspace Connected Channels</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Monitor, audit, and pause all external social accounts, pages, and web chat widgets across all user workspaces.
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-8 gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            Refresh
          </Button>
        </div>

        {/* Filter bar */}
        <div className="flex flex-col gap-3 border-b bg-muted/20 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by channel name, page ID, workspace, or owner email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={providerFilter} onValueChange={setProviderFilter}>
              <SelectTrigger className="h-8 w-[150px] text-xs">
                <SelectValue placeholder="All Channels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Channels</SelectItem>
                <SelectItem value="messenger">Facebook Pages</SelectItem>
                <SelectItem value="instagram">Instagram</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="webchat">Web Chat</SelectItem>
                <SelectItem value="tiktok">TikTok</SelectItem>
                <SelectItem value="youtube">YouTube</SelectItem>
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-[150px] text-xs">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="connected">Active Only</SelectItem>
                <SelectItem value="suspended">Paused by Admin</SelectItem>
                <SelectItem value="disconnected">Disconnected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Channels list table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Channel / Provider</th>
                <th className="p-3 font-medium">Account / Page Details</th>
                <th className="p-3 font-medium">Workspace & Owner</th>
                <th className="p-3 font-medium">Status & Governance</th>
                <th className="p-3 font-medium">Connected</th>
                <th className="p-3 text-right font-medium">Super Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredChannels.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-muted-foreground">
                    {search || providerFilter !== "all" || statusFilter !== "all"
                      ? "No channels matched the filter criteria."
                      : "No connected channels found."}
                  </td>
                </tr>
              )}
              {filteredChannels.map((c) => {
                const prov = c.provider;
                const isMessenger = prov === "messenger";
                const isInstagram = prov === "instagram";
                const isWhatsApp = prov === "whatsapp";
                const isWebChat = prov === "webchat";
                const isTikTok = prov === "tiktok";
                const isYouTube = prov === "youtube";

                const providerLabel = isMessenger
                  ? "Facebook Page"
                  : isInstagram
                    ? "Instagram"
                    : isWhatsApp
                      ? "WhatsApp"
                      : isWebChat
                        ? "Web Chat"
                        : isTikTok
                          ? "TikTok"
                          : isYouTube
                            ? "YouTube"
                            : prov;

                const badgeClass = isMessenger
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : isInstagram
                    ? "border-pink-500/30 bg-pink-500/10 text-pink-600 dark:text-pink-400"
                    : isWhatsApp
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : isWebChat
                        ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                        : isTikTok
                          ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
                          : isYouTube
                            ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                            : "border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-400";

                return (
                  <tr
                    key={c.id}
                    className={cn(
                      "border-t transition",
                      c.is_suspended && "bg-red-500/[0.03]",
                    )}
                  >
                    {/* Provider */}
                    <td className="p-3">
                      <Badge variant="outline" className={cn("text-[11px] font-medium capitalize", badgeClass)}>
                        {providerLabel}
                      </Badge>
                    </td>

                    {/* Account Name & ID */}
                    <td className="p-3">
                      <div className="font-medium text-foreground">{c.display_name}</div>
                      {c.external_account_id && (
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                          <span className="truncate max-w-[200px]" title={c.external_account_id}>
                            ID: {c.external_account_id}
                          </span>
                          <button
                            onClick={() => copy(c.external_account_id!, "ID copied")}
                            className="text-muted-foreground hover:text-foreground"
                            title="Copy ID"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </td>

                    {/* Workspace & Owner */}
                    <td className="p-3">
                      <div className="font-medium text-foreground">{c.workspace_name}</div>
                      {c.owner_email ? (
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {c.owner_email}
                        </div>
                      ) : (
                        <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          ws: {c.workspace_id.slice(0, 8)}…
                        </div>
                      )}
                    </td>

                    {/* Status & Compliance */}
                    <td className="p-3">
                      {c.is_suspended ? (
                        <div>
                          <Badge variant="outline" className="border-red-500/40 bg-red-500/10 text-red-600 text-[11px] font-medium gap-1 whitespace-nowrap">
                            <AlertTriangle className="h-3 w-3" />
                            Paused by Admin
                          </Badge>
                          {c.suspend_reason && (
                            <div
                              className="mt-1 text-[11px] text-red-600/90 dark:text-red-400/90 max-w-[220px] truncate"
                              title={c.suspend_reason}
                            >
                              Reason: {c.suspend_reason}
                            </div>
                          )}
                          {c.suspended_at && (
                            <div className="text-[10px] text-muted-foreground">
                              {formatDistanceToNowStrict(new Date(c.suspended_at))} ago
                            </div>
                          )}
                        </div>
                      ) : c.status === "connected" ? (
                        <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 text-[11px] font-medium">
                          Active
                        </Badge>
                      ) : (
                        <div>
                          <Badge variant="secondary" className="text-[11px] font-medium">
                            {c.status}
                          </Badge>
                          {c.last_error && (
                            <div className="mt-1 text-[10px] text-red-500 max-w-[180px] truncate" title={c.last_error}>
                              {c.last_error}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Connected time */}
                    <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                      {c.connected_at
                        ? `${formatDistanceToNowStrict(new Date(c.connected_at))} ago`
                        : c.created_at
                          ? `${formatDistanceToNowStrict(new Date(c.created_at))} ago`
                          : "—"}
                    </td>

                    {/* Actions */}
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {c.is_suspended ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 gap-1"
                            onClick={() => handleResume(c)}
                            disabled={toggleSuspension.isPending}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Resume Channel
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-amber-500/30 text-amber-600 hover:bg-amber-500/10 hover:text-amber-700 dark:text-amber-400 gap-1"
                            onClick={() => {
                              setPauseTarget(c);
                              setPauseReason("");
                            }}
                            disabled={toggleSuspension.isPending}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Pause Channel
                          </Button>
                        )}

                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="View channel details"
                          onClick={() => setDetailTarget(c)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pause Confirmation Dialog */}
      <Dialog open={!!pauseTarget} onOpenChange={(open) => !open && setPauseTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Pause & Suspend Channel
            </DialogTitle>
            <DialogDescription>
              Pausing this channel halts all messaging activity, hides incoming conversations/posts from the user's workspace, and locks the Disconnect button in their settings.
            </DialogDescription>
          </DialogHeader>

          {pauseTarget && (
            <div className="space-y-4 py-2">
              <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Account Name:</span>
                  <span className="font-semibold text-foreground">{pauseTarget.display_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Provider:</span>
                  <span className="font-medium capitalize">{pauseTarget.provider}</span>
                </div>
                {pauseTarget.external_account_id && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Account / Page ID:</span>
                    <span className="font-mono text-muted-foreground">{pauseTarget.external_account_id}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Workspace:</span>
                  <span className="font-medium text-foreground">{pauseTarget.workspace_name}</span>
                </div>
                {pauseTarget.owner_email && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Owner:</span>
                    <span>{pauseTarget.owner_email}</span>
                  </div>
                )}
              </div>

              <div>
                <Label className="text-xs font-semibold">Select or Enter Reason for Suspension:</Label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setPauseReason(r)}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] transition",
                        pauseReason === r
                          ? "border-primary bg-primary text-primary-foreground font-medium"
                          : "border-border hover:bg-muted text-muted-foreground",
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <Textarea
                  placeholder="Explain why this channel is being paused (e.g. policy violations, abusive spam, security investigation)..."
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="mt-2 text-xs min-h-[70px]"
                  maxLength={500}
                />
              </div>

              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                <div className="font-semibold flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  What the workspace owner will see:
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                  Their account settings will display an alert badge with your note advising them that the channel has been suspended by administration and instructing them to contact <strong>support@orbitchatbot.com</strong>. The Disconnect button will be disabled to keep the record secure.
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPauseTarget(null)}
              disabled={toggleSuspension.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleConfirmPause}
              disabled={toggleSuspension.isPending}
              className="gap-1.5"
            >
              {toggleSuspension.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirm Pause Channel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Details Dialog */}
      <Dialog open={!!detailTarget} onOpenChange={(open) => !open && setDetailTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-primary" />
              Channel Details
            </DialogTitle>
            <DialogDescription>
              Complete metadata and connection diagnostics.
            </DialogDescription>
          </DialogHeader>

          {detailTarget && (
            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                <div>
                  <span className="text-muted-foreground">ID:</span>
                  <div className="font-mono text-[11px] truncate">{detailTarget.id}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Provider:</span>
                  <div className="font-medium capitalize">{detailTarget.provider}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Account Name:</span>
                  <div className="font-medium truncate">{detailTarget.display_name}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">External ID:</span>
                  <div className="font-mono text-[11px] truncate">{detailTarget.external_account_id ?? "—"}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Workspace:</span>
                  <div className="font-medium truncate">{detailTarget.workspace_name}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Owner Email:</span>
                  <div className="font-medium truncate">{detailTarget.owner_email ?? "—"}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Status:</span>
                  <div>
                    <Badge variant="outline" className={detailTarget.is_suspended ? "text-red-600 border-red-500/30" : "text-emerald-600 border-emerald-500/30"}>
                      {detailTarget.is_suspended ? "Paused by Admin" : detailTarget.status}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Connected:</span>
                  <div className="text-[11px]">
                    {detailTarget.connected_at ? format(new Date(detailTarget.connected_at), "yyyy-MM-dd HH:mm") : "—"}
                  </div>
                </div>
              </div>

              {detailTarget.is_suspended && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3">
                  <div className="font-semibold text-red-700 dark:text-red-300">Suspension Details</div>
                  <div className="mt-1 text-red-600 dark:text-red-400">
                    Reason: {detailTarget.suspend_reason ?? "None specified"}
                  </div>
                  {detailTarget.suspended_at && (
                    <div className="mt-0.5 text-[10px] text-muted-foreground">
                      Paused on: {format(new Date(detailTarget.suspended_at), "yyyy-MM-dd HH:mm:ss")}
                    </div>
                  )}
                </div>
              )}

              <div>
                <span className="font-semibold text-muted-foreground">Raw Metadata</span>
                <pre className="mt-1 max-h-40 overflow-auto rounded-md border bg-muted/40 p-2.5 font-mono text-[11px]">
                  {JSON.stringify(detailTarget.metadata, null, 2)}
                </pre>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetailTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SocialAccountsTab() {
  const { data, isLoading } = useSocialAdminOverview();
  if (isLoading) return <Spinner />;
  const rows = (data?.recent ?? []) as Array<{
    id: string; provider: string; status: string;
    external_account_id: string | null; display_name: string | null;
    last_error: string | null; connected_at: string | null; workspace_id: string;
  }>;
  return (
    <Card className="p-0">
      <div className="border-b p-4">
        <div className="text-sm font-semibold">Recent connections</div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          Latest 10 social channel connections across all workspaces.
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="p-3 font-medium">Provider</th>
            <th className="p-3 font-medium">Account</th>
            <th className="p-3 font-medium">Status</th>
            <th className="p-3 font-medium">Workspace</th>
            <th className="p-3 font-medium">Connected</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No connections yet.</td></tr>
          )}
          {rows.map((r) => (
            <tr key={r.id} className="border-t">
              <td className="p-3 capitalize font-medium">{r.provider}</td>
              <td className="p-3">
                <div className="font-medium">{r.display_name ?? "—"}</div>
                <div className="text-xs text-muted-foreground font-mono">{r.external_account_id ?? "—"}</div>
              </td>
              <td className="p-3">
                <Badge
                  variant={r.status === "connected" ? "default" : "secondary"}
                  className={r.status === "connected" ? "bg-emerald-500/15 text-emerald-600" : r.status === "error" ? "bg-red-500/15 text-red-600" : ""}
                >
                  {r.status}
                </Badge>
                {r.last_error && (
                  <div className="mt-1 text-[11px] text-red-500 truncate max-w-[200px]" title={r.last_error}>{r.last_error}</div>
                )}
              </td>
              <td className="p-3 font-mono text-xs text-muted-foreground">{r.workspace_id.slice(0, 8)}…</td>
              <td className="p-3 text-xs text-muted-foreground">
                {r.connected_at ? `${formatDistanceToNowStrict(new Date(r.connected_at))} ago` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/* ─── Web chat widget ─── */

/* ─── Web chat widget monitoring & global controls ─── */

function WebchatOverviewTab() {
  const { data: widgets = [], isLoading: isWidgetsLoading } = useAdminWebChatWidgets();
  const { data: settings, isLoading: isSettingsLoading } = usePlatformSettings();
  const saveSetting = useSetPlatformSetting();
  const [search, setSearch] = useState("");

  const cur = settings ?? {};
  const isGloballyEnabled = cur.webchat_enabled?.value !== "false";
  const rateLimit = cur.webchat_rate_limit?.value ?? "60";

  const filtered = useMemo(() => {
    if (!search.trim()) return widgets;
    const q = search.toLowerCase();
    return widgets.filter(
      (w) =>
        w.website_url.toLowerCase().includes(q) ||
        w.allowed_hostname.toLowerCase().includes(q) ||
        w.workspace_name.toLowerCase().includes(q) ||
        (w.owner_email && w.owner_email.toLowerCase().includes(q)),
    );
  }, [widgets, search]);

  const toggleGlobal = async () => {
    const nextVal = isGloballyEnabled ? "false" : "true";
    await saveSetting.mutateAsync({
      key: "webchat_enabled",
      value: nextVal,
    });
    toast.success(nextVal === "true" ? "Web chat widgets enabled globally" : "Web chat widgets paused globally");
  };

  const copy = (val: string, msg = "Copied") => {
    navigator.clipboard.writeText(val);
    toast.success(msg);
  };

  if (isWidgetsLoading || isSettingsLoading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat
          label="Total Websites"
          value={String(widgets.length)}
          icon={Globe}
        />
        <MiniStat
          label="Global Service"
          value={isGloballyEnabled ? "Active Globally" : "Paused"}
          icon={Activity}
          tone={isGloballyEnabled ? "ok" : "warn"}
        />
        <MiniStat
          label="Rate Limit"
          value={`${rateLimit} msgs/min`}
          icon={ShieldCheck}
        />
        <MiniStat
          label="Connected Workspaces"
          value={String(new Set(widgets.map((w) => w.workspace_id)).size)}
          icon={Building2}
        />
      </div>

      {/* Master Switch Card */}
      <Card className="p-5 border-primary/20 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm">Global Web Chat Master Switch</span>
              <Badge
                variant={isGloballyEnabled ? "default" : "destructive"}
                className={isGloballyEnabled ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" : ""}
              >
                {isGloballyEnabled ? "Active" : "Disabled (Maintenance)"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {isGloballyEnabled
                ? "Live chat widgets across all connected client websites are currently accepting messages and routing to workspaces."
                : "Live chat widgets across all client websites are currently paused. Visitors will see an offline maintenance notice."}
            </p>
          </div>
          <Button
            size="sm"
            variant={isGloballyEnabled ? "outline" : "default"}
            className={isGloballyEnabled ? "text-destructive hover:bg-destructive/10" : "bg-emerald-600 text-white hover:bg-emerald-700"}
            disabled={saveSetting.isPending}
            onClick={toggleGlobal}
          >
            {saveSetting.isPending ? (
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            ) : isGloballyEnabled ? (
              <PowerOff className="mr-2 h-3.5 w-3.5" />
            ) : (
              <Power className="mr-2 h-3.5 w-3.5" />
            )}
            {isGloballyEnabled ? "Disable Globally" : "Enable Globally"}
          </Button>
        </div>
      </Card>

      {/* Connected Websites List */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="text-sm font-semibold">Connected Client Websites ({filtered.length})</div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live websites where workspaces have configured and embedded the Orbit Chat widget.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <Input
              placeholder="Search website, workspace, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-md border border-dashed p-8 text-center text-xs text-muted-foreground">
            {search ? "No connected websites match your search." : "No client websites have connected a Web Chat widget yet. When a workspace adds a website in Settings → Integrations, it will appear here."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="border-b text-left">
                  <th className="p-3 font-medium">Website / Hostname</th>
                  <th className="p-3 font-medium">Workspace</th>
                  <th className="p-3 font-medium">Owner</th>
                  <th className="p-3 font-medium">Site Key</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Connected</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((w) => (
                  <tr key={w.id} className="hover:bg-muted/30">
                    <td className="p-3">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Globe className="h-3.5 w-3.5 text-primary shrink-0" />
                        <a
                          href={w.website_url.startsWith("http") ? w.website_url : `https://${w.allowed_hostname}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline flex items-center gap-1 text-foreground"
                        >
                          {w.allowed_hostname || w.website_url}
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                        {w.display_name}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-foreground">{w.workspace_name}</div>
                      <div className="text-[11px] text-muted-foreground">{w.workspace_slug}</div>
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {w.owner_email ?? "—"}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="truncate max-w-[120px]">{w.site_key}</span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => copy(w.site_key, "Site Key copied")}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30">
                        {w.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {formatDistanceToNowStrict(new Date(w.created_at), { addSuffix: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function WebchatConfigTab() {
  const { data, isLoading } = usePlatformSettings();
  const save = useSetPlatformSetting();
  const cur = data ?? {};
  const [form, setForm] = useState({
    webchat_rate_limit: "",
    webchat_allowed_domains: "",
    webchat_offline_message: "",
  });

  const fields: Array<{
    key: keyof typeof form;
    label: string;
    placeholder?: string;
    hint?: string;
    type?: string;
    textarea?: boolean;
  }> = [
    { key: "webchat_rate_limit", label: "Global rate limit (messages / minute / visitor)", placeholder: "60", type: "number", hint: "Prevents spam and abusive traffic across all web chat widgets." },
    { key: "webchat_allowed_domains", label: "Allowed domain whitelist (comma separated)", placeholder: "Leave empty to allow all websites configured by workspaces", hint: "Optional. If set, only websites matching these domains can load the widget." },
    { key: "webchat_offline_message", label: "Global maintenance message", placeholder: "Web chat is temporarily offline for maintenance. Please check back shortly.", textarea: true, hint: "Message shown when the global master switch is turned off." },
  ];

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-base font-semibold">Web Chat Global Security & Controls</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Platform-wide security policies, rate limits, and fallback messages. Individual website customizations (colors, branding, welcome greetings) are managed by each workspace.
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {fields.map((f) => {
          const currentVal = cur[f.key]?.value ?? null;
          return (
            <div key={f.key} className={f.textarea ? "md:col-span-2" : undefined}>
              <Label className="text-xs">{f.label}</Label>
              {f.textarea ? (
                <textarea
                  className="mt-1 flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                  placeholder={currentVal ?? f.placeholder}
                  value={form[f.key]}
                  onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              ) : (
                <Input
                  className="mt-1 font-mono"
                  type={f.type ?? "text"}
                  placeholder={currentVal ?? f.placeholder}
                  value={form[f.key]}
                  onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              )}
              {f.hint && <div className="mt-1 text-[11px] text-muted-foreground">{f.hint}</div>}
              {currentVal && (
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Current: <span className="font-mono">{currentVal}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() =>
            setForm({
              webchat_rate_limit: "",
              webchat_allowed_domains: "",
              webchat_offline_message: "",
            })
          }
        >
          Reset form
        </Button>
        <Button
          disabled={save.isPending || isLoading || Object.values(form).every((v) => !v.trim())}
          onClick={async () => {
            for (const f of fields) {
              const v = form[f.key].trim();
              if (!v) continue;
              await save.mutateAsync({ key: f.key, value: v });
            }
            setForm({
              webchat_rate_limit: "",
              webchat_allowed_domains: "",
              webchat_offline_message: "",
            });
            toast.success("Web chat global settings saved");
          }}
        >
          {save.isPending ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
          Save settings
        </Button>
      </div>
    </Card>
  );
}

/* ─── Email admin sections ─── */

function EmailProviderTab() {
  return <EmailProviderCard />;
}

function EmailOverviewTab() {
  const { data, isLoading } = useEmailAdminOverview();
  const { data: settings } = usePlatformSettings();
  const activeProvider = settings?.email_active_provider?.value;
  const configured = !!activeProvider || (!!settings?.email_smtp_host?.value && !!settings?.email_smtp_from_address?.value);

  if (isLoading) return <Spinner />;
  if (!data) return <Card className="p-8 text-sm text-muted-foreground">No email data yet.</Card>;

  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat
          label="Provider"
          value={configured ? (activeProvider ? `${activeProvider.toUpperCase()} Active` : "Configured") : "Not set"}
          icon={Plug}
          tone={configured ? "ok" : "bad"}
        />
        <MiniStat label="Verified senders" value={`${data.senders_verified} / ${data.senders_total}`} icon={ShieldCheck} />
        <MiniStat label="Suppressions" value={data.suppressions_total.toLocaleString()} icon={Shield} />
        <MiniStat label="30d sends" value={data.last_30d.sent.toLocaleString()} icon={Mail} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="text-sm font-semibold">Last 30 days</div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Campaigns</div>
              <div className="mt-1 text-lg font-semibold">{data.last_30d.campaigns.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Opens</div>
              <div className="mt-1 text-lg font-semibold">{data.last_30d.opened.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">({pct(data.last_30d.open_rate)})</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Clicks</div>
              <div className="mt-1 text-lg font-semibold">{data.last_30d.clicked.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">({pct(data.last_30d.click_rate)})</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Sent</div>
              <div className="mt-1 text-lg font-semibold">{data.last_30d.sent.toLocaleString()}</div>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="text-sm font-semibold">Suppression breakdown</div>
          <div className="mt-4 space-y-2">
            {Object.keys(data.suppressions_by_reason).length === 0 && (
              <div className="text-xs text-muted-foreground">No suppressions yet.</div>
            )}
            {Object.entries(data.suppressions_by_reason).map(([reason, n]) => (
              <div key={reason} className="flex items-center justify-between text-sm">
                <span className="capitalize text-muted-foreground">{reason}</span>
                <Badge variant="secondary">{n}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <EmailSafetyPolicyCard />
    </div>
  );
}

function EmailSendersTab() {
  const { data, isLoading } = useEmailAdminOverview();
  if (isLoading) return <Spinner />;
  const rows = data?.recent_senders ?? [];
  return (
    <Card className="p-0">
      <div className="border-b p-4">
        <div className="flex items-center gap-2">
          <div className="text-sm font-semibold">Recent verified senders</div>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary hover:bg-primary/25 transition-colors cursor-pointer"
                title="Click to learn about Verified Senders"
              >
                !
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4 text-xs shadow-lg space-y-2">
              <div className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" />
                What is Verified Senders?
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Verified Senders are custom email addresses and sender identities that have completed domain authentication (DKIM, SPF, or verification codes).
              </p>
              <div className="space-y-1 pt-1.5 border-t border-border/50 text-[11px] text-muted-foreground">
                <div>• <strong className="text-foreground">Why it matters:</strong> Prevents marketing and transactional emails from being flagged as spam or rejected by inbox providers (Gmail, Outlook).</div>
                <div>• <strong className="text-foreground">Security:</strong> Ensures workspaces can only send emails from domains they legitimately own.</div>
                <div>• <strong className="text-foreground">Admin view:</strong> Displays verified sender records across all workspaces to monitor deliverability compliance.</div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          Latest 10 sender identities across all workspaces.
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="p-3 font-medium">From</th>
            <th className="p-3 font-medium">Status</th>
            <th className="p-3 font-medium">Workspace</th>
            <th className="p-3 font-medium">Added</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No senders yet.</td></tr>
          )}
          {rows.map((s) => (
            <tr key={s.id} className="border-t">
              <td className="p-3">
                <div className="font-medium">{s.from_name ?? s.from_email}</div>
                <div className="text-xs text-muted-foreground">{s.from_email}</div>
              </td>
              <td className="p-3">
                <Badge variant={s.verification_status === "verified" ? "default" : "secondary"}
                       className={s.verification_status === "verified" ? "bg-emerald-500/15 text-emerald-600" : ""}>
                  {s.verification_status}
                </Badge>
              </td>
              <td className="p-3 font-mono text-xs text-muted-foreground">{s.workspace_id.slice(0, 8)}…</td>
              <td className="p-3 text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(s.created_at))} ago</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function EmailSuppressionsTab() {
  const { data, isLoading } = useEmailAdminOverview();
  if (isLoading) return <Spinner />;
  const rows = data?.recent_suppressions ?? [];
  return (
    <Card className="p-0">
      <div className="border-b p-4">
        <div className="flex items-center gap-2">
          <div className="text-sm font-semibold">Recent suppressions</div>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary hover:bg-primary/25 transition-colors cursor-pointer"
                title="Click to learn about Suppressions"
              >
                !
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4 text-xs shadow-lg space-y-2">
              <div className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-primary" />
                What is Suppressions?
              </div>
              <p className="text-muted-foreground leading-relaxed">
                The Suppression list is an automated safety barrier containing recipient email addresses that must not receive any future emails.
              </p>
              <div className="space-y-1 pt-1.5 border-t border-border/50 text-[11px] text-muted-foreground">
                <div>• <strong className="text-foreground">Reasons:</strong> Hard bounces (invalid mailboxes), user unsubscribes (CAN-SPAM & GDPR compliance), and spam complaints.</div>
                <div>• <strong className="text-foreground">Protection:</strong> Prevents sending to bad addresses, protecting your domain and server IP reputation from getting blacklisted.</div>
                <div>• <strong className="text-foreground">Admin view:</strong> Displays the latest suppressed emails across all workspaces and why they were blocked.</div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          Bounces, complaints and unsubscribes — latest 10 across all workspaces.
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="p-3 font-medium">Email</th>
            <th className="p-3 font-medium">Reason</th>
            <th className="p-3 font-medium">Workspace</th>
            <th className="p-3 font-medium">When</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No suppressions.</td></tr>
          )}
          {rows.map((s) => (
            <tr key={s.id} className="border-t">
              <td className="p-3 font-mono text-xs">{s.email}</td>
              <td className="p-3"><Badge variant="secondary" className="capitalize">{s.reason}</Badge></td>
              <td className="p-3 font-mono text-xs text-muted-foreground">{s.workspace_id.slice(0, 8)}…</td>
              <td className="p-3 text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(s.created_at))} ago</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function EmailSafetyPolicyCard() {
  const { data: settings, isLoading } = usePlatformSettings();
  const setSetting = useSetPlatformSetting();

  const [dailyLimit, setDailyLimit] = useState("");
  const [ratePerSec, setRatePerSec] = useState("");
  const [bouncePausePct, setBouncePausePct] = useState("");

  useEffect(() => {
    if (settings) {
      setDailyLimit(
        String(settings.email_daily_limit_per_workspace?.value ?? settings.email_daily_cap_per_workspace?.value ?? "2500"),
      );
      setRatePerSec(String(settings.email_rate_per_second?.value ?? "10"));
      setBouncePausePct(String(settings.email_bounce_pause_threshold?.value ?? "15"));
    }
  }, [settings]);

  if (isLoading) return null;

  const handleSave = async () => {
    try {
      await Promise.all([
        setSetting.mutateAsync({ key: "email_daily_limit_per_workspace", value: dailyLimit.trim() || "2500" }),
        setSetting.mutateAsync({ key: "email_rate_per_second", value: ratePerSec.trim() || "10" }),
        setSetting.mutateAsync({ key: "email_bounce_pause_threshold", value: bouncePausePct.trim() || "15" }),
      ]);
      toast.success("Email safety & spam policies updated");
    } catch {
      // toast handled in hook
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between border-b pb-3">
        <div>
          <div className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Safety, Rate Limiting & Spam Protection Policies
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            Platform-wide automated guardrails enforced across all workspaces to protect IP reputation.
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <Label className="text-xs font-medium">Daily Limit per Workspace</Label>
          <Input
            className="mt-1 h-8"
            type="number"
            min="0"
            placeholder="2500"
            value={dailyLimit}
            onChange={(e) => setDailyLimit(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">Max marketing emails sent in a rolling 24h window.</p>
        </div>

        <div>
          <Label className="text-xs font-medium">Send Rate Limit (emails / sec)</Label>
          <Input
            className="mt-1 h-8"
            type="number"
            min="1"
            max="100"
            placeholder="10"
            value={ratePerSec}
            onChange={(e) => setRatePerSec(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">Throttling pacing per second to avoid ISP rate bans.</p>
        </div>

        <div>
          <Label className="text-xs font-medium">Auto-Pause Failure Threshold (%)</Label>
          <Input
            className="mt-1 h-8"
            type="number"
            min="1"
            max="100"
            placeholder="15"
            value={bouncePausePct}
            onChange={(e) => setBouncePausePct(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">Auto-pauses campaign if bounce/failure exceeds this %.</p>
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <Button size="sm" onClick={handleSave} disabled={setSetting.isPending}>
          {setSetting.isPending ? "Saving policies…" : "Save safety policies"}
        </Button>
      </div>
    </Card>
  );
}

function EmailDeliveryLogsTab() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const limit = 30;

  const { data, isLoading, refetch } = useAdminEmailDeliveryLogs({
    search: search.trim() || undefined,
    status: status !== "all" ? status : undefined,
    limit,
    offset: (page - 1) * limit,
  });

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const rows = data?.rows ?? [];

  const getStatusBadge = (st: string) => {
    switch (st) {
      case "delivered":
        return <Badge className="bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25 border-emerald-500/30">Delivered</Badge>;
      case "sent":
        return <Badge className="bg-blue-500/15 text-blue-600 hover:bg-blue-500/25 border-blue-500/30">Sent</Badge>;
      case "opened":
        return <Badge className="bg-indigo-500/15 text-indigo-600 hover:bg-indigo-500/25 border-indigo-500/30">Opened</Badge>;
      case "clicked":
        return <Badge className="bg-violet-500/15 text-violet-600 hover:bg-violet-500/25 border-violet-500/30">Clicked</Badge>;
      case "failed":
        return <Badge variant="destructive">Failed</Badge>;
      case "bounced":
        return <Badge className="bg-amber-500/15 text-amber-600 hover:bg-amber-500/25 border-amber-500/30">Bounced</Badge>;
      case "suppressed":
        return <Badge className="bg-purple-500/15 text-purple-600 hover:bg-purple-500/25 border-purple-500/30">Suppressed</Badge>;
      case "queued":
        return <Badge variant="secondary">Queued</Badge>;
      default:
        return <Badge variant="outline">{st}</Badge>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search recipient, workspace, campaign…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 h-9"
            />
          </div>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[140px] h-9">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
              <SelectItem value="opened">Opened</SelectItem>
              <SelectItem value="clicked">Clicked</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="bounced">Bounced</SelectItem>
              <SelectItem value="suppressed">Suppressed</SelectItem>
              <SelectItem value="queued">Queued</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{total.toLocaleString()} total delivery records</span>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Recipient</th>
                <th className="p-3 font-medium">Workspace</th>
                <th className="p-3 font-medium">Campaign / Subject</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Details / Error</th>
                <th className="p-3 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                  </td>
                </tr>
              )}
              {!isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground">
                    No email delivery logs found.
                  </td>
                </tr>
              )}
              {!isLoading &&
                rows.map((row) => (
                  <tr key={row.id} className="border-t hover:bg-muted/20 transition-colors">
                    <td className="p-3">
                      <div className="font-medium text-foreground">{row.recipient_email ?? "—"}</div>
                      {row.recipient_phone && (
                        <div className="text-[11px] text-muted-foreground">{row.recipient_phone}</div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-foreground">{row.workspace_name ?? "Workspace"}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{row.workspace_id.slice(0, 8)}…</div>
                    </td>
                    <td className="p-3 max-w-[240px]">
                      <div className="font-medium truncate text-foreground">{row.campaign_name || "Direct Email"}</div>
                      <div className="text-xs text-muted-foreground truncate">{row.campaign_subject || "—"}</div>
                    </td>
                    <td className="p-3">{getStatusBadge(row.status)}</td>
                    <td className="p-3 max-w-[260px]">
                      {row.error ? (
                        <div className="text-xs text-destructive truncate" title={row.error}>
                          {row.error}
                        </div>
                      ) : row.provider_message_id ? (
                        <div className="font-mono text-[11px] text-muted-foreground truncate" title={row.provider_message_id}>
                          msg: {row.provider_message_id}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-3 text-right text-xs text-muted-foreground whitespace-nowrap">
                      {row.sent_at || row.created_at ? (
                        <div>
                          <div>{formatDistanceToNowStrict(new Date(row.sent_at || row.created_at))} ago</div>
                          <div className="text-[10px] opacity-75">{format(new Date(row.sent_at || row.created_at), "yyyy-MM-dd HH:mm")}</div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t p-3 text-xs text-muted-foreground">
            <div>
              Page {page} of {totalPages}
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function BroadcastEmailsTab() {
  const [tab, setTab] = useState<"compose" | "history">("compose");
  const { data: settings } = usePlatformSettings();
  const setSetting = useSetPlatformSetting();

  // Emergency Pause
  const isEmergencyPaused = settings?.email_global_emergency_pause?.value === "true";

  // Form State
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [targetAudience, setTargetAudience] = useState<"all_users" | "workspace_owners" | "paid_users" | "free_users" | "custom">("workspace_owners");
  const [customEmailsText, setCustomEmailsText] = useState("");
  const [fromName, setFromName] = useState("Orbit Chatbot");
  const [fromEmail, setFromEmail] = useState("noreply@orbitchatbot.com");
  const [replyTo, setReplyTo] = useState("support@orbitchatbot.com");
  const [bodyHtml, setBodyHtml] = useState(
    `<h2>Important Update from Orbit Chatbot</h2>\n<p>Hello {{name}},</p>\n<p>We are reaching out to share an important update regarding our platform services and features.</p>\n<p>Thank you for using Orbit Chatbot!</p>\n<p>Best regards,<br/>The Orbit Team</p>`
  );

  // Test Email Modal
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  // Audience Preview
  const previewAudience = usePreviewAdminBroadcastAudience();
  const sendBroadcast = useSendAdminBroadcast();
  const { data: historyData, isLoading: historyLoading, refetch: refetchHistory } = useAdminBroadcasts();

  const customEmailsList = useMemo(() => {
    return customEmailsText
      .split(/[\n,]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes("@"));
  }, [customEmailsText]);

  // Load audience estimate
  useEffect(() => {
    previewAudience.mutate({
      targetAudience,
      customEmails: targetAudience === "custom" ? customEmailsList : undefined,
    });
  }, [targetAudience, customEmailsList.length]);

  const estimatedCount = previewAudience.data?.count ?? 0;

  const handleApplyTemplate = (type: "maintenance" | "announcement" | "policy") => {
    if (type === "maintenance") {
      setSubject("Scheduled Maintenance & Platform Upgrade Notice");
      setPreviewText("Orbit Chatbot infrastructure upgrade window");
      setBodyHtml(
        `<h2>Scheduled Maintenance Notice</h2>\n<p>Hello {{name}},</p>\n<p>We are writing to let you know that our engineering team will be performing scheduled platform upgrades on our infrastructure to boost performance, security, and response times.</p>\n<p><strong>Scheduled Time:</strong> Sunday, 2:00 AM – 3:30 AM UTC</p>\n<p>During this window, brief intermittent connection drops may occur. All automated bots and incoming messages will be safely queued and processed immediately after the update completes.</p>\n<p>Thank you for your patience and for choosing Orbit Chatbot!</p>\n<p>Best regards,<br/>The Orbit Team</p>`
      );
    } else if (type === "announcement") {
      setSubject("🚀 Exciting New Features are Now Live on Orbit Chatbot!");
      setPreviewText("Autonomous AI Agents, Omnichannel Inbox & Email Marketing");
      setBodyHtml(
        `<h2>Exciting New Features Are Live!</h2>\n<p>Hello {{name}},</p>\n<p>We are thrilled to announce major new enhancements to Orbit Chatbot designed to supercharge your customer automation and engagement:</p>\n<ul>\n  <li><strong>AI Autonomous Agent Upgrades:</strong> Smarter, faster, and more contextual responses.</li>\n  <li><strong>Live Omnichannel Sync:</strong> Seamless social & web inbox experience.</li>\n  <li><strong>Advanced Email Marketing & Drip Journeys:</strong> Automated nurture funnels built right in.</li>\n</ul>\n<p>Log in to your dashboard today to explore these powerful updates.</p>\n<p>Best regards,<br/>The Orbit Team</p>`
      );
    } else if (type === "policy") {
      setSubject("Important Update Regarding Your Orbit Chatbot Account & Services");
      setPreviewText("Updated Terms of Service and Platform Safeguards");
      setBodyHtml(
        `<h2>Important Service Update</h2>\n<p>Hello {{name}},</p>\n<p>We have updated our terms of service, platform security safeguards, and privacy guidelines to ensure standard compliance and data protection.</p>\n<p>Please review our latest guidelines in your account settings. If you have any questions or require custom assistance, our support team is always here to help.</p>\n<p>Best regards,<br/>Orbit Team</p>`
      );
    }
    toast.success("Template loaded into composer");
  };

  const handleSendTest = () => {
    if (!testEmail || !testEmail.includes("@")) {
      toast.error("Please enter a valid test email address");
      return;
    }
    sendBroadcast.mutate(
      {
        subject,
        previewText: previewText || undefined,
        bodyHtml,
        targetAudience,
        fromName,
        fromEmail,
        replyTo,
        isTest: true,
        testEmail,
      },
      {
        onSuccess: () => setTestModalOpen(false),
      }
    );
  };

  const handleSendBroadcast = () => {
    sendBroadcast.mutate(
      {
        subject,
        previewText: previewText || undefined,
        bodyHtml,
        targetAudience,
        customEmails: targetAudience === "custom" ? customEmailsList : undefined,
        fromName,
        fromEmail,
        replyTo,
        isTest: false,
      },
      {
        onSuccess: () => {
          setConfirmSendOpen(false);
          setTab("history");
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Master Outbound Email Pause Control */}
      <Card className={cn("p-4 border transition-colors", isEmergencyPaused ? "border-destructive/60 bg-destructive/10" : "bg-card")}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={cn("p-2 rounded-lg", isEmergencyPaused ? "bg-destructive/20 text-destructive" : "bg-emerald-500/15 text-emerald-600")}>
              {isEmergencyPaused ? <PowerOff className="h-5 w-5" /> : <Power className="h-5 w-5" />}
            </div>
            <div>
              <div className="text-sm font-semibold flex items-center gap-2">
                Emergency Platform-wide Outbound Mail Pause
                {isEmergencyPaused ? (
                  <Badge variant="destructive">HALTED</Badge>
                ) : (
                  <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30">OPERATIONAL</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isEmergencyPaused
                  ? "EMERGENCY ENGAGED: All outbound marketing campaigns, drip journeys, and broadcasts are currently suspended platform-wide."
                  : "Normal status. Outbound marketing campaigns, journeys, and broadcasts are permitted."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-muted-foreground">{isEmergencyPaused ? "Resume Mails" : "Emergency Pause"}</span>
            <Switch
              checked={isEmergencyPaused}
              onCheckedChange={(checked) => {
                setSetting.mutate({
                  key: "email_global_emergency_pause",
                  value: checked ? "true" : "false",
                });
              }}
            />
          </div>
        </div>
      </Card>

      {/* Tabs Switcher */}
      <div className="flex items-center justify-between border-b pb-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "compose" | "history")}>
          <TabsList>
            <TabsTrigger value="compose" className="gap-2">
              <Megaphone className="h-4 w-4" /> Compose & Send Broadcast
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2">
              <Activity className="h-4 w-4" /> Broadcast History ({historyData?.total ?? 0})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === "history" && (
          <Button variant="outline" size="sm" onClick={() => refetchHistory()} className="gap-1.5 h-8">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        )}
      </div>

      {tab === "compose" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Form: 7 cols */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Audience Selector */}
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  1. Target Audience
                </Label>
                <Badge variant="outline" className="text-xs gap-1 font-mono">
                  <Users className="h-3 w-3 text-primary" />
                  Estimated: {estimatedCount.toLocaleString()} {estimatedCount === 1 ? "recipient" : "recipients"}
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { id: "workspace_owners", label: "Workspace Owners", desc: "Decision makers & creators" },
                  { id: "all_users", label: "All Users", desc: "Every registered account" },
                  { id: "paid_users", label: "Paid / Pro Users", desc: "Active premium subscribers" },
                  { id: "free_users", label: "Free Plan Users", desc: "Free tier accounts" },
                  { id: "custom", label: "Custom Email List", desc: "Enter specific addresses" },
                ].map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setTargetAudience(item.id as any)}
                    className={cn(
                      "p-3 rounded-lg border cursor-pointer transition-all",
                      targetAudience === item.id
                        ? "border-primary bg-primary/5 ring-1 ring-primary/40 font-medium"
                        : "hover:bg-muted/30"
                    )}
                  >
                    <div className="font-semibold">{item.label}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{item.desc}</div>
                  </div>
                ))}
              </div>

              {targetAudience === "custom" && (
                <div className="pt-2 space-y-1">
                  <Label className="text-xs">Custom Email Addresses (comma or line separated)</Label>
                  <Textarea
                    placeholder="shishir@example.com, ceo@client.com, ..."
                    rows={3}
                    value={customEmailsText}
                    onChange={(e) => setCustomEmailsText(e.target.value)}
                    className="font-mono text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Parsed: {customEmailsList.length} valid email addresses
                  </p>
                </div>
              )}
            </Card>

            {/* 2. Quick Presets */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-primary" /> Quick Presets:
              </span>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleApplyTemplate("maintenance")}>
                Maintenance Notice
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleApplyTemplate("announcement")}>
                New Feature Launch
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleApplyTemplate("policy")}>
                Policy Update
              </Button>
            </div>

            {/* 3. Sender & Content */}
            <Card className="p-4 space-y-4">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                2. Broadcast Details
              </Label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">From Name</Label>
                  <Input value={fromName} onChange={(e) => setFromName(e.target.value)} className="h-8 text-xs mt-1" />
                </div>
                <div>
                  <Label className="text-xs">From Email</Label>
                  <Input value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} className="h-8 text-xs mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Reply-To</Label>
                  <Input value={replyTo} onChange={(e) => setReplyTo(e.target.value)} className="h-8 text-xs mt-1" />
                </div>
              </div>

              <div>
                <Label className="text-xs">Subject Line *</Label>
                <Input
                  placeholder="e.g. [Important] Orbit Chatbot System Update..."
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1 h-9 font-medium"
                />
              </div>

              <div>
                <Label className="text-xs">Preview Text (Preheader)</Label>
                <Input
                  placeholder="Summary snippet displayed in email clients before opening..."
                  value={previewText}
                  onChange={(e) => setPreviewText(e.target.value)}
                  className="mt-1 h-8 text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Email Message (HTML / Formatted Text) *</Label>
                  <span className="text-[11px] text-muted-foreground font-mono">Variables: &#123;&#123;name&#125;&#125;, &#123;&#123;email&#125;&#125;</span>
                </div>
                <Textarea
                  rows={9}
                  value={bodyHtml}
                  onChange={(e) => setBodyHtml(e.target.value)}
                  className="mt-1 font-mono text-xs leading-relaxed"
                />
              </div>
            </Card>

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setTestModalOpen(true)}
                disabled={!subject.trim() || !bodyHtml.trim() || sendBroadcast.isPending}
              >
                <Mail className="h-4 w-4" /> Send Test Email
              </Button>

              <Button
                size="sm"
                className="gap-2 px-5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-md"
                onClick={() => setConfirmSendOpen(true)}
                disabled={!subject.trim() || !bodyHtml.trim() || estimatedCount === 0 || sendBroadcast.isPending || isEmergencyPaused}
              >
                <Megaphone className="h-4 w-4" />
                {sendBroadcast.isPending ? "Broadcasting…" : `Send Broadcast to ${estimatedCount.toLocaleString()} Users`}
              </Button>
            </div>
          </div>

          {/* Right Live Preview: 5 cols */}
          <div className="lg:col-span-5 space-y-3">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-primary" /> Live Email Preview
            </Label>
            <Card className="p-0 overflow-hidden border shadow-lg bg-card">
              {/* Window Header */}
              <div className="bg-muted/60 border-b p-3 flex items-center gap-2">
                <div className="flex gap-1.5">
                  <div className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                  <div className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <div className="text-[11px] font-mono text-muted-foreground truncate ml-2 flex-1">
                  From: {fromName} &lt;{fromEmail}&gt;
                </div>
              </div>

              {/* Subject Bar */}
              <div className="p-3 border-b bg-muted/20 text-xs">
                <div className="font-semibold text-foreground text-sm">{subject || "No subject specified"}</div>
                {previewText && <div className="text-muted-foreground text-[11px] truncate mt-0.5">{previewText}</div>}
              </div>

              {/* Rendered Body */}
              <div className="p-5 text-sm prose prose-sm dark:prose-invert max-w-none min-h-[280px]">
                <div
                  dangerouslySetInnerHTML={{
                    __html: bodyHtml
                      .replace(/\{\{\s*name\s*\}\}/gi, "John Doe")
                      .replace(/\{\{\s*email\s*\}\}/gi, "user@example.com"),
                  }}
                />
              </div>

              {/* Orbit Email Footer */}
              <div className="border-t p-4 bg-muted/10 text-center text-[11px] text-muted-foreground space-y-1">
                <div>Sent by <strong>Orbit Chatbot</strong> &middot; orbitchatbot.com</div>
                <div>You received this official notice as a registered account holder.</div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "history" && (
        <Card className="p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Subject</th>
                <th className="p-3 font-medium">Audience</th>
                <th className="p-3 font-medium">Recipients</th>
                <th className="p-3 font-medium">Delivery</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium text-right">Sent Time</th>
              </tr>
            </thead>
            <tbody>
              {historyLoading && (
                <tr>
                  <td colSpan={6} className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td>
                </tr>
              )}
              {!historyLoading && (!historyData?.rows || historyData.rows.length === 0) && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground">
                    No broadcast emails sent yet.
                  </td>
                </tr>
              )}
              {!historyLoading &&
                historyData?.rows.map((b) => (
                  <tr key={b.id} className="border-t hover:bg-muted/20 transition-colors">
                    <td className="p-3">
                      <div className="font-medium text-foreground">{b.subject}</div>
                      {b.preview_text && <div className="text-xs text-muted-foreground truncate">{b.preview_text}</div>}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className="capitalize text-xs">
                        {b.target_audience.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="p-3 text-xs font-mono">{b.recipient_count.toLocaleString()}</td>
                    <td className="p-3 text-xs">
                      <span className="text-emerald-500 font-medium">{b.sent_count} sent</span>
                      {b.failed_count > 0 && <span className="text-destructive ml-1.5 font-medium">({b.failed_count} failed)</span>}
                    </td>
                    <td className="p-3">
                      <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 capitalize">
                        {b.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right text-xs text-muted-foreground whitespace-nowrap">
                      {formatDistanceToNowStrict(new Date(b.created_at))} ago
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Test Email Dialog */}
      <Dialog open={testModalOpen} onOpenChange={setTestModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Test Email</DialogTitle>
            <DialogDescription>
              Preview this broadcast in your personal inbox before sending it to real users.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-2">
            <Label className="text-xs">Recipient Email</Label>
            <Input
              type="email"
              placeholder="your-email@example.com"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSendTest} disabled={sendBroadcast.isPending}>
              {sendBroadcast.isPending ? "Sending…" : "Send Test"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Send Broadcast Dialog */}
      <Dialog open={confirmSendOpen} onOpenChange={setConfirmSendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Live Broadcast</DialogTitle>
            <DialogDescription>
              You are about to send this email to <strong>{estimatedCount.toLocaleString()} real users</strong> across the platform. This action cannot be reversed.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 text-xs space-y-2 border-y my-2 bg-muted/20 p-3 rounded-lg">
            <div><strong>Subject:</strong> {subject}</div>
            <div><strong>Audience:</strong> {targetAudience.replace("_", " ")} ({estimatedCount} recipients)</div>
            <div><strong>Sender:</strong> {fromName} &lt;{fromEmail}&gt;</div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmSendOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleSendBroadcast} disabled={sendBroadcast.isPending}>
              {sendBroadcast.isPending ? "Broadcasting…" : "Yes, Send Broadcast Now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type ProviderField = {
  key: string;
  label: string;
  placeholder?: string;
  secret?: boolean;
  hint?: string;
  type?: string;
  textarea?: boolean;
};

type ProviderDef = {
  id: string;
  name: string;
  description: string;
  docsUrl?: string;
  fields: ProviderField[];
};

const EMAIL_PROVIDERS: ProviderDef[] = [
  {
    id: "resend",
    name: "Resend",
    description: "Modern developer-first email API. Great deliverability, simple setup.",
    docsUrl: "https://resend.com/docs/api-reference",
    fields: [
      { key: "api_key", label: "API key", secret: true, placeholder: "re_xxx" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@orbit.app" },
      { key: "webhook_secret", label: "Webhook signing secret", secret: true },
    ],
  },
  {
    id: "sendgrid",
    name: "SendGrid",
    description: "Twilio SendGrid — high volume transactional and marketing email.",
    docsUrl: "https://docs.sendgrid.com/api-reference",
    fields: [
      { key: "api_key", label: "API key", secret: true, placeholder: "SG.xxx" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@orbit.app" },
      { key: "webhook_secret", label: "Event webhook key", secret: true },
    ],
  },
  {
    id: "mailgun",
    name: "Mailgun",
    description: "EU / US endpoints, strong bulk sending pipelines.",
    docsUrl: "https://documentation.mailgun.com/",
    fields: [
      { key: "api_key", label: "API key", secret: true, placeholder: "key-xxx" },
      { key: "domain", label: "Sending domain", placeholder: "mg.orbit.app" },
      { key: "region", label: "Region", placeholder: "us | eu" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@mg.orbit.app" },
    ],
  },
  {
    id: "postmark",
    name: "Postmark",
    description: "Best-in-class transactional inbox delivery.",
    docsUrl: "https://postmarkapp.com/developer",
    fields: [
      { key: "server_token", label: "Server token", secret: true },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@orbit.app" },
      { key: "message_stream", label: "Message stream", placeholder: "outbound" },
    ],
  },
  {
    id: "ses",
    name: "Amazon SES",
    description: "Cheapest at scale. Requires AWS access keys and a verified region.",
    docsUrl: "https://docs.aws.amazon.com/ses/",
    fields: [
      { key: "access_key_id", label: "Access key ID", secret: true },
      { key: "secret_access_key", label: "Secret access key", secret: true },
      { key: "region", label: "Region", placeholder: "us-east-1 | ap-south-1" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@orbit.app" },
      { key: "configuration_set", label: "Configuration set (optional)" },
    ],
  },
  {
    id: "brevo",
    name: "Brevo (Sendinblue)",
    description: "Free tier + marketing automation friendly.",
    docsUrl: "https://developers.brevo.com/",
    fields: [
      { key: "api_key", label: "API key", secret: true, placeholder: "xkeysib-xxx" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@orbit.app" },
    ],
  },
  {
    id: "mailtrap",
    name: "Mailtrap",
    description: "Sandbox + production sending — useful for staging environments.",
    docsUrl: "https://api-docs.mailtrap.io/",
    fields: [
      { key: "api_token", label: "API token", secret: true },
      { key: "inbox_id", label: "Inbox ID (sandbox only)" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit" },
      { key: "from_address", label: "Default from address", placeholder: "noreply@orbit.app" },
    ],
  },
  {
    id: "smtp",
    name: "Custom SMTP (aaPanel VPS)",
    description: "Self-hosted aaPanel Postfix SMTP (127.0.0.1:25) or custom external SMTP relay.",
    fields: [
      { key: "host", label: "SMTP host", placeholder: "127.0.0.1" },
      { key: "port", label: "Port", placeholder: "25", type: "number" },
      { key: "username", label: "Username (optional for local)", placeholder: "Leave empty for local VPS relay" },
      { key: "password", label: "Password (optional for local)", secret: true, placeholder: "Leave empty for local VPS relay" },
      { key: "secure", label: "TLS mode", placeholder: "none | tls | ssl" },
      { key: "from_name", label: "Default from name", placeholder: "Orbit Chatbot" },
      { key: "from_address", label: "Default from address", placeholder: "support@orbitchatbot.com" },
    ],
  },
];

type SettingsMap = Record<string, { value?: string | null } | undefined>;

function ProviderCard({
  provider,
  settings,
  onToggle,
  onSave,
  saving,
}: {
  provider: ProviderDef;
  settings: SettingsMap;
  onToggle: (id: string, enabled: boolean) => void;
  onSave: (id: string, values: Record<string, string>, fields: ProviderField[]) => Promise<void>;
  saving: boolean;
}) {
  const enabledKey = `email_${provider.id}_enabled`;
  const primaryKey = `email_active_provider`;
  const enabled = settings[enabledKey]?.value === "true";
  const isPrimary = settings[primaryKey]?.value === provider.id;
  const [form, setForm] = useState<Record<string, string>>({});
  const test = useTestEmailProvider();
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo] = useState<string>(
    (settings.email_test_recipient?.value as string) ?? "",
  );
  const [lastTest, setLastTest] = useState<
    | { ok: boolean; at: number; to: string; message: string; provider: string }
    | null
  >(null);

  const configured = provider.id === "smtp"
    ? !!settings[`email_smtp_host`]?.value && !!settings[`email_smtp_from_address`]?.value
    : provider.fields
        .filter((f) => f.secret || f.key === "from_address" || f.key === "host" || f.key === "server_token")
        .every((f) => !!settings[`email_${provider.id}_${f.key}`]?.value);

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="text-base font-semibold">{provider.name}</div>
            {isPrimary && (
              <Badge className="bg-primary/15 text-primary hover:bg-primary/15">Primary</Badge>
            )}
            <Badge
              variant={configured ? "default" : "secondary"}
              className={configured ? "bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/15" : ""}
            >
              {configured ? "Configured" : "Not configured"}
            </Badge>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{provider.description}</div>
          {provider.docsUrl && (
            <a
              href={provider.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-[11px] text-primary underline-offset-2 hover:underline"
            >
              API docs ↗
            </a>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{enabled ? "On" : "Off"}</span>
            <Switch checked={enabled} onCheckedChange={(v) => onToggle(provider.id, v)} />
          </div>
          {enabled && !isPrimary && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onToggle(`__primary__${provider.id}`, true)}
            >
              Set as primary
            </Button>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {provider.fields.map((f) => {
          const fullKey = `email_${provider.id}_${f.key}`;
          const currentVal = settings[fullKey]?.value ?? null;
          return (
            <div key={f.key}>
              <Label className="text-xs">{f.label}</Label>
              <Input
                className="mt-1 font-mono"
                type={f.secret ? "password" : f.type ?? "text"}
                placeholder={
                  f.secret && currentVal
                    ? "•••••••• (saved — enter to replace)"
                    : currentVal ?? f.placeholder
                }
                value={form[f.key] ?? ""}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
              />
              {f.hint && <div className="mt-1 text-[11px] text-muted-foreground">{f.hint}</div>}
              {!f.secret && currentVal && (
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Current: <span className="font-mono">{currentVal}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(test.isPending || lastTest) && (
        <div
          className={cn(
            "mt-4 rounded-md border px-3 py-2 text-xs",
            test.isPending
              ? "border-primary/30 bg-primary/5 text-primary"
              : lastTest?.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          <div className="flex items-center gap-2">
            {test.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Sending test email to {testTo || "recipient"} via {provider.name}…</span>
              </>
            ) : lastTest?.ok ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Delivered to {lastTest.to} · {lastTest.message}</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Failed for {lastTest?.to}: {lastTest?.message}</span>
              </>
            )}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!configured || test.isPending}
          onClick={() => setTestOpen(true)}
          title={configured ? "Send a verification email" : "Save credentials first"}
        >
          {test.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
          {test.isPending ? "Sending test…" : "Test connection & send"}
        </Button>
        <Button variant="outline" size="sm" disabled={test.isPending} onClick={() => setForm({})}>
          Reset
        </Button>
        <Button
          size="sm"
          disabled={saving || test.isPending || Object.values(form).every((v) => !v || !v.trim())}
          onClick={async () => {
            await onSave(provider.id, form, provider.fields);
            setForm({});
          }}
        >
          {saving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
          Save credentials
        </Button>
      </div>

      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Test {provider.name}</DialogTitle>
            <DialogDescription>
              Sends a real email using the currently saved credentials. Uses the provider's live API — deliverability, quota, and suppressions apply.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Recipient</Label>
              <Input
                type="email"
                className="mt-1"
                placeholder="you@company.com"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
              />
              <div className="mt-1 text-[11px] text-muted-foreground">
                Defaults to the global test recipient if set.
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setTestOpen(false)}>Cancel</Button>
            <Button
              size="sm"
              disabled={test.isPending || !testTo.trim()}
              onClick={async () => {
                const res: any = await test.mutateAsync({
                  provider: provider.id as any,
                  to: testTo.trim(),
                });
                setLastTest({
                  ok: !!res?.ok,
                  at: Date.now(),
                  to: testTo.trim(),
                  provider: provider.id,
                  message: res?.ok
                    ? `${res.provider}${res.message_id ? ` · id ${String(res.message_id).slice(0, 12)}…` : ""}${res.latency_ms ? ` · ${res.latency_ms}ms` : ""}`
                    : res?.message || res?.error || `status ${res?.status ?? "unknown"}`,
                });
                if (res?.ok) setTestOpen(false);
              }}
            >
              {test.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Send test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function EmailProviderCard() {
  const { data, isLoading } = usePlatformSettings();
  const save = useSetPlatformSetting();
  const settings = (data ?? {}) as SettingsMap;
  const [globalForm, setGlobalForm] = useState({
    email_reply_to: "",
    email_rate_per_second: "",
    email_daily_cap_per_workspace: "",
    email_tracking_domain: "",
    email_unsubscribe_footer: "",
    email_test_recipient: "",
  });

  const globalFields: Array<{ key: keyof typeof globalForm; label: string; placeholder?: string; textarea?: boolean; hint?: string; type?: string }> = [
    { key: "email_reply_to", label: "Default reply-to", placeholder: "support@orbit.app" },
    { key: "email_rate_per_second", label: "Rate per second", placeholder: "14", type: "number", hint: "Global throughput cap across all providers." },
    { key: "email_daily_cap_per_workspace", label: "Daily cap / workspace", placeholder: "10000", type: "number" },
    { key: "email_tracking_domain", label: "Tracking domain", placeholder: "t.orbit.app" },
    { key: "email_test_recipient", label: "Test recipient", placeholder: "you@company.com" },
    { key: "email_unsubscribe_footer", label: "Unsubscribe footer HTML", textarea: true, hint: "Auto-appended to every bulk email (CAN-SPAM)." },
  ];

  const activeProviders = EMAIL_PROVIDERS.filter((p) => p.id === "smtp");
  const enabledCount = activeProviders.filter((p) => settings[`email_${p.id}_enabled`]?.value === "true").length;
  const primary = settings.email_active_provider?.value ?? null;

  async function handleToggle(id: string, enabled: boolean) {
    if (id.startsWith("__primary__")) {
      const pid = id.replace("__primary__", "");
      await save.mutateAsync({ key: "email_active_provider", value: pid });
      toast.success(`${pid} set as primary provider`);
      return;
    }
    await save.mutateAsync({ key: `email_${id}_enabled`, value: enabled ? "true" : "false" });
    // If turning on the first provider, auto-mark as primary
    if (enabled && !primary) {
      await save.mutateAsync({ key: "email_active_provider", value: id });
    }
    // If turning off the current primary, clear it
    if (!enabled && primary === id) {
      await save.mutateAsync({ key: "email_active_provider", value: "" });
    }
  }

  async function handleSave(id: string, values: Record<string, string>, fields: ProviderField[]) {
    for (const f of fields) {
      const v = values[f.key]?.trim();
      if (!v) continue;
      await save.mutateAsync({ key: `email_${id}_${f.key}`, value: v, is_secret: !!f.secret });
    }
    toast.success(`${id} credentials saved`);
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-base font-semibold">Email provider configuration</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Self-hosted SMTP server on aaPanel VPS. Handles marketing broadcasts, automations, and transactional emails.
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Status</div>
            <div className="text-lg font-semibold text-emerald-600">
              {primary ? "Active" : "Inactive"}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              Primary: <span className="font-mono font-medium">{primary ? "Custom SMTP (aaPanel)" : "—"}</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-1">
        {activeProviders.map((p) => (
          <ProviderCard
            key={p.id}
            provider={p}
            settings={settings}
            onToggle={handleToggle}
            onSave={handleSave}
            saving={save.isPending}
          />
        ))}
      </div>

      <Card className="p-5">
        <div className="text-base font-semibold">Global defaults</div>
        <div className="mt-1 text-xs text-muted-foreground">Applied on top of whichever provider is primary.</div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {globalFields.map((f) => {
            const currentVal = settings[f.key]?.value ?? null;
            return (
              <div key={f.key} className={f.textarea ? "md:col-span-2" : undefined}>
                <Label className="text-xs">{f.label}</Label>
                {f.textarea ? (
                  <textarea
                    className="mt-1 flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
                    placeholder={currentVal ?? f.placeholder}
                    value={globalForm[f.key]}
                    onChange={(e) => setGlobalForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  />
                ) : (
                  <Input
                    className="mt-1 font-mono"
                    type={f.type ?? "text"}
                    placeholder={currentVal ?? f.placeholder}
                    value={globalForm[f.key]}
                    onChange={(e) => setGlobalForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  />
                )}
                {f.hint && <div className="mt-1 text-[11px] text-muted-foreground">{f.hint}</div>}
                {currentVal && (
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    Current: <span className="font-mono">{currentVal}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            disabled={save.isPending || isLoading || Object.values(globalForm).every((v) => !v.trim())}
            onClick={async () => {
              for (const f of globalFields) {
                const v = globalForm[f.key].trim();
                if (!v) continue;
                await save.mutateAsync({ key: f.key, value: v });
              }
              setGlobalForm({
                email_reply_to: "", email_rate_per_second: "", email_daily_cap_per_workspace: "",
                email_tracking_domain: "", email_unsubscribe_footer: "", email_test_recipient: "",
              });
              toast.success("Global defaults saved");
            }}
          >
            {save.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Save defaults
          </Button>
        </div>
      </Card>
    </div>
  );
}


function MetaAppConfigCard() {
  const { data, isLoading } = usePlatformSettings();
  const save = useSetPlatformSetting();
  const [form, setForm] = useState({ meta_app_id: "", meta_app_secret: "", meta_config_id: "" });
  const rotate = useRotateMetaWebhookVerifyToken();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const diagQuery = useMetaIntegrationDiagnosticsQuery(origin);
  const redirectUri = `${origin}/api/public/oauth/meta/callback`;
  const webhookUrls = [
    { label: "WhatsApp webhook", value: `${origin}/api/public/webhooks/whatsapp`, fields: "messages" },
    { label: "Messenger webhook", value: `${origin}/api/public/webhooks/messenger`, fields: "messages, messaging_postbacks, message_deliveries" },
    { label: "Instagram webhook", value: `${origin}/api/public/webhooks/instagram`, fields: "messages, messaging_postbacks" },
  ];

  const cur = data ?? {};
  const configured = !!cur.meta_app_id?.value && !!cur.meta_app_secret?.value;
  const appDashboardUrl = cur.meta_app_id?.value
    ? `https://developers.facebook.com/apps/${cur.meta_app_id.value}/dashboard/`
    : "https://developers.facebook.com/apps/creation/";

  const copy = (value: string, label = "Copied") => {
    navigator.clipboard.writeText(value);
    toast.success(label);
  };

  const oauthCheck = diagQuery.data?.checks.find((c) => c.name.includes("OAuth callback"));
  const metaApiCheck = diagQuery.data?.checks.find((c) => c.name.includes("Meta Graph API"));
  const webhookCheck = diagQuery.data?.checks.find((c) => c.name.includes("Webhook GET /messenger"));

  const progressSteps = [
    {
      label: "Orbit callback endpoint",
      status: diagQuery.isLoading
        ? "testing"
        : oauthCheck?.ok
        ? "done"
        : oauthCheck
        ? "error"
        : "done",
      detail: oauthCheck?.ok
        ? "Live & ready (HTTP 400 verified)"
        : oauthCheck?.detail || "Endpoint ready in router",
    },
    {
      label: "Meta App ID saved",
      status: cur.meta_app_id?.value ? "done" : "todo",
      detail: cur.meta_app_id?.value ? `ID: ${cur.meta_app_id.value}` : "Missing in platform settings",
    },
    {
      label: "Meta App Secret & Graph API",
      status: diagQuery.isLoading && cur.meta_app_secret?.value
        ? "testing"
        : metaApiCheck?.ok
        ? "done"
        : metaApiCheck && cur.meta_app_secret?.value
        ? "error"
        : cur.meta_app_secret?.value
        ? "done"
        : "todo",
      detail: metaApiCheck?.ok
        ? metaApiCheck.detail
        : metaApiCheck?.detail || (cur.meta_app_secret?.value ? "Secret saved" : "Missing App Secret"),
    },
    {
      label: "Webhook handshake & verify token",
      status: diagQuery.isLoading && cur.meta_webhook_verify_token?.value
        ? "testing"
        : webhookCheck?.ok
        ? "done"
        : webhookCheck && cur.meta_webhook_verify_token?.value
        ? "error"
        : cur.meta_webhook_verify_token?.value
        ? "done"
        : "todo",
      detail: webhookCheck?.ok
        ? "Challenge echoed (200 OK)"
        : webhookCheck?.detail || (cur.meta_webhook_verify_token?.value ? "Token saved" : "Verify token missing"),
    },
    {
      label: "WhatsApp Config ID",
      optional: true,
      status: cur.meta_config_id?.value ? "done" : "optional",
      detail: cur.meta_config_id?.value ? `Config ID: ${cur.meta_config_id.value}` : "Optional — standard OAuth used",
    },
  ];

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden border-primary/20 bg-primary/5">
        <div className="grid gap-0 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 ring-1 ring-primary/20">
                <Plug className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="text-base font-semibold">Meta auto-connect setup wizard</div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Meta security er jonno app automatically create kora jay na. Ekbar Meta developer app create kore App ID/Secret ekhane save korlei users Settings → Integrations theke shudhu Continue with Facebook click kore Page/WhatsApp/Instagram connect korte parbe.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button asChild className="justify-start bg-blue-600 text-white hover:bg-blue-700">
                <a href="https://developers.facebook.com/apps/creation/" target="_blank" rel="noreferrer">
                  <Sparkles className="mr-2 h-3.5 w-3.5" />
                  Create Meta app
                </a>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <a href={appDashboardUrl} target="_blank" rel="noreferrer">
                  <Plug className="mr-2 h-3.5 w-3.5" />
                  Open Meta dashboard
                </a>
              </Button>
            </div>
          </div>

          <div className="border-t bg-background/65 p-5 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-primary" />
                Setup progress (Live Test)
              </div>
              <button
                type="button"
                onClick={() => diagQuery.refetch()}
                disabled={diagQuery.isFetching}
                className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                title="Run live tests on Meta Graph API and Webhook endpoints"
              >
                <RefreshCw className={cn("h-3 w-3", diagQuery.isFetching && "animate-spin")} />
                {diagQuery.isFetching ? "Testing..." : "Verify Live"}
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {progressSteps.map((step) => (
                <div key={step.label} className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-xs">
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="flex items-center gap-2">
                      {step.status === "testing" ? (
                        <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin shrink-0" />
                      ) : step.status === "done" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      ) : step.status === "error" ? (
                        <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      )}
                      <span className="font-medium text-foreground truncate">{step.label}</span>
                    </div>
                    {step.detail && (
                      <div className="ml-5 text-[10px] text-muted-foreground truncate" title={step.detail}>
                        {step.detail}
                      </div>
                    )}
                  </div>
                  <Badge
                    variant={step.status === "done" ? "default" : step.status === "error" ? "destructive" : "secondary"}
                    className={
                      step.status === "done"
                        ? "bg-emerald-500/15 text-emerald-600 shrink-0"
                        : step.status === "error"
                        ? "bg-red-500/15 text-red-600 shrink-0"
                        : step.status === "testing"
                        ? "bg-blue-500/15 text-blue-600 shrink-0"
                        : "shrink-0"
                    }
                  >
                    {step.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-base font-semibold">Meta (Facebook / WhatsApp / Instagram) OAuth</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Ei credentials configure kore dile users ek-click "Continue with Facebook" e connect korte parbe — manual token paste ar lagbe na.
            </div>
          </div>
          <Badge variant={configured ? "default" : "secondary"} className={configured ? "bg-emerald-500/15 text-emerald-600" : ""}>
            {configured ? "Configured" : "Not configured"}
          </Badge>
        </div>

        <div className="mt-5 grid gap-4">
          <div className="rounded-md border bg-secondary/30 p-3">
            <Label className="text-xs">OAuth Redirect URI (paste this into Meta app → Facebook Login → Valid OAuth Redirect URIs)</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input readOnly value={redirectUri} className="font-mono text-xs" />
              <Button
                size="icon"
                variant="outline"
                onClick={() => copy(redirectUri)}
              >
                <Sparkles className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="rounded-md border bg-secondary/30 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Label className="text-xs">Webhook callback URLs</Label>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Meta app → Webhooks e provider-wise callback URL paste koro. Verify token niche same platform-wide token (niche dekha) use koro.
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => copy(webhookUrls.map((w) => `${w.label}: ${w.value}\nFields: ${w.fields}`).join("\n\n"), "Webhook URLs copied")}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Copy all
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              {webhookUrls.map((w) => (
                <div key={w.label} className="rounded-md border bg-background p-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-medium">{w.label}</div>
                    <Badge variant="secondary" className="text-[10px]">{w.fields}</Badge>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <Input readOnly value={w.value} className="h-8 font-mono text-[11px]" />
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => copy(w.value)}>
                      <Sparkles className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border bg-secondary/30 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Label className="text-xs">Meta webhook verify token</Label>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Meta app → Webhooks → Verify token field e eta paste koro. Eita platform-wide ekta token — shob workspace er jonno same.
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={rotate.isPending || !cur.meta_webhook_verify_token?.value}
                onClick={() => rotate.mutateAsync()}
              >
                {rotate.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Regenerate
              </Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Input readOnly value={cur.meta_webhook_verify_token?.value ?? ""} placeholder="Save Meta app config to generate token" className="font-mono text-xs" />
              <Button
                size="icon"
                variant="outline"
                disabled={!cur.meta_webhook_verify_token?.value}
                onClick={() => copy(cur.meta_webhook_verify_token?.value ?? "", "Verify token copied")}
              >
                <Sparkles className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div>
            <Label className="text-xs">Meta App ID</Label>
            <Input
              className="mt-1 font-mono"
              placeholder={cur.meta_app_id?.value ?? "e.g. 1234567890123456"}
              value={form.meta_app_id}
              onChange={(e) => setForm((s) => ({ ...s, meta_app_id: e.target.value }))}
            />
            {cur.meta_app_id?.value && (
              <div className="mt-1 text-[11px] text-muted-foreground">
                Current: {cur.meta_app_id.value} · Updated {cur.meta_app_id.updated_at ? format(new Date(cur.meta_app_id.updated_at), "PP") : "—"}
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs">Meta App Secret</Label>
            <Input
              type="password"
              className="mt-1 font-mono"
              placeholder={cur.meta_app_secret?.value ? "•••••••• (saved — enter to replace)" : "App secret"}
              value={form.meta_app_secret}
              onChange={(e) => setForm((s) => ({ ...s, meta_app_secret: e.target.value }))}
            />
            <div className="mt-1 text-[11px] text-muted-foreground">
              Meta app → Settings → Basic → App secret. Stored encrypted, super_admin only.
            </div>
          </div>

          <div>
            <Label className="text-xs">WhatsApp Embedded Signup — Config ID (optional)</Label>
            <Input
              className="mt-1 font-mono"
              placeholder={cur.meta_config_id?.value ?? "e.g. 987654321098765"}
              value={form.meta_config_id}
              onChange={(e) => setForm((s) => ({ ...s, meta_config_id: e.target.value }))}
            />
            <div className="mt-1 text-[11px] text-muted-foreground">
              Facebook Login for Business → Configurations e create koro, WhatsApp permissions select kore. Ei config_id na dile WhatsApp flow standard OAuth use korbe.
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setForm({ meta_app_id: "", meta_app_secret: "", meta_config_id: "" })}
            >
              Reset form
            </Button>
            <Button
              disabled={save.isPending || isLoading || (!form.meta_app_id && !form.meta_app_secret && !form.meta_config_id)}
              onClick={async () => {
                if (form.meta_app_id.trim())
                  await save.mutateAsync({ key: "meta_app_id", value: form.meta_app_id.trim() });
                if (form.meta_app_secret.trim())
                  await save.mutateAsync({ key: "meta_app_secret", value: form.meta_app_secret.trim(), is_secret: true });
                if (form.meta_config_id.trim())
                  await save.mutateAsync({ key: "meta_config_id", value: form.meta_config_id.trim() });
                setForm({ meta_app_id: "", meta_app_secret: "", meta_config_id: "" });
              }}
            >
              {save.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Save
            </Button>
          </div>
        </div>
      </Card>

      <MetaDiagnosticsCard />

      <Card className="p-5">
        <div className="text-sm font-semibold">Exactly what to do in Meta</div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {[
            { title: "1. Create app", body: "Create app → Business type → name it Orbit. App create hoye gele Settings → Basic theke App ID + App Secret copy koro." },
            { title: "2. Add products", body: "Add Facebook Login for Business, WhatsApp, Messenger and Instagram products." },
            { title: "3. Paste redirect URI", body: "Facebook Login for Business → Settings → Valid OAuth Redirect URIs e Redirect URI paste koro." },
            { title: "4. WhatsApp config", body: "Facebook Login for Business → Configurations → WhatsApp Embedded Signup config create kore Config ID ekhane save koro." },
            { title: "5. Webhooks", body: "Webhooks e WhatsApp/Messenger/Instagram callback URL add koro. Verify token niche Meta webhook verify token (uper theke) copy kore paste koro." },
            { title: "6. App review", body: "Submit permissions: whatsapp_business_management, whatsapp_business_messaging, pages_messaging, pages_manage_metadata, instagram_basic, instagram_manage_messages, business_management." },
          ].map((step) => (
            <div key={step.title} className="rounded-md border bg-secondary/30 p-3">
              <div className="text-xs font-semibold">{step.title}</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{step.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs leading-5 text-emerald-700 dark:text-emerald-300">
          Save complete hole user side e kono token lagbe na: Settings → Integrations → WhatsApp/Messenger/Instagram → Continue with Facebook → permission allow korlei connection auto-save, account discovery and webhook subscription try korbe.
        </div>
      </Card>
    </div>
  );
}

function MetaDiagnosticsCard() {
  const diag = useRunMetaIntegrationDiagnostics();
  const result = diag.data as
    | {
        ok: boolean;
        summary: string;
        redirect_uri: string;
        webhook_urls: string[];
        checks: Array<{ name: string; ok: boolean; detail: string; latency_ms?: number }>;
        ran_at: string;
      }
    | undefined;

  const run = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    if (!origin) return;
    diag.mutate({ origin });
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">Integration test</div>
          <p className="mt-1 text-xs text-muted-foreground">
            Webhook verify (WhatsApp/Messenger/Instagram), OAuth callback reachability ar Meta app credentials — sob live test kore report dey.
          </p>
        </div>
        <Button onClick={run} disabled={diag.isPending} size="sm">
          {diag.isPending ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Activity className="mr-2 h-3.5 w-3.5" />}
          Run diagnostics
        </Button>
      </div>

      {result && (
        <div className="mt-4 space-y-3">
          <div
            className={cn(
              "rounded-md border p-3 text-xs",
              result.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
            )}
          >
            <div className="flex items-center gap-2 font-semibold">
              {result.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              {result.summary}
            </div>
            <div className="mt-1 opacity-80">Ran {formatDistanceToNowStrict(new Date(result.ran_at))} ago</div>
          </div>

          <div className="divide-y rounded-md border">
            {result.checks.map((c) => (
              <div key={c.name} className="flex items-start gap-3 p-3">
                {c.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                    {c.name}
                    {typeof c.latency_ms === "number" && (
                      <span className="text-[10px] font-normal text-muted-foreground">{c.latency_ms}ms</span>
                    )}
                  </div>
                  <div className="mt-0.5 break-words text-[11px] text-muted-foreground">{c.detail}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-2 text-[11px] text-muted-foreground sm:grid-cols-2">
            <div className="rounded-md border bg-secondary/30 p-2">
              <div className="font-semibold text-foreground">OAuth redirect URI</div>
              <div className="mt-0.5 break-all font-mono">{result.redirect_uri}</div>
            </div>
            <div className="rounded-md border bg-secondary/30 p-2">
              <div className="font-semibold text-foreground">Webhook URLs</div>
              <ul className="mt-0.5 space-y-0.5 font-mono">
                {result.webhook_urls.map((u) => <li key={u} className="break-all">{u}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function GoogleAuthCard() {
  const { data, isLoading } = usePlatformSettings();
  const save = useSetPlatformSetting();
  const [form, setForm] = useState({ client_id: "", client_secret: "" });

  const cur = data ?? {};
  const configured = !!cur.google_oauth_client_id?.value && !!cur.google_oauth_client_secret?.value;

  const authUrl =
    (import.meta as any).env?.VITE_ORBIT_API_URL ||
    (typeof window !== "undefined" ? window.location.origin : "") ||
    "https://orbitchatbot.com";
  const callbackUrl = `${authUrl.replace(/\/$/, "")}/auth/v1/callback`;
  const origin = typeof window !== "undefined" ? window.location.origin : "https://orbitchatbot.com";

  const copy = (v: string, label = "Copied") => {
    navigator.clipboard.writeText(v);
    toast.success(label);
  };

  const onSave = async () => {
    if (form.client_id.trim()) {
      await save.mutateAsync({ key: "google_oauth_client_id", value: form.client_id.trim(), is_secret: false });
    }
    if (form.client_secret.trim()) {
      await save.mutateAsync({ key: "google_oauth_client_secret", value: form.client_secret.trim(), is_secret: true });
    }
    setForm({ client_id: "", client_secret: "" });
  };

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden border-primary/20 bg-primary/5">
        <div className="grid gap-0 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 ring-1 ring-primary/20">
                <ShieldCheck className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="text-base font-semibold">Google Sign-in — own credentials</div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Nijer custom Google OAuth credentials set korte ekhane Client ID/Secret save koro.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button asChild className="justify-start bg-blue-600 text-white hover:bg-blue-700">
                <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">
                  <Sparkles className="mr-2 h-3.5 w-3.5" /> Google Cloud Console
                </a>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <a href="https://console.cloud.google.com/apis/credentials/consent" target="_blank" rel="noreferrer">
                  <Plug className="mr-2 h-3.5 w-3.5" /> OAuth consent screen
                </a>
              </Button>
            </div>
          </div>

          <div className="border-t bg-background/65 p-5 lg:border-l lg:border-t-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Setup progress</div>
            <div className="mt-3 space-y-2">
              {[
                { done: !!callbackUrl, label: "Callback URL available" },
                { done: !!cur.google_oauth_client_id?.value, label: "Google Client ID saved" },
                { done: !!cur.google_oauth_client_secret?.value, label: "Google Client Secret saved" },
              ].map((step) => (
                <div key={step.label} className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-xs">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className={cn("h-3.5 w-3.5", step.done ? "text-emerald-500" : "text-muted-foreground")} />
                    {step.label}
                  </span>
                  <Badge variant={step.done ? "default" : "secondary"} className={step.done ? "bg-emerald-500/15 text-emerald-600" : ""}>
                    {step.done ? "done" : "todo"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-base font-semibold">Google OAuth credentials</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Google Cloud Console → Credentials → Create OAuth Client ID (Web application). Niche gulo copy kore Google e paste koro, tarpor Client ID/Secret ekhane save koro.
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge variant={configured ? "default" : "secondary"} className={configured ? "bg-emerald-500/15 text-emerald-600" : ""}>
              <span className={cn("mr-1.5 inline-block h-1.5 w-1.5 rounded-full", configured ? "bg-emerald-500" : "bg-muted-foreground/60")} />
              {configured ? "Enabled — custom credentials" : "Not configured"}
            </Badge>
            {(cur.google_oauth_client_id?.updated_at || cur.google_oauth_client_secret?.updated_at) && (
              <div className="text-[11px] text-muted-foreground">
                {(() => {
                  const dates = [cur.google_oauth_client_id?.updated_at, cur.google_oauth_client_secret?.updated_at]
                    .filter(Boolean) as string[];
                  const latest = dates.sort().at(-1)!;
                  const latestKey = cur.google_oauth_client_secret?.updated_at === latest
                    ? cur.google_oauth_client_secret
                    : cur.google_oauth_client_id;
                  const who = latestKey?.updated_by_name || latestKey?.updated_by_email || "unknown";
                  return `Last updated ${format(new Date(latest), "PPpp")} · by ${who}`;
                })()}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4">
          <div className="rounded-md border bg-secondary/30 p-3">
            <Label className="text-xs">Authorized JavaScript origin</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input readOnly value={origin} className="font-mono text-xs" />
              <Button size="icon" variant="outline" onClick={() => copy(origin)}>
                <Sparkles className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="rounded-md border bg-secondary/30 p-3">
            <Label className="text-xs">Authorized redirect URI (paste into Google → Credentials)</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input readOnly value={callbackUrl} placeholder="https://orbitchatbot.com/auth/v1/callback" className="font-mono text-xs" />
              <Button size="icon" variant="outline" disabled={!callbackUrl} onClick={() => copy(callbackUrl)}>
                <Sparkles className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              OAuth consent screen e scopes: <code>openid</code>, <code>.../auth/userinfo.email</code>, <code>.../auth/userinfo.profile</code>.
            </div>
          </div>

          <div>
            <Label className="text-xs">Google Client ID</Label>
            <Input
              className="mt-1 font-mono"
              placeholder={cur.google_oauth_client_id?.value ?? "xxxxxxxx.apps.googleusercontent.com"}
              value={form.client_id}
              onChange={(e) => setForm((s) => ({ ...s, client_id: e.target.value }))}
            />
            {cur.google_oauth_client_id?.value && (
              <div className="mt-1 text-[11px] text-muted-foreground">
                Current: {cur.google_oauth_client_id.value} · Updated {cur.google_oauth_client_id.updated_at ? format(new Date(cur.google_oauth_client_id.updated_at), "PPpp") : "—"}
                {(cur.google_oauth_client_id.updated_by_name || cur.google_oauth_client_id.updated_by_email) && (
                  <> · by {cur.google_oauth_client_id.updated_by_name || cur.google_oauth_client_id.updated_by_email}</>
                )}
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs">Google Client Secret</Label>
            <Input
              type="password"
              className="mt-1 font-mono"
              placeholder={cur.google_oauth_client_secret?.value ? "•••••••• (saved — enter to replace)" : "GOCSPX-..."}
              value={form.client_secret}
              onChange={(e) => setForm((s) => ({ ...s, client_secret: e.target.value }))}
            />
            <div className="mt-1 text-[11px] text-muted-foreground">
              Google Cloud → Credentials → your OAuth Client → Client secret. Stored encrypted, super_admin only.
              {cur.google_oauth_client_secret?.updated_at && (
                <>
                  {" "}· Updated {format(new Date(cur.google_oauth_client_secret.updated_at), "PPpp")}
                  {(cur.google_oauth_client_secret.updated_by_name || cur.google_oauth_client_secret.updated_by_email) && (
                    <> · by {cur.google_oauth_client_secret.updated_by_name || cur.google_oauth_client_secret.updated_by_email}</>
                  )}
                </>
              )}
            </div>
          </div>


          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] text-muted-foreground">
              Google OAuth credentials save korar por Platform Settings-e apply hoye jabe.
            </div>
            <div className="flex gap-2">
              <Button
                onClick={onSave}
                disabled={save.isPending || (!form.client_id.trim() && !form.client_secret.trim())}
              >
                {save.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Save credentials
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function YouTubeAuthCard() {
  const { data, isLoading } = usePlatformSettings();
  const saveYoutube = useSaveYoutubeCredentials();
  const removeYoutube = useRemoveYoutubeCredentials();

  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [parsedPreview, setParsedPreview] = useState<{
    clientId: string;
    projectId: string;
    clientSecretMasked: string;
  } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const cur = data ?? {};
  const clientId = cur.youtube_oauth_client_id?.value;
  const projectId = cur.youtube_oauth_project_id?.value;
  const jsonFilename = cur.youtube_oauth_json_filename?.value || "client_secret.json";
  const updatedAt = cur.youtube_oauth_client_id?.updated_at;
  const updatedByEmail = cur.youtube_oauth_client_id?.updated_by_email;

  const isConfigured = Boolean(clientId);

  const authUrl =
    (import.meta as any).env?.VITE_ORBIT_API_URL ||
    (typeof window !== "undefined" ? window.location.origin : "") ||
    "https://orbitchatbot.com";
  const callbackUrl = `${authUrl.replace(/\/$/, "")}/auth/v1/callback`;
  const dedicatedYoutubeCallback = `${authUrl.replace(/\/$/, "")}/api/public/oauth/youtube/callback`;

  const copy = (v: string, label = "Copied") => {
    navigator.clipboard.writeText(v);
    toast.success(label);
  };

  const handleFileProcess = (file: File) => {
    setParseError(null);
    setParsedPreview(null);
    setSelectedFile(file);

    if (!file.name.toLowerCase().endsWith(".json")) {
      setParseError("Please select a valid .json credentials file downloaded from Google Cloud Console.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        setFileContent(text);
        const parsed = JSON.parse(text);
        const root = parsed.web || parsed.installed || parsed;
        const cId = String(root.client_id || "").trim();
        const cSec = String(root.client_secret || "").trim();
        const pId = String(root.project_id || "").trim();

        if (!cId || !cSec) {
          setParseError("Could not find client_id or client_secret in the uploaded JSON file. Please ensure this is an OAuth 2.0 Client credentials JSON file.");
          return;
        }

        setParsedPreview({
          clientId: cId,
          projectId: pId || "Not specified",
          clientSecretMasked: cSec.slice(0, 6) + "••••••••" + cSec.slice(-4),
        });
      } catch (err: any) {
        setParseError("Failed to parse JSON file: " + (err?.message || "Invalid syntax"));
      }
    };
    reader.onerror = () => {
      setParseError("Failed to read file.");
    };
    reader.readAsText(file);
  };

  const handleUploadSubmit = async () => {
    if (!fileContent || !selectedFile || !parsedPreview) {
      toast.error("Please choose a valid credentials JSON file first.");
      return;
    }
    await saveYoutube.mutateAsync({
      jsonContent: fileContent,
      fileName: selectedFile.name,
    });
    setSelectedFile(null);
    setFileContent("");
    setParsedPreview(null);
    setParseError(null);
  };

  const handleRemove = async () => {
    await removeYoutube.mutateAsync();
    setConfirmRemoveOpen(false);
    setSelectedFile(null);
    setFileContent("");
    setParsedPreview(null);
    setParseError(null);
  };

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card className="p-5 border-red-500/20 bg-gradient-to-br from-card via-card to-red-500/5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-600 ring-1 ring-red-600/20">
              <YouTubeIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-semibold flex items-center gap-2">
                <span>YouTube Automation — Google API Setup</span>
                {isConfigured ? (
                  <Badge className="bg-emerald-600 text-white border-0 text-[10px]">
                    <CheckCircle2 className="h-3 w-3 mr-1" /> Configured &amp; Active
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-amber-600 border-amber-500/30 text-[10px]">
                    Not Configured
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Configure your Google Cloud OAuth 2.0 credentials specifically for YouTube comment automation. Upload your OAuth client credentials JSON file downloaded from Google Cloud Console to dynamically configure the integration.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button asChild size="sm" variant="outline" className="border-red-500/30 hover:bg-red-500/10">
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Credentials
              </a>
            </Button>
            <Button asChild size="sm" className="bg-red-600 hover:bg-red-700 text-white">
              <a
                href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Enable YouTube API
              </a>
            </Button>
          </div>
        </div>
      </Card>

      {/* Dynamic JSON Credentials Card */}
      <Card className="p-6">
        <div className="flex items-center justify-between border-b pb-4">
          <div>
            <div className="text-sm font-semibold">Google API Client Credentials (JSON)</div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Upload the JSON credentials file directly downloaded from Google Cloud Console (OAuth 2.0 Client IDs).
            </p>
          </div>
          {isConfigured && (
            <Badge className="bg-emerald-600/10 text-emerald-600 border border-emerald-500/30 gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Active
            </Badge>
          )}
        </div>

        {isConfigured ? (
          /* Configured State View */
          <div className="mt-5 space-y-5">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-emerald-600/10 text-emerald-600">
                    <FileCode className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{jsonFilename}</span>
                      <Badge variant="outline" className="text-[10px] bg-background">OAuth 2.0 Web Client</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Project ID: <span className="font-mono text-foreground font-medium">{projectId || "—"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={() => setConfirmRemoveOpen(true)}
                    disabled={removeYoutube.isPending}
                  >
                    {removeYoutube.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Remove JSON File
                  </Button>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-emerald-500/20 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Client ID:</span>
                  <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[11px] bg-background/80 p-1.5 rounded border">
                    <span className="truncate flex-1">{clientId}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-5 w-5 shrink-0"
                      onClick={() => copy(clientId, "Client ID copied")}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Client Secret:</span>
                  <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[11px] bg-background/80 p-1.5 rounded border text-muted-foreground">
                    <span className="flex-1">••••••••••••••••••••••••••••••••</span>
                    <Badge variant="secondary" className="text-[10px] py-0 h-4">Protected</Badge>
                  </div>
                </div>
              </div>

              {(updatedAt || updatedByEmail) && (
                <div className="mt-3 text-[11px] text-muted-foreground flex items-center gap-2">
                  <Clock className="h-3 w-3" />
                  <span>
                    Configured {updatedAt ? formatDistanceToNowStrict(new Date(updatedAt), { addSuffix: true }) : ""}
                    {updatedByEmail ? ` by ${updatedByEmail}` : ""}
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs text-muted-foreground">
              YouTube comment automation is currently using these credentials. To replace them with a different Google Cloud project, click <strong>Remove JSON File</strong> above and upload your new credentials file.
            </p>
          </div>
        ) : (
          /* Upload State View */
          <div className="mt-5 space-y-4">
            <div
              className={cn(
                "relative flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors cursor-pointer",
                isDragging
                  ? "border-red-500 bg-red-500/5"
                  : "border-border hover:border-red-500/50 hover:bg-muted/40",
                selectedFile && "border-emerald-500 bg-emerald-500/5"
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleFileProcess(file);
              }}
              onClick={() => {
                const input = document.getElementById("youtube-json-upload-input");
                input?.click();
              }}
            >
              <input
                id="youtube-json-upload-input"
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileProcess(file);
                }}
              />

              <div className="grid h-12 w-12 place-items-center rounded-full bg-red-500/10 text-red-600 mb-3">
                <Upload className="h-6 w-6" />
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {selectedFile ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      Selected: {selectedFile.name}
                    </span>
                  ) : (
                    "Click to choose or drag & drop Google API JSON file"
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Upload your downloaded <span className="font-mono text-foreground font-medium">client_secret_*.json</span> file
                </p>
              </div>
            </div>

            {parseError && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            )}

            {parsedPreview && (
              <div className="rounded-lg border border-emerald-500/30 bg-card p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" /> Valid OAuth Credentials Detected
                  </span>
                  <span className="text-muted-foreground">{selectedFile?.name}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded bg-muted/50 border">
                    <div className="text-[10px] text-muted-foreground font-sans uppercase">Project ID</div>
                    <div className="truncate text-foreground mt-0.5">{parsedPreview.projectId}</div>
                  </div>
                  <div className="p-2 rounded bg-muted/50 border">
                    <div className="text-[10px] text-muted-foreground font-sans uppercase">Client Secret</div>
                    <div className="truncate text-foreground mt-0.5">{parsedPreview.clientSecretMasked}</div>
                  </div>
                  <div className="sm:col-span-2 p-2 rounded bg-muted/50 border">
                    <div className="text-[10px] text-muted-foreground font-sans uppercase">Client ID</div>
                    <div className="truncate text-foreground mt-0.5">{parsedPreview.clientId}</div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedFile(null);
                      setFileContent("");
                      setParsedPreview(null);
                      setParseError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
                    onClick={handleUploadSubmit}
                    disabled={saveYoutube.isPending}
                  >
                    {saveYoutube.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save &amp; Activate Credentials
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Step by Step Setup Instructions */}
      <Card className="p-6">
        <div className="flex items-center gap-2 text-sm font-semibold mb-4">
          <YouTubeIcon className="h-4 w-4 text-red-600" />
          <span>YouTube Automation — Step-by-Step Google API Setup Guide</span>
        </div>

        <div className="grid gap-4">
          {/* Step 1: Enable YouTube Data API v3 */}
          <div className="rounded-md border bg-secondary/30 p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="font-semibold text-foreground">1. Enable YouTube Data API v3</span>
              <a
                href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline text-[11px] flex items-center gap-1 font-normal"
              >
                Open in Library <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Open the link above in Google Cloud Console and click <strong>&quot;ENABLE&quot;</strong>. This allows Orbit to access the YouTube Data API for syncing viewer comments and posting automated replies.
            </p>
          </div>

          {/* Step 2: Authorized Redirect URIs */}
          <div className="rounded-md border bg-secondary/30 p-4 space-y-2">
            <div className="text-xs font-semibold text-foreground">
              2. Authorized Redirect URIs (Google Cloud → Credentials → OAuth 2.0 Client)
            </div>
            <p className="text-[11px] text-muted-foreground">
              Add both URIs under <strong>Authorized redirect URIs</strong> in your OAuth 2.0 Web Client in Google Cloud Console:
            </p>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input readOnly value={callbackUrl} className="font-mono text-xs h-8" />
                <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs shrink-0" onClick={() => copy(callbackUrl, "Primary callback copied")}>
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copy Primary
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Input readOnly value={dedicatedYoutubeCallback} className="font-mono text-xs h-8" />
                <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs shrink-0" onClick={() => copy(dedicatedYoutubeCallback, "Dedicated callback copied")}>
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copy Dedicated
                </Button>
              </div>
            </div>
          </div>

          {/* Step 3: Required Scopes */}
          <div className="rounded-md border bg-secondary/30 p-4 space-y-2">
            <div className="text-xs font-semibold text-foreground">
              3. Required Scopes (OAuth Consent Screen → Edit App → Scopes)
            </div>
            <p className="text-[11px] text-muted-foreground">
              Add or verify these two YouTube scopes in your Google OAuth consent screen:
            </p>
            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between p-2 rounded bg-muted/60 border border-border/40">
                <span className="select-all truncate">https://www.googleapis.com/auth/youtube.force-ssl</span>
                <Button size="icon" variant="ghost" className="h-5 w-5 shrink-0 ml-2" onClick={() => copy("https://www.googleapis.com/auth/youtube.force-ssl", "Scope copied")}>
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-muted/60 border border-border/40">
                <span className="select-all truncate">https://www.googleapis.com/auth/youtube.readonly</span>
                <Button size="icon" variant="ghost" className="h-5 w-5 shrink-0 ml-2" onClick={() => copy("https://www.googleapis.com/auth/youtube.readonly", "Scope copied")}>
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>

          {/* Step 4: Download OAuth Client JSON */}
          <div className="rounded-md border bg-secondary/30 p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="font-semibold text-foreground">4. Download OAuth 2.0 Credentials JSON</span>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline text-[11px] flex items-center gap-1 font-normal"
              >
                Go to Credentials <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              In Google Cloud Console under <strong>Credentials → OAuth 2.0 Client IDs</strong>, click the <strong>Download JSON</strong> icon next to your client ID. Then upload that file above to automatically save and activate YouTube Automation.
            </p>
          </div>

          {/* Step 5: Test Users & Publishing Status Notice */}
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>Publishing Status &amp; Test Users Notice</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              If your Google OAuth Consent Screen publishing status is set to <strong>&quot;Testing&quot;</strong>, Google restricts authentication strictly to accounts listed under <strong>Test Users</strong>. Make sure to add the authorized Google account under <strong>OAuth consent screen → Test users</strong>, or click <strong>&quot;Publish App&quot;</strong> for public access across all workspace users.
            </p>
          </div>
        </div>
      </Card>

      {/* Confirm Remove Dialog */}
      <AlertDialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove YouTube Google API Credentials?</AlertDialogTitle>
            <AlertDialogDescription>
              This will wipe all stored YouTube OAuth credentials (Client ID, Secret, and JSON file data) from platform settings. Workspace users will not be able to connect YouTube channels until new credentials are uploaded.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleRemove}
            >
              {removeYoutube.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Yes, Remove Credentials"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


/* ─── AI providers (model API keys) ─── */

type AiProviderStatus = Record<
  string,
  { hasKey: boolean; keySource: "settings" | "env" | null; enabled: boolean; baseUrl: string | null }
>;

/** Settings prefix → the provider name the server reports status under. */
const PREFIX_TO_PROVIDER: Record<string, string> = {
  ai_google: "gemini",
  ai_openai: "openai",
  ai_anthropic: "anthropic",
  ai_deepseek: "deepseek",
  // [AI-POSTS · Ahasanul] The OpenRouter gateway card.
  ai_openrouter: "openrouter",
};

type AiProviderDef = {
  /** Matches PROVIDER_DEFS[...].settingPrefix in ai-provider.server.ts. */
  prefix: string;
  name: string;
  description: string;
  keyPlaceholder: string;
  baseUrlPlaceholder: string;
  models: string[];
  docsUrl: string;
};

// Keeping this list beside the server's PROVIDER_DEFS rather than importing it
// avoids pulling a server module into the browser bundle. The prefixes are the
// contract between the two.
const AI_PROVIDERS: AiProviderDef[] = [
  // [AI-POSTS · Ahasanul] First, because when it is on it carries every
  // provider below: one key for all models, their own keys become optional.
  {
    prefix: "ai_openrouter",
    name: "OpenRouter",
    description: "One key for every model below. On: all run through OpenRouter. Off: each uses its own key.",
    keyPlaceholder: "sk-or-...",
    baseUrlPlaceholder: "https://openrouter.ai/api/v1",
    models: ["Gemini", "GPT-5.6", "Claude", "DeepSeek", "Qwen"],
    docsUrl: "https://openrouter.ai/models",
  },
  {
    prefix: "ai_google",
    name: "Google (Gemini)",
    description: "Gemini Flash and Pro. Reads images and video as well as text.",
    keyPlaceholder: "AIza...",
    baseUrlPlaceholder: "https://generativelanguage.googleapis.com/v1beta/openai",
    models: ["Gemini 3.6 Flash", "Gemini 3.5 Flash", "Gemini 3.1 Flash-Lite"],
    docsUrl: "https://ai.google.dev/gemini-api/docs/pricing",
  },
  {
    prefix: "ai_openai",
    name: "OpenAI",
    description: "The GPT-5.6 tiers, from the light luna up to the flagship sol.",
    keyPlaceholder: "sk-...",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    models: ["GPT-5.6 sol", "GPT-5.6 terra", "GPT-5.6 luna"],
    docsUrl: "https://platform.openai.com/docs/pricing",
  },
  {
    prefix: "ai_anthropic",
    name: "Anthropic (Claude)",
    description: "Claude Sonnet and Haiku. Strong on long, nuanced conversations.",
    keyPlaceholder: "sk-ant-...",
    baseUrlPlaceholder: "https://api.anthropic.com/v1",
    models: ["Claude Sonnet 5", "Claude Haiku 4.5"],
    docsUrl: "https://docs.anthropic.com/en/docs/about-claude/pricing",
  },
  {
    prefix: "ai_deepseek",
    name: "DeepSeek",
    description: "Lowest cost per reply. Note the peak-hour rate is double.",
    keyPlaceholder: "sk-...",
    baseUrlPlaceholder: "https://api.deepseek.com/v1",
    models: ["DeepSeek Chat"],
    docsUrl: "https://api-docs.deepseek.com/quick_start/pricing",
  },
];

function AiProviderTab() {
  const { data, isLoading } = usePlatformSettings();
  const save = useSetPlatformSetting();
  const statusFn = useServerFn(getAiProviderStatus);
  const qc = useQueryClient();
  const { data: status } = useQuery({
    queryKey: ["ai-provider-status"],
    queryFn: () => statusFn({}) as Promise<AiProviderStatus>,
  });

  // The switch and the badges read from this query, so every write has to
  // refresh it — otherwise the toast says "switched off" while the control
  // still shows On.
  const refreshStatus = () => qc.invalidateQueries({ queryKey: ["ai-provider-status"] });

  // Checking a provider asks it to answer on each model and keeps only the
  // ones that do, because a documented model id is not proof it will serve.
  const verifyFn = useServerFn(verifyAiProviderModels);
  const [checking, setChecking] = useState<string | null>(null);
  const [checkResults, setCheckResults] = useState<
    Record<string, Array<{ model: string; ok: boolean; error?: string }>>
  >({});

  async function handleVerify(p: AiProviderDef) {
    setChecking(p.prefix);
    try {
      const provider = PREFIX_TO_PROVIDER[p.prefix];
      const res = (await verifyFn({ data: { provider } })) as {
        results: Array<{ model: string; ok: boolean; error?: string }>;
        working: string[];
      };
      setCheckResults((r) => ({ ...r, [p.prefix]: res.results }));
      await qc.invalidateQueries({ queryKey: ["available-models"] });
      toast.success(
        res.working.length
          ? `${p.name}: ${res.working.length} of ${res.results.length} models answered`
          : `${p.name}: no model answered — check the key`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Check failed");
    } finally {
      setChecking(null);
    }
  }
  const settings: SettingsMap = data ?? {};
  const [forms, setForms] = useState<Record<string, { api_key: string; base_url: string }>>({});

  const formFor = (prefix: string) => forms[prefix] ?? { api_key: "", base_url: "" };
  const setField = (prefix: string, field: "api_key" | "base_url", value: string) =>
    setForms((s) => ({ ...s, [prefix]: { ...formFor(prefix), [field]: value } }));

  // A provider counts as configured when a key exists anywhere — Settings or
  // the server's .env. Reading only the saved value made a working provider
  // look unconfigured, which is how this screen first appeared.
  const statusOf = (prefix: string) => status?.[PREFIX_TO_PROVIDER[prefix]];
  const hasKey = (prefix: string) =>
    statusOf(prefix)?.hasKey ?? Boolean(settings[`${prefix}_api_key`]?.value);
  const isEnabled = (prefix: string) =>
    statusOf(prefix)?.enabled ?? settings[`${prefix}_enabled`]?.value !== "false";
  const activeCount = AI_PROVIDERS.filter((p) => hasKey(p.prefix) && isEnabled(p.prefix)).length;

  async function handleToggle(p: AiProviderDef, on: boolean) {
    await save.mutateAsync({ key: `${p.prefix}_enabled`, value: on ? "true" : "false" });
    await refreshStatus();
    toast.success(
      on
        ? `${p.name} is now offered to customers`
        : `${p.name} hidden from the model list — still used behind the scenes`,
    );
  }

  async function handleSave(p: AiProviderDef) {
    const form = formFor(p.prefix);
    const writes: Array<Promise<unknown>> = [];
    if (form.api_key.trim()) {
      writes.push(
        save.mutateAsync({
          key: `${p.prefix}_api_key`,
          value: form.api_key.trim(),
          is_secret: true,
        }),
      );
    }
    if (form.base_url.trim()) {
      writes.push(save.mutateAsync({ key: `${p.prefix}_base_url`, value: form.base_url.trim() }));
    }
    if (writes.length === 0) return;
    await Promise.all(writes);
    await refreshStatus();
    setForms((s) => ({ ...s, [p.prefix]: { api_key: "", base_url: "" } }));
    toast.success(`${p.name} saved`);
    // Saving a key is exactly when we can find out what it can reach.
    await handleVerify(p);
  }

  async function handleRemove(p: AiProviderDef) {
    await Promise.all([
      save.mutateAsync({ key: `${p.prefix}_api_key`, value: "" }),
      save.mutateAsync({ key: `${p.prefix}_base_url`, value: "" }),
    ]);
    await refreshStatus();
    toast.success(`${p.name} removed`);
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-base font-semibold">AI providers</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Add a key and that provider&apos;s models appear in the agent list. Switch a provider
              off to withdraw it from that list without discarding the key — it keeps working
              behind the scenes, which is how a photo still gets read when the self-hosted model
              is the one answering.
            </div>
          </div>
          <div className="shrink-0 text-right">
            <span className="text-2xl font-semibold">{activeCount}</span>
            <span className="text-sm text-muted-foreground"> / {AI_PROVIDERS.length}</span>
            <div className="text-[11px] text-muted-foreground">active</div>
          </div>
        </div>
        <div className="mt-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
          Keys are billed to whichever account you add here, across every workspace. The
          self-hosted model stays free and needs no key.
        </div>
      </Card>

      {isLoading ? (
        <Card className="p-5 text-sm text-muted-foreground">Loading…</Card>
      ) : (
        AI_PROVIDERS.map((p) => {
          const st = statusOf(p.prefix);
          const configured = hasKey(p.prefix);
          const enabled = isEnabled(p.prefix);
          const fromEnv = st?.keySource === "env";
          const form = formFor(p.prefix);
          const currentBaseUrl = settings[`${p.prefix}_base_url`]?.value ?? st?.baseUrl ?? undefined;
          return (
            <Card key={p.prefix} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold">{p.name}</span>
                    <Badge variant={configured ? "default" : "secondary"}>
                      {!configured
                        ? "No key"
                        : fromEnv
                          ? "Key from server .env"
                          : "Key saved here"}
                    </Badge>
                    {configured && !enabled && (
                      <Badge variant="secondary">Hidden from customers</Badge>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{p.description}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {p.models.map((m) => (
                      <span
                        key={m}
                        className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <a
                    href={p.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    Pricing &amp; keys
                  </a>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {enabled ? "Offered" : "Hidden"}
                    </span>
                    <Switch
                      checked={enabled}
                      disabled={!configured || save.isPending}
                      onCheckedChange={(v) => handleToggle(p, v)}
                      aria-label={`Turn ${p.name} ${enabled ? "off" : "on"}`}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="text-xs">API key</Label>
                  <Input
                    className="mt-1 font-mono"
                    type="password"
                    autoComplete="off"
                    placeholder={configured ? "•••••••• (saved)" : p.keyPlaceholder}
                    value={form.api_key}
                    onChange={(e) => setField(p.prefix, "api_key", e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Base URL</Label>
                  <Input
                    className="mt-1 font-mono"
                    placeholder={currentBaseUrl || p.baseUrlPlaceholder}
                    value={form.base_url}
                    onChange={(e) => setField(p.prefix, "base_url", e.target.value)}
                  />
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    Leave blank for the provider&apos;s own API. Point it at a gateway to route
                    through one instead.
                  </div>
                  {fromEnv && (
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      This key comes from the server&apos;s .env file. Saving one here replaces it.
                    </div>
                  )}
                </div>
              </div>

              {checkResults[p.prefix] && (
                <div className="mt-4 rounded-md border p-3">
                  <div className="text-xs font-semibold">Check result</div>
                  <div className="mt-2 space-y-1">
                    {checkResults[p.prefix].map((r) => (
                      <div key={r.model} className="flex items-start gap-2 text-[11px]">
                        <span className={r.ok ? "text-emerald-600" : "text-destructive"}>
                          {r.ok ? "✓" : "✕"}
                        </span>
                        <span className="font-mono">{r.model}</span>
                        {!r.ok && r.error && (
                          <span className="text-muted-foreground">— {r.error}</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 text-[11px] text-muted-foreground">
                    Only the ticked models are offered when setting up an agent.
                  </div>
                </div>
              )}

              <div className="mt-4 flex items-center justify-end gap-2">
                {configured && (
                  <Button
                    variant="outline"
                    disabled={save.isPending || checking === p.prefix}
                    onClick={() => handleVerify(p)}
                  >
                    {checking === p.prefix ? "Checking…" : "Check models"}
                  </Button>
                )}
                {configured && (
                  <Button
                    variant="outline"
                    disabled={save.isPending}
                    onClick={() => handleRemove(p)}
                  >
                    Remove key
                  </Button>
                )}
                <Button
                  disabled={save.isPending || (!form.api_key.trim() && !form.base_url.trim())}
                  onClick={() => handleSave(p)}
                >
                  Save
                </Button>
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
}
