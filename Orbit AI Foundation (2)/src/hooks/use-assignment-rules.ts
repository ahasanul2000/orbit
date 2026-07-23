import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  createAssignmentRule,
  deleteAssignmentRule,
  listAssignableMembers,
  listAssignmentRules,
  reorderAssignmentRules,
  ruleInput,
  updateAssignmentRule,
} from "@/lib/assignment-rules.functions";

import { useWorkspaceId } from "@/lib/orbit-context";

export type AssignmentRuleInput = z.infer<typeof ruleInput>;

export function useAssignmentRules() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listAssignmentRules);
  return useQuery({
    queryKey: ["assignment-rules", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useAssignableMembers() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listAssignableMembers);
  return useQuery({
    queryKey: ["assignable-members", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useCreateAssignmentRule() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(createAssignmentRule);
  return useMutation({
    mutationFn: (rule: AssignmentRuleInput) =>
      fn({ data: { workspaceId: workspaceId!, rule } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignment-rules", workspaceId] }),
  });
}

export function useUpdateAssignmentRule() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(updateAssignmentRule);
  return useMutation({
    mutationFn: (vars: { id: string; patch: Partial<AssignmentRuleInput> }) =>
      fn({ data: vars }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignment-rules", workspaceId] }),
  });
}

export function useDeleteAssignmentRule() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(deleteAssignmentRule);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignment-rules", workspaceId] }),
  });
}

export function useReorderAssignmentRules() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(reorderAssignmentRules);
  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      fn({ data: { workspaceId: workspaceId!, orderedIds } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assignment-rules", workspaceId] }),
  });
}

