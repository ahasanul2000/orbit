import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { getDefaultRouteForUser } from "@/features/users/permissions";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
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

const CHANNEL_COLORS = ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6"];

function timeAgo(d: Date | string) {
  try {
    return formatDistanceToNowStrict(new Date(d), { addSuffix: true });
  } catch {
    return "recently";
  }
}

function DashboardPage() {
  const { profile, isOwner, canAccess } = useOrbit();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOwner) {
      const dest = getDefaultRouteForUser(isOwner, canAccess);
      navigate({ to: dest as any, replace: true });
    }
  }, [isOwner, canAccess, navigate]);

  if (!isOwner) {
    return null;
  }
  const { data: overview, isLoading: oLoading } = useDashboardOverview();
  const { data: charts, isLoading: cLoading } = useDashboardCharts();
  const { data: lists, isLoading: lLoading } = useDashboardLists();

  const stats = [
    {
      label: overview?.conversations.label ?? "Total Conversations",
      value: overview?.conversations.value ?? "0",
      delta: overview?.conversations.delta ?? "+0%",
      icon: MessageSquare,
      hint: overview?.conversations.hint ?? "Across all channels",
      gradient: "from-blue-500/10 via-indigo-500/5 to-transparent",
      iconColor: "text-blue-500",
      iconBg: "bg-blue-500/10",
    },
    {
      label: overview?.messagesHandled.label ?? "Messages Handled",
      value: overview?.messagesHandled.value ?? "0",
      delta: overview?.messagesHandled.delta ?? "0% AI",
      icon: MessageCircle,
      hint: overview?.messagesHandled.hint ?? "Live message volume",
      gradient: "from-sky-500/10 via-cyan-500/5 to-transparent",
      iconColor: "text-sky-500",
      iconBg: "bg-sky-500/10",
    },
    {
      label: overview?.aiResolutions.label ?? "AI Resolution Rate",
      value: overview?.aiResolutions.value ?? "0%",
      delta: overview?.aiResolutions.delta ?? "0 resolved",
      icon: Bot,
      hint: overview?.aiResolutions.hint ?? "Resolved autonomously",
      gradient: "from-emerald-500/10 via-teal-500/5 to-transparent",
      iconColor: "text-emerald-500",
      iconBg: "bg-emerald-500/10",
    },
    {
      label: overview?.avgResponseTime.label ?? "Avg Response Time",
      value: overview?.avgResponseTime.value ?? "—",
      delta: overview?.avgResponseTime.delta ?? "Live speed",
      icon: Clock,
      hint: overview?.avgResponseTime.hint ?? "Inbound to reply",
      gradient: "from-violet-500/10 via-purple-500/5 to-transparent",
      iconColor: "text-violet-500",
      iconBg: "bg-violet-500/10",
    },
  ];

  const channels = charts?.pieChannels ?? [];
  const messages = charts?.messagesSeries ?? [];
  const response = charts?.responseSeries ?? [];
  const convActivity = charts?.convSeries ?? [];
  const topAgents = charts?.topAgents ?? [];

  const tasks = lists?.tasks ?? [];
  const recent = lists?.recentContacts ?? [];

  const userFullName = profile?.full_name?.trim() || "";

  return (
    <PageShell
      title={`Welcome back${userFullName ? `, ${userFullName}` : ""}`}
      description="Real-time operational dashboard for conversations, AI intelligence, and team performance."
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
      {/* 1. Stat Cards */}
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

      {/* 2. Messages Volume & Active Channels */}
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
            {cLoading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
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
            )}
          </div>
        </Card>

        <Card className="p-5 border-border/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="text-sm font-semibold text-foreground">Active Channels</div>
              <Badge variant="secondary" className="text-[10px]">Live</Badge>
            </div>
            <div className="h-44">
              {cLoading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : channels.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                  No active channels yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={channels}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {channels.map((_, i) => (
                        <Cell key={i} fill={CHANNEL_COLORS[i % CHANNEL_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${item.payload.count} conversations (${val}%)`,
                        name,
                      ]}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          {channels.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 justify-center">
              {channels.map((c, i) => (
                <div key={c.name} className="flex items-center gap-1.5 rounded-md bg-secondary/40 px-2 py-0.5 text-[11px]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: CHANNEL_COLORS[i % CHANNEL_COLORS.length] }}
                  />
                  <span className="text-muted-foreground">{c.name}:</span>
                  <span className="font-semibold text-foreground">{c.count} ({c.value}%)</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 3. Conversation Activity & Avg Response Time (From Analytics) */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Daily Conversation Activity
              </div>
              <div className="text-xs text-muted-foreground">
                Total customer conversations vs resolved over last 14 days
              </div>
            </div>
            <Badge variant="outline" className="text-[11px] font-normal">
              Last 14 days
            </Badge>
          </div>
          <div className="h-56">
            {cLoading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={convActivity} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.12} />
                  <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                  <Line
                    name="Total Conversations"
                    type="monotone"
                    dataKey="total"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    name="Resolved"
                    type="monotone"
                    dataKey="resolved"
                    stroke="#10B981"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-foreground">Response Time</div>
              <div className="text-xs text-muted-foreground">Inbound to reply (seconds)</div>
            </div>
            <Clock className="h-4 w-4 text-violet-500" />
          </div>
          <div className="h-56">
            {cLoading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={response} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.12} />
                  <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    formatter={(v: any) => [`${v}s`, "Avg Reply Speed"]}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="seconds"
                    stroke="#8B5CF6"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* 4. Active Agents Ranking, Upcoming Tasks & Recent Activity */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {/* Active Agents (From Analytics) */}
        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Bot className="h-4 w-4 text-primary" /> Active Agents &amp; Team
            </div>
            <Badge variant="secondary" className="text-[10px]">Leaderboard</Badge>
          </div>
          <div className="space-y-3">
            {cLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
              </div>
            ) : topAgents.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No active agents or team members found
              </div>
            ) : (
              topAgents.map((a, i) => (
                <div key={a.id} className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-secondary/30 transition">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-secondary text-[11px] font-semibold text-foreground">
                    #{i + 1}
                  </span>
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    {a.type === "ai" ? (
                      <Bot className="h-3.5 w-3.5" />
                    ) : (
                      <User className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-xs font-semibold text-foreground">{a.name}</div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {a.role} · {a.metric}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Upcoming Tasks */}
        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Upcoming Tasks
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
                No pending tasks found. All caught up!
              </div>
            )}
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-2.5 transition hover:bg-secondary/20 px-1 rounded-md">
                <input type="checkbox" className="h-4 w-4 rounded border-muted-foreground/40 accent-primary cursor-pointer" />
                <div className="flex-1 min-w-0">
                  <div className="truncate text-xs font-medium text-foreground">{t.title}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{t.related}</div>
                </div>
                <Badge
                  variant={t.priority === "urgent" ? "destructive" : "secondary"}
                  className="text-[10px] capitalize shrink-0"
                >
                  {t.priority}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent Activity */}
        <Card className="p-5 border-border/80 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Activity className="h-4 w-4 text-primary" /> Recent Activity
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
              <div key={c.id} className="flex items-center gap-3 py-2.5 transition hover:bg-secondary/20 px-1 rounded-md">
                <Avatar className="h-7 w-7 ring-1 ring-border shrink-0">
                  <AvatarFallback className="text-[10px] font-medium bg-primary/10 text-primary">
                    {c.initials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="truncate text-xs font-medium text-foreground">{c.name}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{c.email || "No email"}</div>
                </div>
                <span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(c.lastActivity)}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground/70 shrink-0" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
