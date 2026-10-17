// [BYOK · Ahasanul] Data hooks for the AI keys page and the AI source switch.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  deleteAiKey,
  getAiAccessInfo,
  getAiKeysPage,
  saveAiKey,
  setAiKeyEnabled,
  setAiSource,
  checkAiKeyModels,
  type AiKeysPage,
} from "./byok.functions";
import type { AiAccess, AiSource, ByokProvider } from "./types";

export type CheckResult = {
  results: Array<{ model: string; ok: boolean; error?: string }>;
  working: string[];
};

/** Everything that depends on keys or the switch, so one change refreshes all. */
function useRefresh() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["ai-keys"] }),
      qc.invalidateQueries({ queryKey: ["ai-access"] }),
      // The agent page's model list follows the AI source.
      qc.invalidateQueries({ queryKey: ["available-models"] }),
    ]);
}

export function useAiKeysPage() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getAiKeysPage);
  return useQuery({
    queryKey: ["ai-keys", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }) as Promise<AiKeysPage>,
    enabled: !!workspaceId,
  });
}

export function useAiAccess() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getAiAccessInfo);
  return useQuery({
    queryKey: ["ai-access", workspaceId],
    queryFn: () =>
      fn({ data: { workspaceId: workspaceId! } }) as Promise<AiAccess & { can_manage: boolean }>,
    enabled: !!workspaceId,
    staleTime: 30_000,
  });
}

export function useSaveAiKey() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(saveAiKey);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: { provider: ByokProvider; apiKey: string; baseUrl: string | null }) =>
      fn({ data: { workspaceId: workspaceId!, ...v } }) as Promise<CheckResult>,
    onSettled: refresh,
  });
}

export function useCheckAiKeyModels() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(checkAiKeyModels);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (provider: ByokProvider) =>
      fn({ data: { workspaceId: workspaceId!, provider } }) as Promise<CheckResult>,
    onSettled: refresh,
  });
}

export function useDeleteAiKey() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(deleteAiKey);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (provider: ByokProvider) => fn({ data: { workspaceId: workspaceId!, provider } }),
    onSettled: refresh,
  });
}

export function useSetAiKeyEnabled() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(setAiKeyEnabled);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: { provider: ByokProvider; enabled: boolean }) =>
      fn({ data: { workspaceId: workspaceId!, ...v } }),
    onSettled: refresh,
  });
}

export function useSetAiSource() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(setAiSource);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (source: AiSource) => fn({ data: { workspaceId: workspaceId!, source } }),
    onSettled: refresh,
  });
}
