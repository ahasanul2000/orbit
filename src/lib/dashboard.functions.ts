import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { format, subDays } from "date-fns";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { sql } from "@/lib/db.server";

const wsInput = z.object({ workspaceId: z.string().uuid() });

export const getDashboardOverview = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { workspaceId } = data;

    // 1. Overview counts: Convs, Resolved, Messages, Contacts
    const res = await sql(
      `
      SELECT
        (SELECT count(*) FROM public.conversations WHERE workspace_id = $1) as total_convs,
        (SELECT count(*) FROM public.conversations WHERE workspace_id = $1 AND status = 'resolved') as resolved_convs,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1) as total_messages,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1 AND m.is_ai = true) as ai_messages,
        (SELECT count(m.id) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = $1 AND m.is_ai = false AND m.direction = 'outbound') as human_messages,
        (SELECT count(*) FROM public.contacts WHERE workspace_id = $1) as total_contacts,
        (SELECT count(*) FROM public.contacts WHERE workspace_id = $1 AND created_at >= now() - interval '7 days') as leads_7d
    `,
      [workspaceId]
    );

    const row = res.rows[0] || {};
    const totalConvs = Number(row.total_convs || 0);
    const resolvedConvs = Number(row.resolved_convs || 0);
    const totalMsgs = Number(row.total_messages || 0);
    const aiMsgs = Number(row.ai_messages || 0);
    const humanMsgs = Number(row.human_messages || 0);
    const totalContacts = Number(row.total_contacts || 0);
    const leads7d = Number(row.leads_7d || 0);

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
    const repliedCount = Number(respTimeRes.rows[0]?.replied_count || 0);

    return {
      conversations: {
        label: "Total Conversations",
        value: totalConvs.toLocaleString(),
        delta: convDelta,
        hint: `${c30} in last 30 days`,
      },
      messagesHandled: {
        label: "Messages Handled",
        value: totalMsgs.toLocaleString(),
        delta: totalMsgs > 0 ? `${aiMessagePct}% AI` : "0%",
        hint: `${aiMsgs} by AI · ${humanMsgs} human`,
      },
      aiResolutions: {
        label: "AI Resolution Rate",
        value: `${aiResolutionRate}%`,
        delta: `${resolvedConvs}/${totalConvs} resolved`,
        hint: `${resolvedConvs} closed conversations`,
      },
      avgResponseTime: {
        label: "Avg Response Time",
        value: avgSec > 0 ? (avgSec < 60 ? `${avgSec}s` : `${Math.round(avgSec / 60)}m`) : "—",
        delta: avgSec > 0 ? "Under 24h avg" : "No replies",
        hint: `${repliedCount} customer replies`,
      },
      totalContacts: {
        label: "Total Contacts",
        value: totalContacts.toLocaleString(),
        delta: `+${leads7d} this week`,
        hint: `${leads7d} leads captured`,
      },
    };
  });

export const getDashboardCharts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { workspaceId } = data;

    // 1. Channel breakdown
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
    const pieChannels = chRes.rows.map((r) => {
      const raw = String(r.channel || "").toLowerCase();
      const count = Number(r.count);
      return {
        name: channelNameMap[raw] || r.channel || "Other",
        count,
        value: totalChannelConvs > 0 ? Math.round((count / totalChannelConvs) * 100) : 0,
      };
    });

    // 2. Messages volume over last 14 days (Human vs AI vs Customer)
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
      return {
        day: d.day,
        seconds: Number(found?.avg_seconds || 0),
      };
    });

    // 4. Daily conversation activity trend (Last 14 days)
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

    // 5. Top agents (AI + Human Team Members)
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
      pieChannels,
      messagesSeries: days14.map(({ day, human, ai }) => ({ day, human, ai })),
      responseSeries,
      convSeries,
      topAgents,
    };
  });

export const getDashboardLists = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireOwner(context.userId, data.workspaceId);
    const { workspaceId } = data;

    // 1. Upcoming tasks
    const { data: rawTasks } = await context.orbit
      .from("tasks")
      .select("id, title, priority, status, due_date, contact:contacts(full_name)")
      .eq("workspace_id", workspaceId)
      .neq("status", "done")
      .order("due_date", { ascending: true })
      .limit(6);

    const tasks = (rawTasks ?? []).map((t: any) => ({
      id: t.id,
      title: t.title,
      priority: t.priority || "medium",
      status: t.status || "todo",
      related: t.contact?.full_name || "General task",
      due: t.due_date,
    }));

    // 2. Recent Contacts Activity
    const { data: rawContacts } = await context.orbit
      .from("contacts")
      .select("id, full_name, email, updated_at, created_at")
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false })
      .limit(6);

    const recentContacts = (rawContacts ?? []).map((c) => {
      const name = c.full_name || c.email || "Contact";
      const parts = name.split(" ");
      const initials = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase();
      return {
        id: c.id,
        name,
        email: c.email || "",
        initials,
        lastActivity: new Date(c.updated_at || c.created_at),
      };
    });

    return {
      tasks,
      recentContacts,
    };
  });
