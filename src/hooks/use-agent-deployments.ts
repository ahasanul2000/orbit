import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import {
  configureWebChatChatAgents,
  deleteDeployment,
  disableWebChatChatAgents,
  getWebChatChatAgentConfiguration,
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

export type WebChatChatAgentKey = "support" | "customer" | "billing";
export type WebChatChatAgentInput = {
  agentKey: WebChatChatAgentKey;
  instructions: string;
};

export type WebChatChatAgentConfigurationInput = Omit<
  DeploymentInput,
  "agent_id" | "integration_id" | "is_enabled"
> & {
  chatAgents: WebChatChatAgentInput[];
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

export function useWebChatChatAgentConfiguration(integrationId?: string, agentId?: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getWebChatChatAgentConfiguration);
  return useQuery({
    queryKey: ["webchat-chat-agents", workspaceId, integrationId, agentId],
    queryFn: () =>
      fn({
        data: {
          workspaceId: workspaceId!,
          integrationId: integrationId!,
          agentId: agentId!,
        },
      }),
    enabled: !!workspaceId && !!integrationId && !!agentId,
  });
}

export function useConfigureWebChatChatAgents(integrationId: string, agentId: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const fn = useServerFn(configureWebChatChatAgents);
  return useMutation({
    mutationFn: (configuration: WebChatChatAgentConfigurationInput) =>
      fn({
        data: {
          workspaceId: workspaceId!,
          integrationId,
          agentId,
          ...configuration,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["webchat-chat-agents", workspaceId, integrationId, agentId],
      });
      await queryClient.invalidateQueries({ queryKey: ["agent-deployments", workspaceId] });
    },
  });
}

export function useDisableWebChatChatAgents(integrationId: string, agentId: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const fn = useServerFn(disableWebChatChatAgents);
  return useMutation({
    mutationFn: () => fn({ data: { workspaceId: workspaceId!, integrationId, agentId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["webchat-chat-agents", workspaceId, integrationId, agentId],
      });
      await queryClient.invalidateQueries({ queryKey: ["agent-deployments", workspaceId] });
    },
  });
}
