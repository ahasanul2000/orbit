import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  claimSuperAdmin,
  createPlatformAdmin,
  deleteAdminUser,
  deleteAnnouncement,
  deleteCoupon,
  deleteWorkspace,
  deleteWorkspaceFlag,
  getAdminStats,
  getAiCostLeaderboard,
  getGrowthDaily,
  getPlatformRole,
  getRevenueTrend,
  getSystemHealth,
  getWorkspaceDetail,
  grantPlatformAdmin,
  listAdminAnnouncements,
  listAdminAuditLogs,
  listAdminCoupons,
  listAdminInvoices,
  listAdminPlans,
  listAdminSubscriptions,
  listAdminUsers,
  listAdminWorkspaces,
  listPlatformAdmins,
  listWorkspaceFlags,
  refundInvoice,
  revokePlatformAdmin,
  setWorkspaceFlag,
  setWorkspacePlan,
  setWorkspaceStatus,
  createAdminPlan,
  deleteAdminPlan,
  updateAdminPlan,
  getGlobalTrialDays,
  updateGlobalTrialDays,
  getSubscriptionSystemAdminSettings,
  updateSubscriptionSystemAdminSettings,
  upsertAnnouncement,
  upsertCoupon,
} from "@/lib/admin.functions";

export function usePlatformRole(enabled = true) {
  const fn = useServerFn(getPlatformRole);
  return useQuery({
    queryKey: ["platform-role"],
    queryFn: () => fn(),
    enabled,
    staleTime: 60_000,
  });
}

