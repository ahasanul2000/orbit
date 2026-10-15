import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getPlanSnapshot, getUsage, listPlans } from "@/lib/billing.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export const USAGE_METRICS = [
  "monthly_messages",
  "ai_tokens",
  "automations",
  "campaigns",
  "inventory_items",
] as const;
export type UsageMetric =
  | (typeof USAGE_METRICS)[number]
  | "team_members"
  | "contacts"
  | "storage_mb"
  | "kb_mb"
  | "channels";

export const METRIC_LABELS: Record<UsageMetric, string> = {
  monthly_messages: "Monthly Messages",
  ai_tokens: "AI Tokens",
  automations: "Automations",
  campaigns: "Campaigns",
  inventory_items: "Inventory Items",
  team_members: "Team Seats",
  contacts: "Contacts",
  storage_mb: "File Storage",
  kb_mb: "Knowledge Base",
  channels: "Connected Channels",
};

export function usePlans() {
  const fn = useServerFn(listPlans);
  return useQuery({ queryKey: ["billing", "plans"], queryFn: () => fn(), staleTime: 60_000 });
}

export function usePlanSnapshot() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getPlanSnapshot);
  return useQuery({
    queryKey: ["billing", "snapshot", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
    staleTime: 30_000,
  });
}

export function useUsage() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getUsage);
  return useQuery({
    queryKey: ["billing", "usage", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
    staleTime: 15_000,
  });
}

export type LimitState = {
  metric: UsageMetric;
  label: string;
  used: number;
  limit: number; // -1 = unlimited
  isUnlimited: boolean;
  percent: number; // 0-100
  isWarning: boolean; // >=80%
  isBlocked: boolean; // >=100%
};

export function useLimits(): { data: LimitState[]; isLoading: boolean } {
  const snap = usePlanSnapshot();
  const usage = useUsage();

  const data = useMemo<LimitState[]>(() => {
    const limits = (snap.data?.limits ?? {}) as Record<string, number>;
    const counts = usage.data ?? {};
    return USAGE_METRICS.map((metric) => {
      const limit = Number(limits[metric] ?? 0);
      const used = Number(counts[metric] ?? 0);
      const isUnlimited = limit === -1;
      const percent = isUnlimited ? 0 : limit === 0 ? 100 : Math.min(100, (used / limit) * 100);
      return {
        metric,
        label: METRIC_LABELS[metric],
        used,
        limit,
        isUnlimited,
        percent,
        isWarning: !isUnlimited && percent >= 80 && percent < 100,
        isBlocked: !isUnlimited && percent >= 100,
      };
    });
  }, [snap.data, usage.data]);

  return { data, isLoading: snap.isLoading || usage.isLoading };
}

export function useLimit(metric: UsageMetric): LimitState | undefined {
  const { data } = useLimits();
  return data.find((l) => l.metric === metric);
}
