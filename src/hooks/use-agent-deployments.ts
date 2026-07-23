import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import {
  deleteDeployment,
  listDeployments,
  listIntegrationsForDeployment,
  upsertDeployment,
} from "@/lib/agent-deployments.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export type DeploymentInput = {
  agent_id: string;
  integration_id: string;
  is_enabled: boolean;
  business_hours: Record<string, unknown>;
  handoff_keywords: string[];
  handoff_message: string;
  out_of_hours_message: string;
};

export function useDeployments() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listDeployments);
  return useQuery({
    queryKey: ["agent-deployments", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useChannelIntegrations() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listIntegrationsForDeployment);
  return useQuery({
    queryKey: ["deployment-integrations", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useUpsertDeployment() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(upsertDeployment);
  return useMutation({
    mutationFn: (deployment: DeploymentInput) =>
      fn({ data: { workspaceId: workspaceId!, deployment } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agent-deployments", workspaceId] }),
  });
}

export function useDeleteDeployment() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(deleteDeployment);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agent-deployments", workspaceId] }),
  });
}
