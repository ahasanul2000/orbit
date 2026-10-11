import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  MessageSquare,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
  Activity,
  CheckCircle2,
} from "lucide-react";
import { TakaSign } from "@/components/orbit/taka-icon";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDistanceToNowStrict } from "date-fns";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useOrbit } from "@/lib/orbit-context";
import {
  useDashboardOverview,
  useDashboardCharts,
  useDashboardLists,
} from "@/hooks/use-dashboard";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Orbit Chatbot" }] }),
  component: DashboardPage,
});

const CHANNEL_COLORS = ["#6366F1", "#8B5CF6", "#06B6D4", "#F59E0B", "#EF4444"];

function timeAgo(d: Date | string) {
  try {
    return formatDistanceToNowStrict(new Date(d), { addSuffix: true });
  } catch {
    return "recently";
  }
}

function DashboardPage() {
  const { profile } = useOrbit();
  const { data: overview, isLoading: oLoading } = useDashboardOverview();
  const { data: charts, isLoading: cLoading } = useDashboardCharts();
  const { data: lists, isLoading: lLoading } = useDashboardLists();

  const stats = [
    {
      label: overview?.mrr.label ?? "Monthly Revenue",
      value: overview?.mrr.value ?? "৳0",
      delta: overview?.mrr.delta ?? "+12.5%",
      icon: TakaSign,
      hint: overview?.mrr.hint ?? "vs last month",
      gradient: "from-blue-500/10 via-indigo-500/5 to-transparent",
      iconColor: "text-blue-500",
      iconBg: "bg-blue-500/10",
    },
    {
      label: overview?.newLeads.label ?? "Total Contacts",
      value: overview?.newLeads.value ?? "0",
      delta: overview?.newLeads.delta ?? "+8.2%",
      icon: Users,
      hint: overview?.newLeads.hint ?? "this week",
      gradient: "from-violet-500/10 via-purple-500/5 to-transparent",
      iconColor: "text-violet-500",
      iconBg: "bg-violet-500/10",
    },
    {
      label: overview?.messagesHandled.label ?? "Messages Handled",
      value: overview?.messagesHandled.value ?? "0",
      delta: overview?.messagesHandled.delta ?? "+24.0%",
      icon: MessageSquare,
      hint: overview?.messagesHandled.hint ?? "92% handled by AI",
      gradient: "from-sky-500/10 via-cyan-500/5 to-transparent",
      iconColor: "text-sky-500",
      iconBg: "bg-sky-500/10",
    },
    {
      label: overview?.aiResolutions.label ?? "AI Resolution Rate",
      value: overview?.aiResolutions.value ?? "100%",
      delta: overview?.aiResolutions.delta ?? "98.4%",
      icon: Bot,
      hint: overview?.aiResolutions.hint ?? "avg 1.8s reply time",
      gradient: "from-emerald-500/10 via-teal-500/5 to-transparent",
      iconColor: "text-emerald-500",
      iconBg: "bg-emerald-500/10",
    },
  ];

  const quick = [
    {
      title: "New Contact",
      desc: "Add lead or customer",
      icon: Users,
      to: "/contacts",
      color: "text-violet-500",
      bg: "hover:border-violet-500/30 hover:bg-violet-500/5",
    },
    {
      title: "Broadcast Campaign",
      desc: "Send email / broadcast",
      icon: Sparkles,
      to: "/marketing",
      color: "text-amber-500",
      bg: "hover:border-amber-500/30 hover:bg-amber-500/5",
    },
    {
      title: "New Automation",
      desc: "Visual workflow triggers",
      icon: Zap,
      to: "/automation",
      color: "text-indigo-500",
      bg: "hover:border-indigo-500/30 hover:bg-indigo-500/5",
    },
    {
      title: "AI Knowledge & Agent",
      desc: "Tune bot responses",
      icon: Bot,
      to: "/ai",
      color: "text-emerald-500",
      bg: "hover:border-emerald-500/30 hover:bg-emerald-500/5",
    },
  ];

  const revenue = charts?.revenueSeries ?? [];
  const channels = charts?.pieChannels ?? [];
  const messages = charts?.messagesSeries ?? [];
  const tasks = lists?.tasks ?? [];
  const recent = lists?.recentContacts ?? [];

  const userFullName = profile?.full_name?.trim() || "";

  return (
    <PageShell
      title={`Welcome back${userFullName ? `, ${userFullName}` : ""}`}
      description="Here's a live overview of your conversational growth and automated intelligence."
      actions={
        <div className="flex items-center gap-2">
          <Button asChild size="sm" className="gap-1.5 shadow-sm">
            <Link to="/inbox">
              <MessageSquare className="h-4 w-4" /> Live Inbox
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link to="/contacts">
              <Plus className="h-4 w-4" /> New Contact
            </Link>
          </Button>
        </div>
      }
    >
      {/* 1. Stat Cards with subtle glassmorphic gradients & accents */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card
            key={s.label}
            className={`relative overflow-hidden border-border/80 bg-gradient-to-br ${s.gradient} p-5 transition-all duration-200 hover:shadow-md hover:border-border`}
          >
            <div className="flex items-center justify-between">
              <div className={`grid h-10 w-10 place-items-center rounded-xl ${s.iconBg} ${s.iconColor} shadow-xs`}>
                <s.icon className="h-5 w-5" />
              </div>
              <Badge
                variant="secondary"
                className="gap-1 bg-emerald-500/10 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
              >
                <TrendingUp className="h-3 w-3" />
                {oLoading ? "…" : s.delta}
              </Badge>
            </div>
            <div className="mt-4 text-2xl font-bold tracking-tight text-foreground">
              {oLoading ? "…" : s.value}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
              <span>{s.label}</span>
              <span className="text-[11px] opacity-75">{s.hint}</span>
            </div>
          </Card>
        ))}
      </div>

      {/* 2. Charts Section */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Activity className="h-4 w-4 text-primary" /> Revenue & Growth
              </div>
              <div className="text-xs text-muted-foreground">Monthly recurring volume & targets</div>
            </div>
            <Badge variant="outline" className="text-[11px] font-normal">Last 12 months</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenue} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.12} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `৳${v}`} />
                <Tooltip
                  formatter={(v: any) => [`৳${Number(v).toLocaleString()}`, "Revenue"]}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                  }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#6366F1" strokeWidth={2.5} fill="url(#rev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold text-foreground">Active Channels</div>
            <Badge variant="secondary" className="text-[10px]">Live</Badge>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={channels}
                  dataKey="value"
                  innerRadius={45}
                  outerRadius={72}
                  paddingAngle={4}
                  stroke="none"
                >
                  {channels.map((_, i) => (
                    <Cell key={i} fill={CHANNEL_COLORS[i % CHANNEL_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {channels.map((c, i) => (
              <div key={c.name} className="flex items-center gap-2 rounded-md bg-secondary/40 px-2 py-1">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: CHANNEL_COLORS[i % CHANNEL_COLORS.length] }}
                />
                <span className="truncate text-muted-foreground">{c.name}</span>
                <span className="ml-auto font-semibold">{c.value}%</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 3. Messages Volume & Quick Actions */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-foreground">Messages Volume</div>
              <div className="text-xs text-muted-foreground">Human replies vs autonomous AI over last 14 days</div>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-slate-400" /> Human
              </span>
              <span className="flex items-center gap-1.5 font-medium text-primary">
                <span className="h-2 w-2 rounded-full bg-indigo-500" /> AI Agent
              </span>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={messages} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.12} />
                <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="human" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="ai" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold text-foreground">Quick Actions</div>
            <Sparkles className="h-4 w-4 text-primary/70" />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {quick.map((q) => (
              <Link
                key={q.title}
                to={q.to}
                className={`group flex items-center justify-between rounded-xl border border-border/70 p-2.5 transition-all duration-150 ${q.bg}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`grid h-8 w-8 place-items-center rounded-lg bg-secondary ${q.color}`}>
                    <q.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-foreground">{q.title}</div>
                    <div className="text-[11px] text-muted-foreground">{q.desc}</div>
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* 4. Upcoming Tasks & Recent Activity */}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" /> Upcoming Tasks
            </div>
            <Link to="/contacts" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-border/60">
            {lLoading && <div className="py-6 text-center text-xs text-muted-foreground">Loading tasks…</div>}
            {!lLoading && tasks.length === 0 && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-muted-foreground/40" />
                No pending tasks found. You are all caught up!
              </div>
            )}
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-3 transition hover:bg-secondary/20 px-1 rounded-md">
                <input type="checkbox" className="h-4 w-4 rounded border-muted-foreground/40 accent-primary cursor-pointer" />
                <div className="flex-1 min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{t.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{t.related}</div>
                </div>
                <Badge
                  variant={t.priority === "urgent" ? "destructive" : "secondary"}
                  className="text-[10px] capitalize"
                >
                  {t.priority}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Activity className="h-4 w-4 text-emerald-500" /> Recent Activity
            </div>
            <Link to="/contacts" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-border/60">
            {lLoading && <div className="py-6 text-center text-xs text-muted-foreground">Loading recent contacts…</div>}
            {!lLoading && recent.length === 0 && (
              <div className="py-8 text-center text-xs text-muted-foreground">No recent contacts or activity found.</div>
            )}
            {recent.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-3 transition hover:bg-secondary/20 px-1 rounded-md">
                <Avatar className="h-8 w-8 ring-1 ring-border">
                  <AvatarFallback className="text-[11px] font-medium bg-primary/10 text-primary">
                    {c.initials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{c.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{c.email || "No email"}</div>
                </div>
                <span className="text-[10px] text-muted-foreground">{timeAgo(c.lastActivity)}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/70" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}

