import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  cancelQueueItem,
  createAutomation,
  deleteAutomation,
  dispatchAutomationEvent,
  duplicateAutomation,
  exportAutomation,
  getAutomationAnalytics,
  getRunDetail,
  importAutomation,
  listAutomations,
  listQueue,
  listRuns,
  listVersions,
  publishAutomation,
  restoreVersion,
  runAutomation,
  updateAutomation,
} from "@/lib/automations.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export type AutomationStatus = "draft" | "live" | "paused";
export type AutomationNode = {
  id: string;
  kind: "trigger" | "condition" | "action" | "wait";
  type: string;
  label: string;
  config?: Record<string, unknown>;
};
export type AutomationGraph = { nodes: AutomationNode[]; edges?: { from: string; to: string; when?: "true" | "false" }[] };

export function useAutomations() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listAutomations);
  return useQuery({
    queryKey: ["automations", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useAutomationRuns(automationId?: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listRuns);
  return useQuery({
    queryKey: ["automation-runs", workspaceId, automationId ?? "all"],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId!, automationId } }),
  });
}

export function useCreateAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(createAutomation);
  return useMutation({
    mutationFn: (input: {
      name: string;
      description?: string | null;
      trigger_type?: string | null;
      graph?: AutomationGraph;
      status?: AutomationStatus;
    }) => fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      toast.success("Automation created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(updateAutomation);
  return useMutation({
    mutationFn: (input: {
      id: string;
      patch: Partial<{
        name: string;
        description: string | null;
        status: AutomationStatus;
        trigger_type: string | null;
        graph: AutomationGraph;
      }>;
    }) => fn({ data: { id: input.id, workspaceId: workspaceId!, patch: input.patch as never } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(deleteAutomation);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      toast.success("Automation deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDuplicateAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(duplicateAutomation);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      toast.success("Duplicated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRunAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(runAutomation);
  return useMutation({
    mutationFn: (input: { id: string; trigger_source?: string }) =>
      fn({ data: { id: input.id, workspaceId: workspaceId!, trigger_source: input.trigger_source } }),
    onSuccess: (run) => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      qc.invalidateQueries({ queryKey: ["automation-runs", workspaceId] });
      if (run?.status === "failed") toast.error(`Run failed: ${run.error ?? "unknown"}`);
      else toast.success(`Run completed in ${run?.duration_ms ?? 0}ms`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRunDetail(runId?: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getRunDetail);
  return useQuery({
    queryKey: ["automation-run", workspaceId, runId],
    enabled: !!workspaceId && !!runId,
    queryFn: () => fn({ data: { id: runId!, workspaceId: workspaceId! } }),
  });
}

export function useAutomationQueue() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listQueue);
  return useQuery({
    queryKey: ["automation-queue", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    refetchInterval: 30_000,
  });
}

export function useCancelQueueItem() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(cancelQueueItem);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation-queue", workspaceId] });
      toast.success("Cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function usePublishAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(publishAutomation);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      toast.success("Published");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAutomationVersions(automationId?: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listVersions);
  return useQuery({
    queryKey: ["automation-versions", workspaceId, automationId],
    enabled: !!workspaceId && !!automationId,
    queryFn: () => fn({ data: { automationId: automationId!, workspaceId: workspaceId! } }),
  });
}

export function useRestoreVersion() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(restoreVersion);
  return useMutation({
    mutationFn: (versionId: string) => fn({ data: { versionId, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      toast.success("Restored");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAutomationAnalytics(automationId?: string, days = 14) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getAutomationAnalytics);
  return useQuery({
    queryKey: ["automation-analytics", workspaceId, automationId, days],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId!, automationId, days } }),
  });
}

export function useExportAutomation() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(exportAutomation);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useImportAutomation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(importAutomation);
  return useMutation({
    mutationFn: (payload: unknown) => fn({ data: { workspaceId: workspaceId!, payload: payload as never } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automations", workspaceId] });
      toast.success("Imported");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDispatchAutomationEvent() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(dispatchAutomationEvent);
  return useMutation({
    mutationFn: (input: { triggerType: string; context?: Record<string, unknown>; source?: string }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onError: (e: Error) => toast.error(e.message),
  });
}
