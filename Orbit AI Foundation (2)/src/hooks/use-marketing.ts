import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  campaignStats,
  createCampaign,
  createTemplate,
  deleteCampaign,
  deleteTemplate,
  duplicateCampaign,
  listCampaigns,
  listRecipients,
  listTemplates,
  previewSegment,
  sendCampaign,
  sendTestCampaign,
  updateCampaign,
  updateTemplate,
} from "@/lib/marketing.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export function useCampaigns() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(listCampaigns);
  return useQuery({
    queryKey: ["campaigns", wsId],
    enabled: !!wsId,
    queryFn: () => fn({ data: { workspaceId: wsId! } }),
  });
}

export function useCampaignStats() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(campaignStats);
  return useQuery({
    queryKey: ["campaign-stats", wsId],
    enabled: !!wsId,
    queryFn: () => fn({ data: { workspaceId: wsId! } }),
  });
}

export function useTemplates() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(listTemplates);
  return useQuery({
    queryKey: ["templates", wsId],
    enabled: !!wsId,
    queryFn: () => fn({ data: { workspaceId: wsId! } }),
  });
}

export function useCampaignRecipients(campaignId: string | null) {
  const wsId = useWorkspaceId();
  const fn = useServerFn(listRecipients);
  return useQuery({
    queryKey: ["campaign-recipients", campaignId, wsId],
    enabled: !!wsId && !!campaignId,
    queryFn: () => fn({ data: { workspaceId: wsId!, campaignId: campaignId! } }),
  });
}

export function usePreviewSegment() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(previewSegment);
  return useMutation({
    mutationFn: (segment: Record<string, unknown>) =>
      fn({ data: { workspaceId: wsId!, segment: segment as never } }),
  });
}

export function useCreateCampaign() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(createCampaign);
  return useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      fn({ data: { workspaceId: wsId!, ...input } as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaigns", wsId] });
      toast.success("Campaign created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCampaign() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(updateCampaign);
  return useMutation({
    mutationFn: (input: { id: string; patch: Record<string, unknown> }) =>
      fn({ data: { id: input.id, workspaceId: wsId!, patch: input.patch as never } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaigns", wsId] });
      toast.success("Campaign updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteCampaign() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(deleteCampaign);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: wsId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaigns", wsId] });
      toast.success("Campaign deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDuplicateCampaign() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(duplicateCampaign);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: wsId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaigns", wsId] });
      toast.success("Campaign duplicated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSendCampaign() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(sendCampaign);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: wsId! } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["campaigns", wsId] });
      qc.invalidateQueries({ queryKey: ["campaign-stats", wsId] });
      if (res.mode === "simulated") {
        toast.success(`Campaign sent to ${res.sent} recipients (simulated — connect email domain for real delivery)`);
      } else {
        toast.success(`Campaign queued for ${res.sent} recipients`);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(createTemplate);
  return useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      fn({ data: { workspaceId: wsId!, ...input } as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["templates", wsId] });
      toast.success("Template saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateTemplate() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(updateTemplate);
  return useMutation({
    mutationFn: (input: { id: string; patch: Record<string, unknown> }) =>
      fn({ data: { id: input.id, workspaceId: wsId!, patch: input.patch as never } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["templates", wsId] });
      toast.success("Template updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  const wsId = useWorkspaceId();
  const fn = useServerFn(deleteTemplate);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: wsId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["templates", wsId] });
      toast.success("Template deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSendTestCampaign() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(sendTestCampaign);
  return useMutation({
    mutationFn: (input: { id: string; to: string }) =>
      fn({ data: { id: input.id, workspaceId: wsId!, to: input.to } }),
    onSuccess: (res) => {
      if (res.mode === "simulated") {
        toast.success(`Test send simulated to ${res.recipient} — connect email domain for real delivery`);
      } else {
        toast.success(`Test email queued for ${res.recipient}`);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
