import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listDailyLeads } from "@/lib/leads.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export function useDailyLeads(params?: {
  date?: string;
  startDate?: string;
  endDate?: string;
  integrationId?: string;
  channel?: string;
  search?: string;
  leadFilter?: "qualified" | "all" | "with_phone";
  page?: number;
  pageSize?: number;
  exportAll?: boolean;
}) {
  const workspaceId = useWorkspaceId();
  const fetchFn = useServerFn(listDailyLeads);

  return useQuery({
    queryKey: [
      "daily-leads",
      workspaceId,
      params?.startDate || params?.date,
      params?.endDate,
      params?.integrationId,
      params?.channel,
      params?.search,
      params?.leadFilter ?? "qualified",
      params?.page ?? 1,
      params?.pageSize ?? 20,
    ],
    enabled: Boolean(workspaceId),
    queryFn: () =>
      fetchFn({
        data: {
          workspaceId: workspaceId!,
          date: params?.date,
          startDate: params?.startDate,
          endDate: params?.endDate,
          integrationId: params?.integrationId,
          channel: params?.channel,
          search: params?.search,
          leadFilter: params?.leadFilter ?? "qualified",
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 20,
          exportAll: params?.exportAll,
        },
      }),
    refetchInterval: 15000, // Poll every 15 seconds for fresh daily leads
  });
}

