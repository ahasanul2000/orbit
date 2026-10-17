// [COMMON-REPLIES · Ahasanul] Data hooks for the Common replies page.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  createCommonReply,
  deleteCommonReply,
  listCommonReplies,
  updateCommonReply,
} from "./common-replies.functions";
import type { CommonReply, MatchMode } from "./match";

export type ReplyFields = {
  keywords: string[];
  reply: string;
  agent_ids: string[];
  match_mode: MatchMode;
  is_enabled: boolean;
};

const key = (ws: string | null) => ["common-replies", ws] as const;

export function useCommonReplies() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listCommonReplies);
  return useQuery({
    queryKey: key(workspaceId),
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }) as Promise<CommonReply[]>,
    enabled: !!workspaceId,
  });
}

function useRefresh() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: key(workspaceId) });
}

export function useSaveCommonReply() {
  const workspaceId = useWorkspaceId();
  const create = useServerFn(createCommonReply);
  const update = useServerFn(updateCommonReply);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: { id: string | null; fields: ReplyFields }) =>
      v.id
        ? (update({
            data: { workspaceId: workspaceId!, replyId: v.id, patch: v.fields },
          }) as Promise<CommonReply>)
        : (create({ data: { workspaceId: workspaceId!, ...v.fields } }) as Promise<CommonReply>),
    onSettled: refresh,
  });
}

export function useToggleCommonReply() {
  const workspaceId = useWorkspaceId();
  const update = useServerFn(updateCommonReply);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: { id: string; is_enabled: boolean }) =>
      update({
        data: { workspaceId: workspaceId!, replyId: v.id, patch: { is_enabled: v.is_enabled } },
      }),
    onSettled: refresh,
  });
}

export function useDeleteCommonReply() {
  const workspaceId = useWorkspaceId();
  const remove = useServerFn(deleteCommonReply);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => remove({ data: { workspaceId: workspaceId!, replyId: id } }),
    onSettled: refresh,
  });
}