export function useClaimSuperAdmin() {
  const qc = useQueryClient();
  const fn = useServerFn(claimSuperAdmin);
  return useMutation({
    mutationFn: () => fn(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-role"] });
      toast.success("You are now the super admin");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAdminStats() {
  const fn = useServerFn(getAdminStats);
  return useQuery({ queryKey: ["admin", "stats"], queryFn: () => fn() });
}

export function useAdminWorkspaces(search?: string) {
  const fn = useServerFn(listAdminWorkspaces);
  return useQuery({
    queryKey: ["admin", "workspaces", search ?? ""],
    queryFn: () => fn({ data: { limit: 200, offset: 0, search } }),
  });
}

export function useAdminUsers(search?: string) {
  const fn = useServerFn(listAdminUsers);
  return useQuery({
    queryKey: ["admin", "users", search ?? ""],
    queryFn: () => fn({ data: { limit: 200, offset: 0, search } }),
  });
}

export function useAdminSubscriptions() {
  const fn = useServerFn(listAdminSubscriptions);
  return useQuery({
    queryKey: ["admin", "subscriptions"],
    queryFn: () => fn({ data: { limit: 200, offset: 0 } }),
  });
}

export function usePlatformAdmins() {
  const fn = useServerFn(listPlatformAdmins);
  return useQuery({ queryKey: ["admin", "platform-admins"], queryFn: () => fn() });
}

export function useGrantPlatformAdmin() {
  const qc = useQueryClient();
  const fn = useServerFn(grantPlatformAdmin);
  return useMutation({
    mutationFn: (input: { userId: string; role: "super_admin" | "manager" | "finance" | "support" }) =>
      fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Platform role granted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRevokePlatformAdmin() {
  const qc = useQueryClient();
  const fn = useServerFn(revokePlatformAdmin);
  return useMutation({
    mutationFn: (input: { userId: string; role: "super_admin" | "manager" | "finance" | "support" }) =>
      fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Platform role revoked");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreatePlatformAdmin() {
  const qc = useQueryClient();
  const fn = useServerFn(createPlatformAdmin);
  return useMutation({
    mutationFn: (input: { email: string; password: string; fullName?: string; role: "super_admin" | "manager" | "finance" | "support" }) =>
      fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Admin user created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}



export function useAdminAuditLogs() {
  const fn = useServerFn(listAdminAuditLogs);
  return useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => fn({ data: { limit: 200, offset: 0 } }),
  });
}

export function useAdminPlans() {
  const fn = useServerFn(listAdminPlans);
  return useQuery({ queryKey: ["admin", "plans"], queryFn: () => fn() });
}

export function useGlobalTrialDays() {
  const fn = useServerFn(getGlobalTrialDays);
  return useQuery({ queryKey: ["admin", "global-trial-days"], queryFn: () => fn() });
}

export function useUpdateGlobalTrialDays() {
  const qc = useQueryClient();
  const fn = useServerFn(updateGlobalTrialDays);
  return useMutation({
    mutationFn: (trial_days: number) => fn({ data: { trial_days } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "global-trial-days"] });
      toast.success("Global free trial duration updated successfully");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSubscriptionSystemAdminSettings() {
  const fn = useServerFn(getSubscriptionSystemAdminSettings);
  return useQuery({ queryKey: ["admin", "subscription-system-settings"], queryFn: () => fn() });
}

export function useUpdateSubscriptionSystemAdminSettings() {
  const qc = useQueryClient();
  const fn = useServerFn(updateSubscriptionSystemAdminSettings);
  return useMutation({
    mutationFn: (data: {
      enabled: boolean;
      name: string;
      description?: string;
      onetime_fee: number;
      monthly_fee: number;
    }) => fn({ data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "subscription-system-settings"] });
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
      toast.success("Subscription system settings saved successfully");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateAdminPlan() {
  const qc = useQueryClient();
  const fn = useServerFn(updateAdminPlan);
  return useMutation({
    mutationFn: (input: { id: string; [k: string]: unknown }) =>
      fn({ data: input as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
      toast.success("Plan updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateAdminPlan() {
  const qc = useQueryClient();
  const fn = useServerFn(createAdminPlan);
  return useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      fn({ data: input as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
      toast.success("Plan created successfully");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteAdminPlan() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteAdminPlan);
  return useMutation({
    mutationFn: (input: { id: string }) =>
      fn({ data: input as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
      toast.success("Plan deleted successfully");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSetWorkspacePlan() {
  const qc = useQueryClient();
  const fn = useServerFn(setWorkspacePlan);
  return useMutation({
    mutationFn: (input: {
      workspaceId: string;
      planCode: string;
      interval?: "monthly" | "yearly";
      status?: "active" | "trialing" | "past_due" | "canceled" | "incomplete";
    }) => fn({ data: input as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Workspace plan updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSetWorkspaceStatus() {
  const qc = useQueryClient();
  const fn = useServerFn(setWorkspaceStatus);
  return useMutation({
    mutationFn: (input: { workspaceId: string; status: "active" | "canceled" | "paused" | "trialing" }) =>
      fn({ data: input }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success(
        vars.status === "active" ? "Workspace marked as Active" : "Workspace marked as Inactive",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteWorkspace() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteWorkspace);
  return useMutation({
    mutationFn: (workspaceId: string) => fn({ data: { workspaceId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Workspace deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteAdminUser() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteAdminUser);
  return useMutation({
    mutationFn: (input: { userId: string }) => fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("User deleted successfully");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useWorkspaceDetail(workspaceId: string | null) {
  const fn = useServerFn(getWorkspaceDetail);
  return useQuery({
    queryKey: ["admin", "workspace-detail", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

/* ─── analytics ─── */
export function useRevenueTrend(months = 12) {
  const fn = useServerFn(getRevenueTrend);
  return useQuery({
    queryKey: ["admin", "revenue-trend", months],
    queryFn: () => fn({ data: { months } }),
  });
}
export function useGrowthDaily(days = 30) {
  const fn = useServerFn(getGrowthDaily);
  return useQuery({
    queryKey: ["admin", "growth-daily", days],
    queryFn: () => fn({ data: { days } }),
  });
}
export function useAiCostLeaderboard() {
  const fn = useServerFn(getAiCostLeaderboard);
  return useQuery({ queryKey: ["admin", "ai-cost"], queryFn: () => fn() });
}

/* ─── system health ─── */
export function useSystemHealth() {
  const fn = useServerFn(getSystemHealth);
  return useQuery({
    queryKey: ["admin", "system-health"],
    queryFn: () => fn(),
    refetchInterval: 30_000,
  });
}

/* ─── invoices ─── */
export function useAdminInvoices(status?: string) {
  const fn = useServerFn(listAdminInvoices);
  return useQuery({
    queryKey: ["admin", "invoices", status ?? ""],
    queryFn: () => fn({ data: { limit: 200, offset: 0, status } }),
  });
}
export function useRefundInvoice() {
  const qc = useQueryClient();
  const fn = useServerFn(refundInvoice);
  return useMutation({
    mutationFn: (input: { invoiceId: string; reason?: string }) => fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "invoices"] });
      toast.success("Invoice refunded");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

/* ─── coupons ─── */
export function useAdminCoupons() {
  const fn = useServerFn(listAdminCoupons);
  return useQuery({ queryKey: ["admin", "coupons"], queryFn: () => fn() });
}
export function useUpsertCoupon() {
  const qc = useQueryClient();
  const fn = useServerFn(upsertCoupon);
  return useMutation({
    mutationFn: (input: Record<string, unknown>) => fn({ data: input as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
      toast.success("Coupon saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
export function useDeleteCoupon() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteCoupon);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
      toast.success("Coupon deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

/* ─── announcements ─── */
export function useAdminAnnouncements() {
  const fn = useServerFn(listAdminAnnouncements);
  return useQuery({ queryKey: ["admin", "announcements"], queryFn: () => fn() });
}
export function useUpsertAnnouncement() {
  const qc = useQueryClient();
  const fn = useServerFn(upsertAnnouncement);
  return useMutation({
    mutationFn: (input: Record<string, unknown>) => fn({ data: input as never }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "announcements"] });
      toast.success("Announcement saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
export function useDeleteAnnouncement() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteAnnouncement);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "announcements"] });
      toast.success("Announcement deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

/* ─── feature flags ─── */
export function useWorkspaceFlags(workspaceId: string | null) {
  const fn = useServerFn(listWorkspaceFlags);
  return useQuery({
    queryKey: ["admin", "workspace-flags", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}
export function useSetWorkspaceFlag() {
  const qc = useQueryClient();
  const fn = useServerFn(setWorkspaceFlag);
  return useMutation({
    mutationFn: (input: { workspaceId: string; flagKey: string; enabled: boolean; notes?: string }) =>
      fn({ data: input }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["admin", "workspace-flags", vars.workspaceId] });
      toast.success("Flag saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
export function useDeleteWorkspaceFlag() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteWorkspaceFlag);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "workspace-flags"] });
      toast.success("Flag removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

import { listPlatformSettings, setPlatformSetting, rotateMetaWebhookVerifyToken, getEmailAdminOverview, getSocialAdminOverview, saveYoutubeCredentials, removeYoutubeCredentials } from "@/lib/admin.functions";

export function usePlatformSettings() {
  const fn = useServerFn(listPlatformSettings);
  return useQuery({ queryKey: ["admin", "platform-settings"], queryFn: () => fn() });
}
export function useSetPlatformSetting() {
  const qc = useQueryClient();
  const fn = useServerFn(setPlatformSetting);
  return useMutation({
    mutationFn: (input: { key: string; value: string; is_secret?: boolean }) =>
      fn({ data: { key: input.key, value: input.value, is_secret: input.is_secret ?? false } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
      toast.success("Setting saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
export function useRotateMetaWebhookVerifyToken() {
  const qc = useQueryClient();
  const fn = useServerFn(rotateMetaWebhookVerifyToken);
  return useMutation({
    mutationFn: () => fn(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
      toast.success(`Webhook verify token rotated${r?.token ? " (new token copied)" : ""}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useEmailAdminOverview() {
  const fn = useServerFn(getEmailAdminOverview);
  return useQuery({ queryKey: ["admin", "email-overview"], queryFn: () => fn() });
}

export function useSocialAdminOverview() {
  const fn = useServerFn(getSocialAdminOverview);
  return useQuery({ queryKey: ["admin", "social-overview"], queryFn: () => fn() });
}

import { testEmailProvider } from "@/lib/admin.functions";

export function useTestEmailProvider() {
  const fn = useServerFn(testEmailProvider);
  return useMutation({
    mutationFn: (input: { provider: "resend" | "sendgrid" | "mailgun" | "postmark" | "ses" | "brevo" | "mailtrap" | "smtp"; to: string; subject?: string }) =>
      fn({ data: input }),
    onSuccess: (r: any) => {
      if (r?.ok) toast.success(`Test email sent via ${r.provider}${r.message_id ? ` (id: ${String(r.message_id).slice(0, 12)}…)` : ""}`);
      else toast.error(r?.message || r?.error || `Test failed (${r?.status ?? "unknown"})`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

import { runMetaIntegrationDiagnostics } from "@/lib/admin.functions";

export function useRunMetaIntegrationDiagnostics() {
  const qc = useQueryClient();
  const fn = useServerFn(runMetaIntegrationDiagnostics);
  return useMutation({
    mutationFn: (input: { origin: string }) => fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "meta-diagnostics-query"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useMetaIntegrationDiagnosticsQuery(origin: string) {
  const fn = useServerFn(runMetaIntegrationDiagnostics);
  return useQuery({
    queryKey: ["admin", "meta-diagnostics-query", origin],
    queryFn: () => fn({ data: { origin } }),
    enabled: !!origin,
    staleTime: 60 * 1000,
  });
}

import { listAdminWebChatWidgets } from "@/lib/admin.functions";

export function useAdminWebChatWidgets() {
  const fn = useServerFn(listAdminWebChatWidgets);
  return useQuery({
    queryKey: ["admin", "webchat-widgets"],
    queryFn: () => fn(),
    staleTime: 30_000,
  });
}

import { listAdminEmailDeliveryLogs, toggleWorkspaceEmailMarketing } from "@/lib/admin.functions";

export function useAdminEmailDeliveryLogs(params?: { limit?: number; offset?: number; search?: string; status?: string }) {
  const fn = useServerFn(listAdminEmailDeliveryLogs);
  return useQuery({
    queryKey: ["admin", "email-delivery-logs", params],
    queryFn: () => fn({ data: { limit: params?.limit ?? 50, offset: params?.offset ?? 0, search: params?.search, status: params?.status } }),
  });
}

export function useToggleWorkspaceEmailMarketing() {
  const qc = useQueryClient();
  const fn = useServerFn(toggleWorkspaceEmailMarketing);
  return useMutation({
    mutationFn: (input: { workspaceId: string; disabled: boolean; notes?: string }) => fn({ data: input }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["admin", "workspaces"] });
      qc.invalidateQueries({ queryKey: ["admin", "workspace-flags", variables.workspaceId] });
      toast.success(variables.disabled ? "Email marketing suspended for workspace" : "Email marketing resumed for workspace");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

import {
  previewAdminBroadcastAudience,
  sendAdminBroadcast,
  listAdminBroadcasts,
} from "@/lib/admin.functions";

export function usePreviewAdminBroadcastAudience() {
  const fn = useServerFn(previewAdminBroadcastAudience);
  return useMutation({
    mutationFn: (input: { targetAudience: "all_users" | "workspace_owners" | "paid_users" | "free_users" | "custom"; customEmails?: string[] }) =>
      fn({ data: input }),
  });
}

export function useSendAdminBroadcast() {
  const qc = useQueryClient();
  const fn = useServerFn(sendAdminBroadcast);
  return useMutation({
    mutationFn: (input: {
      subject: string;
      previewText?: string;
      bodyHtml: string;
      bodyText?: string;
      targetAudience: "all_users" | "workspace_owners" | "paid_users" | "free_users" | "custom";
      customEmails?: string[];
      fromName?: string;
      fromEmail?: string;
      replyTo?: string;
      isTest?: boolean;
      testEmail?: string;
    }) => fn({ data: input }),
    onSuccess: (res, vars) => {
      if (vars.isTest) {
        toast.success(`Test email sent successfully to ${vars.testEmail || "your inbox"}`);
      } else {
        qc.invalidateQueries({ queryKey: ["admin", "broadcasts"] });
        qc.invalidateQueries({ queryKey: ["admin", "email-delivery-logs"] });
        toast.success(`Broadcast sent! (${res.sent} delivered, ${res.failed} failed)`);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAdminBroadcasts(params?: { limit?: number; offset?: number }) {
  const fn = useServerFn(listAdminBroadcasts);
  return useQuery({
    queryKey: ["admin", "broadcasts", params],
    queryFn: () => fn({ data: { limit: params?.limit ?? 30, offset: params?.offset ?? 0 } }),
  });
}

import {
  listAdminConnectedChannels,
  toggleChannelSuspension,
  type AdminConnectedChannelRow,
} from "@/lib/admin.functions";

export type { AdminConnectedChannelRow };

export function useAdminConnectedChannels(params?: {
  search?: string;
  provider?: string;
  status?: string;
  limit?: number;
  offset?: number;
}) {
  const fn = useServerFn(listAdminConnectedChannels);
  return useQuery({
    queryKey: ["admin", "connected-channels", params],
    queryFn: () =>
      fn({
        data: {
          search: params?.search,
          provider: params?.provider,
          status: params?.status,
          limit: params?.limit ?? 200,
          offset: params?.offset ?? 0,
        },
      }),
  });
}

export function useToggleChannelSuspension() {
  const qc = useQueryClient();
  const fn = useServerFn(toggleChannelSuspension);
  return useMutation({
    mutationFn: (input: { integrationId: string; suspend: boolean; reason?: string }) =>
      fn({ data: input }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["admin", "connected-channels"] });
      qc.invalidateQueries({ queryKey: ["admin", "social-overview"] });
      qc.invalidateQueries({ queryKey: ["integrations"] });
      toast.success(
        vars.suspend
          ? "Channel has been paused. Activity is halted and disconnect button is locked."
          : "Channel suspension lifted. Activity and settings restored.",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSaveYoutubeCredentials() {
  const qc = useQueryClient();
  const fn = useServerFn(saveYoutubeCredentials);
  return useMutation({
    mutationFn: (input: { jsonContent: string; fileName: string }) =>
      fn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
      toast.success("YouTube Google API credentials saved successfully!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveYoutubeCredentials() {
  const qc = useQueryClient();
  const fn = useServerFn(removeYoutubeCredentials);
  return useMutation({
    mutationFn: () => fn(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
      toast.success("YouTube credentials removed successfully.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}




