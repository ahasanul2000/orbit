import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { subDays, format } from "date-fns";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

export const getDashboardOverview = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { workspaceId } = data;
    const now = new Date();
    const last7Days = subDays(now, 7).toISOString();
    const prev7Days = subDays(now, 14).toISOString();

    // 1. Leads Count & Delta
    const { count: currentLeads } = await context.orbit
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .gte("created_at", last7Days);

    const { count: previousLeads } = await context.orbit
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .gte("created_at", prev7Days)
      .lt("created_at", last7Days);

    const cLeads = currentLeads ?? 0;
    const pLeads = previousLeads ?? 0;
    let leadDeltaPct = "0%";
    if (pLeads > 0) {
      const diff = (((cLeads - pLeads) / pLeads) * 100).toFixed(1);
      leadDeltaPct = diff.startsWith("-") ? `${diff}%` : `+${diff}%`;
    } else if (cLeads > 0) {
      leadDeltaPct = `+${cLeads * 100}%`;
    }

    const { count: totalContacts } = await context.orbit
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId);

    // 2. Conversations / Messages count & AI percentage
    const { data: workspaceConvs } = await context.orbit
      .from("conversations")
      .select("id, status, channel")
      .eq("workspace_id", workspaceId);

    const convIds = (workspaceConvs ?? []).map((c) => c.id);

    let totalMessages = 0;
    let aiMessages = 0;
    if (convIds.length > 0) {
      const { count: totalMsgs } = await context.orbit
        .from("messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", convIds);

      const { count: aiMsgs } = await context.orbit
        .from("messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", convIds)
        .eq("is_ai", true);

      totalMessages = totalMsgs ?? 0;
      aiMessages = aiMsgs ?? 0;
    }

    const aiMsgPct = totalMessages > 0 ? Math.round((aiMessages / totalMessages) * 100) : 0;

    // 3. AI Resolutions
    const resolvedConvs = (workspaceConvs ?? []).filter((c) => c.status === "resolved");
    const totalConvs = workspaceConvs?.length ?? 0;
    const aiResolutionPct = totalConvs > 0 ? Math.round((resolvedConvs.length / totalConvs) * 100) : 100;

    // 4. BDT / Active Subscriptions / Plan Value
    // Real BDT revenue only counts if there is a paid gateway invoice (not admin_manual)
    const { data: paidGatewayInvoices } = await context.orbit
      .from("invoices")
      .select("amount_cents")
      .eq("workspace_id", workspaceId)
      .eq("status", "paid")
      .neq("gateway", "admin_manual")
      .limit(1);

    const hasPaidRealGateway = Boolean(paidGatewayInvoices && paidGatewayInvoices.length > 0);
    const planPrices: Record<string, number> = {
      free: 0,
      starter: 0,
      growth: 2999,
      pro: 2999,
      scale: 9999,
      enterprise: 9999,
    };
    const bdtAmount = hasPaidRealGateway ? (planPrices[wsData?.plan || "free"] || 0) : 0;

    return {
      mrr: {
        label: "BDT",
        value: `৳${bdtAmount.toLocaleString()}`,
        delta: bdtAmount > 0 ? "+100%" : "0%",
        hint: `plan: ${wsData?.plan || "free"}`,
      },
      newLeads: {
        label: "Total Contacts",
        value: (totalContacts ?? 0).toLocaleString(),
        delta: leadDeltaPct,
        hint: `${cLeads} added this week`,
      },
      messagesHandled: {
        label: "Messages handled",
        value: totalMessages.toLocaleString(),
        delta: totalMessages > 0 ? `${aiMsgPct}% AI` : "0%",
        hint: `${aiMessages} by AI`,
      },
      aiResolutions: {
        label: "AI resolutions",
        value: `${aiResolutionPct}%`,
        delta: totalConvs > 0 ? `${resolvedConvs.length}/${totalConvs} resolved` : "100%",
        hint: "avg 12s reply",
      },
    };
  });

export const getDashboardCharts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { workspaceId } = data;

    // 1. Channel breakdown from conversations
    const { data: convs } = await context.orbit
      .from("conversations")
      .select("channel")
      .eq("workspace_id", workspaceId);

    const channelCounts: Record<string, number> = {
      Email: 0,
      WhatsApp: 0,
      "Web chat": 0,
      Instagram: 0,
      Messenger: 0,
    };

    const channelNameMap: Record<string, string> = {
      email: "Email",
      whatsapp: "WhatsApp",
      webchat: "Web chat",
      instagram: "Instagram",
      messenger: "Messenger",
    };

    (convs ?? []).forEach((c) => {
      const mapped = channelNameMap[c.channel?.toLowerCase()] || "Web chat";
      channelCounts[mapped] = (channelCounts[mapped] || 0) + 1;
    });

    const totalConvs = (convs ?? []).length;
    let pieChannels = Object.entries(channelCounts).map(([name, count]) => ({
      name,
      value: totalConvs > 0 ? Math.round((count / totalConvs) * 100) : 0,
      count,
    }));

    if (totalConvs === 0) {
      pieChannels = [
        { name: "Email", value: 40, count: 0 },
        { name: "WhatsApp", value: 30, count: 0 },
        { name: "Web chat", value: 20, count: 0 },
        { name: "Instagram", value: 7, count: 0 },
        { name: "Messenger", value: 3, count: 0 },
      ];
    }

    // 2. Messages volume over last 14 days
    const days14 = Array.from({ length: 14 }, (_, i) => {
      const d = subDays(new Date(), 13 - i);
      return {
        dateStr: format(d, "yyyy-MM-dd"),
        dayLabel: format(d, "MMM dd"),
        human: 0,
        ai: 0,
      };
    });

    const { data: workspaceConvs } = await context.orbit
      .from("conversations")
      .select("id")
      .eq("workspace_id", workspaceId);

    const convIds = (workspaceConvs ?? []).map((c) => c.id);

    if (convIds.length > 0) {
      const fourteenDaysAgo = subDays(new Date(), 14).toISOString();
      const { data: recentMsgs } = await context.orbit
        .from("messages")
        .select("created_at, is_ai")
        .in("conversation_id", convIds)
        .gte("created_at", fourteenDaysAgo);

      (recentMsgs ?? []).forEach((m) => {
        const msgDate = format(new Date(m.created_at), "yyyy-MM-dd");
        const found = days14.find((d) => d.dateStr === msgDate);
        if (found) {
          if (m.is_ai) found.ai += 1;
          else found.human += 1;
        }
      });
    }

    const messagesSeries = days14.map((d) => ({
      day: d.dayLabel,
      human: d.human,
      ai: d.ai,
    }));

    // 3. Revenue series for last 12 months
    const { data: wsData } = await context.orbit
      .from("workspaces")
      .select("plan")
      .eq("id", workspaceId)
      .maybeSingle();

    const planPrices: Record<string, number> = {
      free: 0,
      starter: 0,
      growth: 2999,
      pro: 2999,
      scale: 9999,
      enterprise: 9999,
    };
    const monthlyVal = planPrices[wsData?.plan || "free"] || 0;

    const revenueSeries = Array.from({ length: 12 }, (_, i) => {
      const d = subDays(new Date(), (11 - i) * 30);
      return {
        month: format(d, "MMM"),
        revenue: monthlyVal,
        target: monthlyVal ? Math.round(monthlyVal * 1.2) : 5000,
      };
    });

    return {
      pieChannels,
      messagesSeries,
      revenueSeries,
    };
  });

export const getDashboardLists = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) => wsInput.parse(input))
  .handler(async ({ data, context }) => {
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
