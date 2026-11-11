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
      toast.success("চ্যানেল সেটিংস সফলভাবে আপডেট করা হয়েছে");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "চ্যানেল সেটিংস আপডেট করতে সমস্যা হয়েছে");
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
      toast.success("ইউটিউব চ্যানেল সফলভাবে ডিসকানেক্ট করা হয়েছে");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "চ্যানেল ডিসকানেক্ট করতে সমস্যা হয়েছে");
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
      toast.success("কমন রিপ্লাই সফলভাবে সংরক্ষণ করা হয়েছে");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "কমন রিপ্লাই সংরক্ষণ করতে সমস্যা হয়েছে");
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
      toast.success("কমন রিপ্লাই ডিলিট করা হয়েছে");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "কমন রিপ্লাই ডিলিট করতে সমস্যা হয়েছে");
    },
  });
}

export function useYoutubeComments(params: {
  workspaceId?: string;
  channelId?: string;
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
          search: params.search,
          status: params.status,
          page: params.page,
          pageSize: params.pageSize,
        },
      }),
    enabled: !!params.workspaceId,
  });
}

export function useSyncYoutubeComments() {
  const syncFn = useServerFn(syncYoutubeCommentsFn);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: { workspaceId: string; channelId: string }) =>
      syncFn({ data: variables }),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["youtube-comments", variables.workspaceId] });
      queryClient.invalidateQueries({ queryKey: ["youtube-channels", variables.workspaceId] });
      toast.success(
        `সিঙ্ক সম্পন্ন হয়েছে: ${data.syncedCount} টি কমেন্ট চেক করা হয়েছে (${data.repliedCount} টি অটো-রিপ্লাই পাঠানো হয়েছে)`
      );
    },
    onError: (err: Error) => {
      toast.error(err?.message || "ইউটিউব কমেন্ট সিঙ্ক করতে সমস্যা হয়েছে");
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
      toast.success("রিপ্লাই সফলভাবে পাঠানো হয়েছে");
    },
    onError: (err: Error) => {
      toast.error(err?.message || "রিপ্লাই পাঠাতে সমস্যা হয়েছে");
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
      toast.error(err?.message || "ইউটিউব কানেক্ট লিংক তৈরি করতে সমস্যা হয়েছে");
    },
  });
}

