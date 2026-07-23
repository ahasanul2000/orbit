import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  getEmailSettings,
  sendTestEmail,
  updateEmailSettings,
  verifyEmailDomain,
} from "@/lib/email-settings.functions";

import { useWorkspaceId } from "@/lib/orbit-context";

export function useEmailSettings() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(getEmailSettings);
  return useQuery({
    queryKey: ["email-settings", wsId],
    enabled: !!wsId,
    queryFn: () => fn({ data: { workspaceId: wsId! } }),
  });
}

export function useUpdateEmailSettings() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(updateEmailSettings);
  return useMutation({
    mutationFn: (input: {
      provider: "lovable" | "resend" | "sendgrid" | "mailgun" | "ses" | "smtp";
      from_name?: string | null;
      from_email?: string | null;
      domain?: string | null;
      reply_to?: string | null;
    }) => fn({ data: { workspaceId: wsId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["email-settings", wsId] });
      toast.success("Email settings saved");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save"),
  });
}

export function useVerifyEmailDomain() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(verifyEmailDomain);
  return useMutation({
    mutationFn: () => fn({ data: { workspaceId: wsId! } }),
    onSuccess: (row: any) => {
      qc.invalidateQueries({ queryKey: ["email-settings", wsId] });
      if (row?.verified) toast.success("Domain verified");
      else toast.warning("Verification incomplete — check DNS records");
    },
    onError: (e: any) => toast.error(e?.message ?? "Verification failed"),
  });
}

export function useSendTestEmail() {
  const wsId = useWorkspaceId();
  const fn = useServerFn(sendTestEmail);
  return useMutation({
    mutationFn: (to: string) => fn({ data: { workspaceId: wsId!, to } }),
    onSuccess: (r: any) => {
      if (r?.status === "queued") toast.success("Test email queued for delivery");
      else if (r?.status === "simulated") toast.info("Test email simulated (infra not active)");
      else toast.success("Test email sent");
    },
    onError: (e: any) => toast.error(e?.message ?? "Send failed"),
  });
}
