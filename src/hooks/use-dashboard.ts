import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  getDashboardOverview,
  getDashboardCharts,
  getDashboardLists,
} from "@/lib/dashboard.functions";

export function useDashboardOverview() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getDashboardOverview);
  return useQuery({
    queryKey: ["dashboard", "overview", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useDashboardCharts() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getDashboardCharts);
  return useQuery({
    queryKey: ["dashboard", "charts", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useDashboardLists() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getDashboardLists);
  return useQuery({
    queryKey: ["dashboard", "lists", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}
