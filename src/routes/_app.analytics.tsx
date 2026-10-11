import { createFileRoute } from "@tanstack/react-router";
import { Bot, MessageSquare, Star, TrendingUp } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PageShell } from "@/components/orbit/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { messagesSeries, pieChannels, revenueSeries } from "@/lib/demo";

export const Route = createFileRoute("/_app/analytics")({
  head: () => ({ meta: [{ title: "Analytics — Orbit Chatbot" }] }),
  component: AnalyticsPage,
});

const COLORS = ["#4F46E5", "#7C3AED", "#0EA5E9", "#F59E0B", "#EF4444"];

function AnalyticsPage() {
  const revenue = revenueSeries();
  const messages = messagesSeries();
  const channels = pieChannels();
  const response = Array.from({ length: 14 }, (_, i) => ({ day: `D${i+1}`, seconds: 15 + Math.round(Math.sin(i)*10 + Math.random()*8) }));
  const csat = Array.from({ length: 12 }, (_, i) => ({ month: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i], score: 4.2 + Math.sin(i/2)*0.4 }));

  return (
    <PageShell title="Analytics" description="Track revenue, conversations, AI performance and satisfaction.">
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat icon={TrendingUp} label="Revenue" value="৳742k" delta="+18.2%" />
        <Stat icon={MessageSquare} label="Conversations" value="24,918" delta="+12.4%" />
        <Stat icon={Bot} label="AI resolution rate" value="92%" delta="+3.2 pts" />
        <Stat icon={Star} label="CSAT" value="4.6 / 5" delta="+0.2" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 text-sm font-semibold">Revenue trend</div>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={revenue}>
                <defs>
                  <linearGradient id="rev2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4F46E5" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#4F46E5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v)=>`৳${v/1000}k`} />
                <Tooltip formatter={(v: any) => [`৳${Number(v).toLocaleString()}`, "Revenue"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Area dataKey="revenue" stroke="#4F46E5" fill="url(#rev2)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Channel mix</div>
          <div className="h-56">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={channels} dataKey="value" innerRadius={40} outerRadius={70} paddingAngle={3}>
                  {channels.map((_, i) => <Cell key={i} fill={COLORS[i%COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Messages: human vs AI</div>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={messages}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                <Bar dataKey="human" fill="#94A3B8" radius={[4,4,0,0]} />
                <Bar dataKey="ai" fill="#4F46E5" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Avg response time (sec)</div>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={response}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="seconds" stroke="#4F46E5" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 text-sm font-semibold">CSAT — customer satisfaction</div>
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={csat}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis domain={[3.5, 5]} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="score" stroke="#059669" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Top agents</div>
          <div className="space-y-3 text-sm">
            {[
              { name: "Amelia Chen", metric: "142 msgs · 4.8★" },
              { name: "Jordan Patel", metric: "128 msgs · 4.7★" },
              { name: "AI Support Agent", metric: "1,204 msgs · 4.6★" },
              { name: "Miguel Silva", metric: "98 msgs · 4.5★" },
            ].map((a, i) => (
              <div key={a.name} className="flex items-center gap-3">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-secondary text-[11px] font-semibold">#{i+1}</span>
                <div className="flex-1"><div className="font-medium">{a.name}</div><div className="text-[11px] text-muted-foreground">{a.metric}</div></div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}

function Stat({ icon: Icon, label, value, delta }: { icon: React.ComponentType<{className?: string}>; label: string; value: string; delta: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" /></div>
        <Badge variant="secondary" className="text-[10px] text-emerald-600">{delta}</Badge>
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </Card>
  );
}
