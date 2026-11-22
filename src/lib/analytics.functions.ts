import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { format, subDays } from "date-fns";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { sql } from "@/lib/db.server";

const wsInput = z.object({ workspaceId: z.string().uuid() });

export const getAnalyticsOverview = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data }) => {
    const { workspaceId } = data;

    // 1. Overview counts: Revenue, Orders, Convs, Messages
    // [SALES · Ahasanul] Revenue leaves out Pending (not confirmed) and Returned orders too.
    const res = await sql(
      `
      SELECT
        (SELECT COALESCE(SUM(total), 0) FROM public.orders WHERE workspace_id = $1 AND status NOT IN ('cancelled', 'pending', 'returned')) as total_revenue,
        (SELECT count(*) FROM public.orders WHERE workspace_id = $1) as order_count,
        (SELECT count(*) FROM public.conversations WHERE workspace_id = $1) as total_convs,
        (SELECT count(*) FROM public.conversations WHERE workspace_id = $1 AND status = 'resolved') as resolved_convs,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1) as total_messages,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1 AND m.is_ai = true) as ai_messages,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1 AND m.is_ai = false AND m.direction = 'outbound') as human_messages,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1 AND m.direction = 'inbound') as customer_messages
    `,
      [workspaceId]
    );

    const row = res.rows[0] || {};
    const totalRev = Number(row.total_revenue || 0);
    const orderCount = Number(row.order_count || 0);
    const totalConvs = Number(row.total_convs || 0);
    const resolvedConvs = Number(row.resolved_convs || 0);
    const totalMsgs = Number(row.total_messages || 0);
    const aiMsgs = Number(row.ai_messages || 0);
    const humanMsgs = Number(row.human_messages || 0);

    // 2. Convs delta (last 30 days vs previous 30 days)
    const convDeltaRes = await sql(
      `
      SELECT
        count(*) FILTER (WHERE created_at >= now() - interval '30 days') as current_30d,
        count(*) FILTER (WHERE created_at >= now() - interval '60 days' AND created_at < now() - interval '30 days') as prev_30d
      FROM public.conversations
      WHERE workspace_id = $1
    `,
      [workspaceId]
    );
    const c30 = Number(convDeltaRes.rows[0]?.current_30d || 0);
    const p30 = Number(convDeltaRes.rows[0]?.prev_30d || 0);
    let convDelta = "+0%";
    if (p30 > 0) {
      const pct = (((c30 - p30) / p30) * 100).toFixed(1);
      convDelta = pct.startsWith("-") ? `${pct}%` : `+${pct}%`;
    } else if (c30 > 0) {
      convDelta = `+${c30 * 100}%`;
    }

    // 3. AI Resolution rate
    const aiResolutionRate = totalConvs > 0 ? Math.round((resolvedConvs / totalConvs) * 100) : 0;
    const aiMessagePct = totalMsgs > 0 ? Math.round((aiMsgs / totalMsgs) * 100) : 0;

    // 4. Avg response time (seconds) between inbound customer message and first subsequent outbound
    const respTimeRes = await sql(
      `
      WITH paired AS (
        SELECT 
          m1.conversation_id,
          m1.created_at as in_time,
          (
            SELECT MIN(m2.created_at)
            FROM public.messages m2
            WHERE m2.conversation_id = m1.conversation_id
              AND m2.direction = 'outbound'
              AND m2.created_at > m1.created_at
          ) as out_time
        FROM public.messages m1
        JOIN public.conversations c ON c.id = m1.conversation_id
        WHERE c.workspace_id = $1
          AND m1.direction = 'inbound'
          AND m1.created_at >= now() - interval '30 days'
      )
      SELECT 
        ROUND(AVG(EXTRACT(EPOCH FROM (out_time - in_time)))) as avg_seconds,
        COUNT(out_time) as replied_count
      FROM paired
      WHERE out_time IS NOT NULL AND (out_time - in_time) < interval '24 hours'
    `,
      [workspaceId]
    );

    const avgSec = Number(respTimeRes.rows[0]?.avg_seconds || 0);

    return {
      revenue: {
        value: `৳${totalRev.toLocaleString()}`,
        delta: orderCount > 0 ? `${orderCount} order${orderCount === 1 ? "" : "s"}` : "0 orders",
        hint: orderCount > 0 ? "From customer orders" : "No orders closed yet",
      },
      conversations: {
        value: totalConvs.toLocaleString(),
        delta: convDelta,
        hint: `${c30} in last 30 days`,
      },
      aiResolutionRate: {
        value: `${aiResolutionRate}%`,
        delta: `${resolvedConvs}/${totalConvs} resolved`,
        hint: totalMsgs > 0 ? `${aiMessagePct}% msgs by AI` : "No messages yet",
      },
      avgResponseTime: {
        value: avgSec > 0 ? (avgSec < 60 ? `${avgSec}s` : `${Math.round(avgSec / 60)}m`) : "—",
        delta: avgSec > 0 ? "Under 24h avg" : "No replies yet",
        hint: `${Number(respTimeRes.rows[0]?.replied_count || 0)} customer messages replied`,
      },
      totalMessages: totalMsgs,
      aiMessages: aiMsgs,
      humanMessages: humanMsgs,
    };
  });

