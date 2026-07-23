import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  inviteMember,
  listInvitations,
  listMembers,
  removeMember,
  revokeInvitation,
  updateMemberRole,
} from "@/lib/team.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

type Role = "admin" | "member" | "viewer";

export function useMembers() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listMembers);
  return useQuery({
    queryKey: ["members", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useInvitations() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listInvitations);
  return useQuery({
    queryKey: ["invitations", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
  });
}

export function useInviteMember() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(inviteMember);
  return useMutation({
    mutationFn: (input: { email: string; role: Role }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invitations", workspaceId] });
      toast.success("Invitation sent");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRevokeInvitation() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(revokeInvitation);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id, workspaceId: workspaceId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invitations", workspaceId] });
      toast.success("Invitation revoked");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateMemberRole() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(updateMemberRole);
  return useMutation({
    mutationFn: (input: { memberId: string; role: Role }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members", workspaceId] });
      toast.success("Role updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveMember() {
  const qc = useQueryClient();
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(removeMember);
  return useMutation({
    mutationFn: (memberId: string) =>
      fn({ data: { workspaceId: workspaceId!, memberId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members", workspaceId] });
      toast.success("Member removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
