import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  createWebhook,
  deleteWebhook,
  listDeliveries,
  listWebhooks,
  rotateWebhookSecret,
  sendOutboundWebhook,
  toggleWebhook,
} from "@/lib/webhooks.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export function useWebhooks(automationId?: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listWebhooks);
  return useQuery({
    queryKey: ["webhooks", workspaceId, automationId ?? "all"],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId!, automationId } }),
  });
}

export function useWebhookDeliveries(automationId?: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listDeliveries);
  return useQuery({
    queryKey: ["webhook-deliveries", workspaceId, automationId ?? "all"],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId!, automationId } }),
  });
}

export function useCreateWebhook() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(createWebhook);
  return useMutation({
    mutationFn: (input: { automationId: string; label?: string }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["webhooks", workspaceId] });
      toast.success("Webhook created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRotateWebhookSecret() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(rotateWebhookSecret);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["webhooks", workspaceId] });
      toast.success("Signing secret rotated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useToggleWebhook() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(toggleWebhook);
  return useMutation({
    mutationFn: (input: { id: string; is_active: boolean }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["webhooks", workspaceId] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteWebhook() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(deleteWebhook);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["webhooks", workspaceId] });
      toast.success("Webhook removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSendOutboundWebhook() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(sendOutboundWebhook);
  return useMutation({
    mutationFn: (input: { url: string; secret?: string; automationId?: string; payload?: Record<string, unknown> }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: ["webhook-deliveries", workspaceId] });
      if (row?.status === "failed") toast.error(`Delivery failed: ${row.error ?? row.status_code ?? "unknown"}`);
      else toast.success(`Delivered · ${row?.status_code ?? "ok"} in ${row?.duration_ms ?? 0}ms`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