export const getAnalyticsCharts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data }) => {
    const { workspaceId } = data;

    // 1. Channel Mix
    const chRes = await sql(
      `
      SELECT channel, count(*) as count
      FROM public.conversations
      WHERE workspace_id = $1
      GROUP BY channel
      ORDER BY count DESC
    `,
      [workspaceId]
    );

    const channelNameMap: Record<string, string> = {
      messenger: "Messenger",
      whatsapp: "WhatsApp",
      webchat: "Web chat",
      instagram: "Instagram",
      email: "Email",
      tiktok: "TikTok",
    };

    const totalChannelConvs = chRes.rows.reduce((acc, r) => acc + Number(r.count), 0);
    const channels = chRes.rows.map((r) => {
      const raw = String(r.channel || "").toLowerCase();
      const count = Number(r.count);
      return {
        name: channelNameMap[raw] || r.channel || "Other",
        count,
        value: totalChannelConvs > 0 ? Math.round((count / totalChannelConvs) * 100) : 0,
      };
    });

    // 2. Messages over the last 14 days (Human vs AI vs Customer)
    const days14 = Array.from({ length: 14 }, (_, i) => {
      const d = subDays(new Date(), 13 - i);
      return {
        dateStr: format(d, "yyyy-MM-dd"),
        day: format(d, "MMM dd"),
        human: 0,
        ai: 0,
        customer: 0,
      };
    });

    const msgs14Res = await sql(
      `
      SELECT 
        to_char(m.created_at, 'YYYY-MM-DD') as day,
        count(*) FILTER (WHERE m.is_ai = true) as ai_count,
        count(*) FILTER (WHERE m.is_ai = false AND m.direction = 'outbound') as human_count,
        count(*) FILTER (WHERE m.direction = 'inbound') as customer_count
      FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE c.workspace_id = $1 
        AND m.created_at >= now() - interval '14 days'
      GROUP BY 1
      ORDER BY 1
    `,
      [workspaceId]
    );

    for (const r of msgs14Res.rows) {
      const item = days14.find((d) => d.dateStr === r.day);
      if (item) {
        item.human = Number(r.human_count || 0);
        item.ai = Number(r.ai_count || 0);
        item.customer = Number(r.customer_count || 0);
      }
    }

    // 3. Response time trend over last 14 days
    const respTrendRes = await sql(
      `
      WITH paired AS (
        SELECT 
          to_char(m1.created_at, 'YYYY-MM-DD') as day,
          EXTRACT(EPOCH FROM (
            (
              SELECT MIN(m2.created_at)
              FROM public.messages m2
              WHERE m2.conversation_id = m1.conversation_id
                AND m2.direction = 'outbound'
                AND m2.created_at > m1.created_at
            ) - m1.created_at
          )) as diff_sec
        FROM public.messages m1
        JOIN public.conversations c ON c.id = m1.conversation_id
        WHERE c.workspace_id = $1
          AND m1.direction = 'inbound'
          AND m1.created_at >= now() - interval '14 days'
      )
      SELECT 
        day,
        ROUND(AVG(diff_sec)) as avg_seconds
      FROM paired
      WHERE diff_sec IS NOT NULL AND diff_sec < 86400
      GROUP BY 1
      ORDER BY 1
    `,
      [workspaceId]
    );

    const responseSeries = days14.map((d) => {
      const found = respTrendRes.rows.find((r) => r.day === d.dateStr);
      const sec = Number(found?.avg_seconds || 0);
      return {
        day: d.day,
        seconds: sec,
      };
    });

    // 4. Monthly revenue trend for last 12 months (Real orders)
    const rev12 = Array.from({ length: 12 }, (_, i) => {
      const d = subDays(new Date(), (11 - i) * 30);
      return {
        monthKey: format(d, "yyyy-MM"),
        month: format(d, "MMM"),
        revenue: 0,
        orders: 0,
      };
    });

    // [SALES · Ahasanul] Leaves out Pending and Returned orders too.
    const revRes = await sql(
      `
      SELECT 
        to_char(created_at, 'YYYY-MM') as month_key,
        COALESCE(SUM(total), 0) as total_rev,
        COUNT(*) as order_count
      FROM public.orders
      WHERE workspace_id = $1 
        AND status NOT IN ('cancelled', 'pending', 'returned')
        AND created_at >= now() - interval '12 months'
      GROUP BY 1
      ORDER BY 1
    `,
      [workspaceId]
    );

    for (const r of revRes.rows) {
      const item = rev12.find((m) => m.monthKey === r.month_key);
      if (item) {
        item.revenue = Number(r.total_rev || 0);
        item.orders = Number(r.order_count || 0);
      }
    }

    // 5. Daily conversation activity trend (last 14 days)
    const convTrendRes = await sql(
      `
      SELECT 
        to_char(created_at, 'YYYY-MM-DD') as day,
        count(*) as total,
        count(*) FILTER (WHERE status = 'resolved') as resolved
      FROM public.conversations
      WHERE workspace_id = $1 
        AND created_at >= now() - interval '14 days'
      GROUP BY 1
      ORDER BY 1
    `,
      [workspaceId]
    );

    const convSeries = days14.map((d) => {
      const found = convTrendRes.rows.find((r) => r.day === d.dateStr);
      return {
        day: d.day,
        total: Number(found?.total || 0),
        resolved: Number(found?.resolved || 0),
      };
    });

    // 6. Top agents (AI + Human Team Members)
    const agentsRes = await sql(
      `
      SELECT 
        a.id::text, 
        a.name, 
        a.role, 
        'ai' as type,
        (SELECT count(*) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1 AND m.is_ai = true) as msg_count
      FROM public.ai_agents a
      WHERE a.workspace_id = $1
      UNION ALL
      SELECT 
        m.user_id::text as id, 
        COALESCE(p.full_name, p.email, 'Team Member') as name, 
        m.role::text as role, 
        'human' as type,
        (SELECT count(*) FROM public.messages msg JOIN public.conversations c ON c.id = msg.conversation_id WHERE c.workspace_id = $1 AND msg.sender_id = m.user_id AND msg.is_ai = false) as msg_count
      FROM public.workspace_members m
      LEFT JOIN public.profiles p ON p.id = m.user_id
      WHERE m.workspace_id = $1
      ORDER BY msg_count DESC
      LIMIT 5
    `,
      [workspaceId]
    );

    const topAgents = agentsRes.rows.map((a) => {
      const count = Number(a.msg_count || 0);
      return {
        id: String(a.id),
        name: String(a.name),
        role: String(a.role || (a.type === "ai" ? "AI Agent" : "Member")),
        type: a.type as "ai" | "human",
        count,
        metric: `${count.toLocaleString()} msg${count === 1 ? "" : "s"}${a.type === "ai" ? " · AI Agent" : " · Agent"}`,
      };
    });

    return {
      revenueSeries: rev12.map(({ month, revenue, orders }) => ({ month, revenue, orders })),
      channelMix: channels,
      messagesSeries: days14.map(({ day, human, ai }) => ({ day, human, ai })),
      responseSeries,
      convSeries,
      topAgents,
    };
  });
