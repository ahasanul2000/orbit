import { createFileRoute } from "@tanstack/react-router";
import { Activity, Bot, MessageSquare, TrendingUp, User, Users, Loader2 } from "lucide-react";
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

import { PageShell } from "@/components/orbit/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAnalyticsOverview, useAnalyticsCharts } from "@/hooks/use-analytics";

export const Route = createFileRoute("/_app/analytics")({
  head: () => ({ meta: [{ title: "Analytics — Orbit Chatbot" }] }),
  component: AnalyticsPage,
});

const CHANNEL_COLORS = ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6"];

function AnalyticsPage() {
  const { data: overview, isLoading: oLoading } = useAnalyticsOverview();
  const { data: charts, isLoading: cLoading } = useAnalyticsCharts();

  const loading = oLoading || cLoading;

  const revenue = charts?.revenueSeries ?? [];
  const channels = charts?.channelMix ?? [];
  const messages = charts?.messagesSeries ?? [];
  const response = charts?.responseSeries ?? [];
  const convActivity = charts?.convSeries ?? [];
  const topAgents = charts?.topAgents ?? [];

  return (
    <PageShell
      title="Analytics"
      description="Track live customer conversations, AI resolution, response time and channel performance."
    >
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Stat
              icon={TrendingUp}
              label="Revenue (Orders)"
              value={overview?.revenue.value ?? "৳0"}
              delta={overview?.revenue.delta ?? "0 orders"}
              hint={overview?.revenue.hint ?? "From closed orders"}
            />
            <Stat
              icon={MessageSquare}
              label="Conversations"
              value={overview?.conversations.value ?? "0"}
              delta={overview?.conversations.delta ?? "+0%"}
              hint={overview?.conversations.hint ?? "All channels"}
            />
            <Stat
              icon={Bot}
              label="AI Resolution Rate"
              value={overview?.aiResolutionRate.value ?? "0%"}
              delta={overview?.aiResolutionRate.delta ?? "0 resolved"}
              hint={overview?.aiResolutionRate.hint ?? "Handled by AI"}
            />
            <Stat
              icon={Activity}
              label="Avg Response Time"
              value={overview?.avgResponseTime.value ?? "—"}
              delta={overview?.avgResponseTime.delta ?? "Recent"}
              hint={overview?.avgResponseTime.hint ?? "Inbound to reply"}
            />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div className="text-sm font-semibold">Revenue trend (Last 12 Months)</div>
                <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
                  From Orders Table
                </Badge>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenue}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4F46E5" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#4F46E5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `৳${v}`}
                    />
                    <Tooltip
                      formatter={(v: any) => [`৳${Number(v).toLocaleString()}`, "Revenue"]}
                      contentStyle={{ borderRadius: 8, fontSize: 12 }}
                    />
                    <Area dataKey="revenue" stroke="#4F46E5" fill="url(#revGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <div className="mb-4 text-sm font-semibold">Channel mix</div>
              <div className="h-56">
                {channels.length === 0 ? (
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
                        innerRadius={40}
                        outerRadius={70}
                        paddingAngle={3}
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
                        contentStyle={{ borderRadius: 8, fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              {channels.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 justify-center">
                  {channels.map((c, i) => (
                    <div key={c.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: CHANNEL_COLORS[i % CHANNEL_COLORS.length] }}
                      />
                      <span>
                        {c.name}: {c.count} ({c.value}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-4 text-sm font-semibold">Messages: Human vs AI (Last 14 days)</div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={messages}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Bar name="Human Agent" dataKey="human" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                    <Bar name="AI Agent" dataKey="ai" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <div className="mb-4 text-sm font-semibold">Avg response time in seconds (Last 14 days)</div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={response}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      formatter={(v: any) => [`${v}s`, "Avg Response Time"]}
                      contentStyle={{ borderRadius: 8, fontSize: 12 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="seconds"
                      stroke="#4F46E5"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 text-sm font-semibold">
                Daily Conversation Activity (Last 14 days)
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={convActivity}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Line
                      name="Total Conversations"
                      type="monotone"
                      dataKey="total"
                      stroke="#4F46E5"
                      strokeWidth={2}
                    />
                    <Line
                      name="Resolved Conversations"
                      type="monotone"
                      dataKey="resolved"
                      stroke="#10B981"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <div className="mb-4 text-sm font-semibold">Active Agents &amp; Team</div>
              <div className="space-y-3 text-sm">
                {topAgents.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    No active agents or team members found
                  </div>
                ) : (
                  topAgents.map((a, i) => (
                    <div key={a.id} className="flex items-center gap-3">
                      <span className="grid h-6 w-6 place-items-center rounded-md bg-secondary text-[11px] font-semibold">
                        #{i + 1}
                      </span>
                      <div className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-primary">
                        {a.type === "ai" ? (
                          <Bot className="h-3.5 w-3.5" />
                        ) : (
                          <User className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-medium">{a.name}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {a.role} · {a.metric}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </PageShell>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  delta,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  delta: string;
  hint?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <Badge variant="secondary" className="text-[10px] text-emerald-600">
          {delta}
        </Badge>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground/75 truncate">{hint}</div>}
    </Card>
  );
}
