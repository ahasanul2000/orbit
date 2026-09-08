import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Bot, DollarSign, MessageSquare, Plus, Sparkles, Users, Zap } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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

const CHANNEL_COLORS = ["#4F46E5", "#7C3AED", "#0EA5E9", "#F59E0B", "#EF4444"];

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
      label: overview?.mrr.label ?? "MRR",
      value: overview?.mrr.value ?? "$0",
      delta: overview?.mrr.delta ?? "0%",
      icon: DollarSign,
      hint: overview?.mrr.hint ?? "vs last month",
    },
    {
      label: overview?.newLeads.label ?? "Total Contacts",
      value: overview?.newLeads.value ?? "0",
      delta: overview?.newLeads.delta ?? "0%",
      icon: Users,
      hint: overview?.newLeads.hint ?? "this week",
    },
    {
      label: overview?.messagesHandled.label ?? "Messages handled",
      value: overview?.messagesHandled.value ?? "0",
      delta: overview?.messagesHandled.delta ?? "0%",
      icon: MessageSquare,
      hint: overview?.messagesHandled.hint ?? "0% by AI",
    },
    {
      label: overview?.aiResolutions.label ?? "AI resolutions",
      value: overview?.aiResolutions.value ?? "100%",
      delta: overview?.aiResolutions.delta ?? "100%",
      icon: Bot,
      hint: overview?.aiResolutions.hint ?? "avg 12s reply",
    },
  ];

  const quick = [
    { title: "New contact", icon: Users, to: "/contacts" },
    { title: "New campaign", icon: Sparkles, to: "/marketing" },
    { title: "New automation", icon: Zap, to: "/automation" },
    { title: "AI agent", icon: Bot, to: "/ai" },
  ];

  const revenue = charts?.revenueSeries ?? [];
  const channels = charts?.pieChannels ?? [];
  const messages = charts?.messagesSeries ?? [];
  const tasks = lists?.tasks ?? [];
  const recent = lists?.recentContacts ?? [];

  return (
    <PageShell
      title={`Welcome back${profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}`}
      description="Here's what's happening across your workspace today."
      actions={<Button size="sm" className="gap-1.5"><Plus className="h-4 w-4" /> New</Button>}
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <div className="flex items-center justify-between">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary"><s.icon className="h-4 w-4" /></div>
              <Badge variant="secondary" className="text-[10px] font-medium text-emerald-600">{oLoading ? "…" : s.delta}</Badge>
            </div>
            <div className="mt-4 text-2xl font-semibold tracking-tight">{oLoading ? "…" : s.value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{s.label} · {s.hint}</div>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Revenue</div>
              <div className="text-xs text-muted-foreground">Monthly recurring vs target</div>
            </div>
            <Badge variant="outline">Last 12 months</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={revenue}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="revenue" stroke="#4F46E5" fill="url(#rev)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Channels</div>
          <div className="h-48">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={channels} dataKey="value" innerRadius={40} outerRadius={70} paddingAngle={3}>
                  {channels.map((_, i) => <Cell key={i} fill={CHANNEL_COLORS[i % CHANNEL_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            {channels.map((c, i) => (
              <div key={c.name} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: CHANNEL_COLORS[i % CHANNEL_COLORS.length] }} />
                <span className="text-muted-foreground">{c.name}</span>
                <span className="ml-auto font-medium">{c.value}%</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Messages volume</div>
              <div className="text-xs text-muted-foreground">Human vs AI over last 14 days</div>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={messages}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="human" fill="#94A3B8" radius={[4,4,0,0]} />
                <Bar dataKey="ai" fill="#4F46E5" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Quick actions</div>
          <div className="grid grid-cols-2 gap-2">
            {quick.map((q) => (
              <a key={q.title} href={q.to} className="group flex flex-col gap-2 rounded-lg border border-border p-3 transition hover:border-primary/40 hover:bg-primary/5">
                <q.icon className="h-4 w-4 text-primary" />
                <div className="text-xs font-medium">{q.title}</div>
                <ArrowUpRight className="h-3 w-3 text-muted-foreground transition group-hover:text-primary" />
              </a>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold">Upcoming tasks</div>
            <a href="/contacts" className="text-xs text-primary hover:underline">View all</a>
          </div>
          <div className="divide-y">
            {lLoading && <div className="py-4 text-center text-xs text-muted-foreground">Loading tasks…</div>}
            {!lLoading && tasks.length === 0 && (
              <div className="py-6 text-center text-xs text-muted-foreground">No upcoming tasks found.</div>
            )}
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-3">
                <input type="checkbox" className="h-4 w-4 rounded border-muted-foreground/40" />
                <div className="flex-1 min-w-0">
                  <div className="truncate text-sm font-medium">{t.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{t.related}</div>
                </div>
                <Badge variant={t.priority === "urgent" ? "destructive" : "outline"} className="text-[10px]">{t.priority}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold">Recent activity</div>
            <a href="/contacts" className="text-xs text-primary hover:underline">View all</a>
          </div>
          <div className="divide-y">
            {lLoading && <div className="py-4 text-center text-xs text-muted-foreground">Loading recent contacts…</div>}
            {!lLoading && recent.length === 0 && (
              <div className="py-6 text-center text-xs text-muted-foreground">No recent contacts found.</div>
            )}
            {recent.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-3">
                <Avatar className="h-8 w-8"><AvatarFallback className="text-[11px]">{c.initials}</AvatarFallback></Avatar>
                <div className="flex-1 min-w-0">
                  <div className="truncate text-sm font-medium">{c.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{c.email || "No email"}</div>
                </div>
                <span className="text-[10px] text-muted-foreground">{timeAgo(c.lastActivity)}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}

