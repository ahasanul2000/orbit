import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  getAnalyticsOverview,
  getAnalyticsCharts,
} from "@/lib/analytics.functions";

export function useAnalyticsOverview() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getAnalyticsOverview);
  return useQuery({
    queryKey: ["analytics", "overview", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useAnalyticsCharts() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getAnalyticsCharts);
  return useQuery({
    queryKey: ["analytics", "charts", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}
