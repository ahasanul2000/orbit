import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  listYoutubeChannelsFn,
  updateYoutubeChannelSettingsFn,
  disconnectYoutubeChannelFn,
  listYoutubeCommonRepliesFn,
  saveYoutubeCommonReplyFn,
  deleteYoutubeCommonReplyFn,
  listYoutubeChannelVideosFn,
  listYoutubeCommentsFn,
  syncYoutubeCommentsFn,
  sendManualYoutubeReplyFn,
  getYoutubeConnectUrlFn,
} from "./youtube.functions";
import type { ChannelPersona, ReplyMode } from "./types";

export function useYoutubeChannels(workspaceId?: string) {
  const fetchFn = useServerFn(listYoutubeChannelsFn);
  return useQuery({
    queryKey: ["youtube-channels", workspaceId],
    queryFn: () => fetchFn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useUpdateYoutubeChannelSettings() {
  const updateFn = useServerFn(updateYoutubeChannelSettingsFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: {
      workspaceId: string;
      channelId: string;
      channel_type?: ChannelPersona;
      ai_instructions?: string;
      auto_reply_enabled?: boolean;
      auto_like_enabled?: boolean;
      reply_mode?: ReplyMode;
      delay_seconds?: number;
    }) => updateFn({ data: variables }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-channels", variables.workspaceId] });
      toast.success("Channel settings updated successfully");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to update channel settings");
    },
  });
}

export function useDisconnectYoutubeChannel() {
  const disconnectFn = useServerFn(disconnectYoutubeChannelFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: { workspaceId: string; channelId: string }) =>
      disconnectFn({ data: variables }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-channels", variables.workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["youtube-comments", variables.workspaceId] });
      toast.success("YouTube channel disconnected successfully");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to disconnect YouTube channel");
    },
  });
}

export function useYoutubeCommonReplies(workspaceId?: string, channelId?: string | null) {
  const fetchFn = useServerFn(listYoutubeCommonRepliesFn);
  return useQuery({
    queryKey: ["youtube-common-replies", workspaceId, channelId],
    queryFn: () => fetchFn({ data: { workspaceId: workspaceId!, channelId } }),
    enabled: !!workspaceId,
  });
}

export function useSaveYoutubeCommonReply() {
  const saveFn = useServerFn(saveYoutubeCommonReplyFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: {
      id?: string;
      workspaceId: string;
      channelId?: string | null;
      title: string;
      keywords: string[];
      reply_text: string;
      match_mode?: "short_message" | "anywhere";
      is_enabled?: boolean;
    }) => saveFn({ data: variables }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-common-replies", variables.workspaceId] });
      toast.success("Common reply saved successfully");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to save common reply");
    },
  });
}

export function useDeleteYoutubeCommonReply() {
  const deleteFn = useServerFn(deleteYoutubeCommonReplyFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: { workspaceId: string; replyId: string }) =>
      deleteFn({ data: variables }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-common-replies", variables.workspaceId] });
      toast.success("Common reply deleted successfully");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to delete common reply");
    },
  });
}

export function useYoutubeChannelVideos(workspaceId?: string, channelId?: string, pageToken?: string) {
  const fetchFn = useServerFn(listYoutubeChannelVideosFn);
  return useQuery({
    queryKey: ["youtube-channel-videos", workspaceId, channelId, pageToken],
    queryFn: () =>
      fetchFn({
        data: {
          workspaceId: workspaceId!,
          channelId: channelId!,
          pageToken,
        },
      }),
    enabled: !!workspaceId && !!channelId,
    staleTime: 10_000,
    refetchInterval: !pageToken ? 15_000 : false,
  });
}

export function useYoutubeComments(params: {
  workspaceId?: string;
  channelId?: string;
  videoId?: string;
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  const fetchFn = useServerFn(listYoutubeCommentsFn);
  return useQuery({
    queryKey: [
      "youtube-comments",
      params.workspaceId,
      params.channelId,
      params.videoId,
      params.search,
      params.status,
      params.page,
      params.pageSize,
    ],
    queryFn: () =>
      fetchFn({
        data: {
          workspaceId: params.workspaceId!,
          channelId: params.channelId,
          videoId: params.videoId,
          search: params.search,
          status: params.status,
          page: params.page,
          pageSize: params.pageSize,
        },
      }),
    enabled: !!params.workspaceId,
    refetchInterval: 10_000,
  });
}

export function useSyncYoutubeComments() {
  const syncFn = useServerFn(syncYoutubeCommentsFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: { workspaceId: string; channelId: string; videoId?: string; silent?: boolean }) =>
      syncFn({ data: variables }),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-comments", variables.workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["youtube-channel-videos", variables.workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["youtube-channels", variables.workspaceId] });
      if (!variables.silent) {
        toast.success(
          `Sync completed: ${data.syncedCount} comments checked (${data.repliedCount} auto-replies sent)`
        );
      }
    },
    onError: (err: Error, variables) => {
      if (!variables?.silent) {
        toast.error(err?.message || "Failed to sync YouTube comments");
      }
    },
  });
}

export function useSendManualYoutubeReply() {
  const sendFn = useServerFn(sendManualYoutubeReplyFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: {
      workspaceId: string;
      channelId: string;
      commentId: string;
      threadId: string;
      replyText: string;
    }) => sendFn({ data: variables }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-comments", variables.workspaceId] });
      toast.success("Reply sent successfully");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to send reply");
    },
  });
}

export function useConnectYoutubeChannel() {
  const getUrlFn = useServerFn(getYoutubeConnectUrlFn);

  return useMutation({
    mutationFn: (variables: { workspaceId: string; redirectPath?: string }) =>
      getUrlFn({ data: variables }),
    onSuccess: (data) => {
      if (data?.authUrl) {
        window.location.href = data.authUrl;
      }
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to generate YouTube authorization URL");
    },
  });
}
