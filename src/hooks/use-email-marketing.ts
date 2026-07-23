import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  addSuppression,
  deleteSender,
  listSenders,
  listSuppressions,
  removeSuppression,
  upsertSender,
} from "@/lib/email-marketing.functions";

export function useSenders(workspaceId: string | null) {
  const fn = useServerFn(listSenders);
  return useQuery({
    queryKey: ["email", "senders", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useUpsertSender() {
  const qc = useQueryClient();
  const fn = useServerFn(upsertSender);
  return useMutation({
    mutationFn: (input: {
      id?: string;
      workspaceId: string;
      from_name: string;
      from_email: string;
      reply_to?: string;
      is_default?: boolean;
      provider?: "resend" | "sendgrid" | "mailgun" | "postmark" | "ses" | "brevo" | "mailtrap" | "smtp" | null;
    }) => fn({ data: input as never }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["email", "senders", v.workspaceId] });
      toast.success("Sender saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteSender() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteSender);
  return useMutation({
    mutationFn: (input: { id: string; workspaceId: string }) => fn({ data: input }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["email", "senders", v.workspaceId] });
      toast.success("Sender removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSuppressions(workspaceId: string | null, search?: string) {
  const fn = useServerFn(listSuppressions);
  return useQuery({
    queryKey: ["email", "suppressions", workspaceId, search ?? ""],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, search } }),
    enabled: !!workspaceId,
  });
}

export function useAddSuppression() {
  const qc = useQueryClient();
  const fn = useServerFn(addSuppression);
  return useMutation({
    mutationFn: (input: {
      workspaceId: string;
      email: string;
      reason?: "bounced" | "complained" | "unsubscribed" | "manual";
    }) => fn({ data: input as never }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["email", "suppressions", v.workspaceId] });
      toast.success("Added to suppression list");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveSuppression() {
  const qc = useQueryClient();
  const fn = useServerFn(removeSuppression);
  return useMutation({
    mutationFn: (input: { id: string; workspaceId: string }) => fn({ data: input }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["email", "suppressions", v.workspaceId] });
      toast.success("Removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
