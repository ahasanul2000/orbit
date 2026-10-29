import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  createHelperUserFn,
  deleteHelperUserFn,
  deleteMyAccountFn,
  getWorkspaceChannelsFn,
  listWorkspaceActivitiesFn,
  listWorkspaceUsersFn,
  sendUserPasswordResetFn,
  updateHelperUserFn,
} from "./users.functions";
import type {
  CreateHelperUserInput,
  HelperUserPermissions,
  UpdateHelperUserInput,
  WorkspaceActivityDTO,
  WorkspaceChannelDTO,
  WorkspaceUserDTO,
} from "./types";

export function useWorkspaceUsers() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listWorkspaceUsersFn);

  return useQuery<WorkspaceUserDTO[]>({
    queryKey: ["workspace_users", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useWorkspaceChannels() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getWorkspaceChannelsFn);

  return useQuery<WorkspaceChannelDTO[]>({
    queryKey: ["workspace_channels", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useCreateHelperUser() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(createHelperUserFn);

  return useMutation({
    mutationFn: (
      input: Omit<CreateHelperUserInput, "workspaceId">,
    ) => fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workspace_users", workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_activities", workspaceId] });
      toast.success("User created and credentials sent to their email");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to create user");
    },
  });
}

export function useUpdateHelperUser() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(updateHelperUserFn);

  return useMutation({
    mutationFn: (
      input: Omit<UpdateHelperUserInput, "workspaceId">,
    ) => fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workspace_users", workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_activities", workspaceId] });
      toast.success("User updated successfully");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update user");
    },
  });
}

export function useDeleteHelperUser() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(deleteHelperUserFn);

  return useMutation({
    mutationFn: (memberId: string) =>
      fn({ data: { workspaceId: workspaceId!, memberId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workspace_users", workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace_activities", workspaceId] });
      toast.success("User deleted successfully. Business records preserved.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete user");
    },
  });
}

export function useSendUserPasswordReset() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(sendUserPasswordResetFn);

  return useMutation({
    mutationFn: (memberId: string) =>
      fn({ data: { workspaceId: workspaceId!, memberId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workspace_activities", workspaceId] });
      toast.success("Password reset link sent to user's email");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to send reset link");
    },
  });
}

export function useDeleteMyAccount() {
  const fn = useServerFn(deleteMyAccountFn);

  return useMutation({
    mutationFn: (password: string) => fn({ data: { password } }),
    onSuccess: () => {
      toast.success("Account deleted successfully");
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete account");
    },
  });
}

export function useWorkspaceActivities(filterUserId?: string | null) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listWorkspaceActivitiesFn);

  return useQuery<WorkspaceActivityDTO[]>({
    queryKey: ["workspace_activities", workspaceId, filterUserId ?? "all"],
    enabled: !!workspaceId,
    queryFn: () =>
      fn({
        data: {
          workspaceId: workspaceId!,
          filterUserId: filterUserId || null,
        },
      }),
  });
}

