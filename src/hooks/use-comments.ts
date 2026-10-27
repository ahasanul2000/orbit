import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getConnectedSocialAccounts,
  listSocialPosts,
  syncSocialAccountPosts,
  listPostComments,
  sendManualCommentReply,
  sendManualCommentPrivateReply,
  toggleCommentHiddenAction,
  deleteCommentAction,
  editCommentReplyAction,
  getCommentAutomationSettingsAction,
  saveCommentAutomationSettingsAction,
  toggleCommentAutomationAction,
  linkPostProduct,
  autoMatchPosts,
  fetchOlderSocialPosts,
} from "@/lib/comments.functions";

export function useConnectedSocialAccounts(workspaceId?: string) {
  const getAccountsFn = useServerFn(getConnectedSocialAccounts);
  return useQuery({
    queryKey: ["social-accounts", workspaceId],
    queryFn: () => getAccountsFn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useSocialPosts(opts: {
  workspaceId?: string;
  integrationId?: string | null;
  search?: string;
  limit?: number;
}) {
  const listPostsFn = useServerFn(listSocialPosts);
  return useQuery({
    queryKey: ["social-posts", opts.workspaceId, opts.integrationId, opts.search, opts.limit],
    queryFn: () =>
      listPostsFn({
        data: {
          workspaceId: opts.workspaceId!,
          integrationId: opts.integrationId || null,
          search: opts.search || undefined,
          limit: opts.limit ?? 20,
        },
      }),
    enabled: !!opts.workspaceId,
  });
}

export function usePostComments(postId: string | null) {
  const listCommentsFn = useServerFn(listPostComments);
  return useQuery({
    queryKey: ["social-comments", postId],
    queryFn: () => listCommentsFn({ data: { postId: postId! } }),
    enabled: !!postId,
    refetchInterval: 10000, // auto poll comments every 10 seconds while viewing
  });
}

export function useSyncSocialPosts() {
  const queryClient = useQueryClient();
  const syncFn = useServerFn(syncSocialAccountPosts);

  return useMutation({
    mutationFn: (data: {
      workspaceId: string;
      integrationId?: string | null;
      silent?: boolean;
    }) =>
      syncFn({
        data: {
          workspaceId: data.workspaceId,
          integrationId: data.integrationId,
        },
      }).then((res) => ({ ...res, silent: data.silent })),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["social-posts"] });
      queryClient.invalidateQueries({ queryKey: ["social-comments"] });
      if (res.errors && res.errors.length > 0) {
        toast.warning(res.errors[0]);
      } else if (!res.silent) {
        toast.success(
          `Synced successfully! (${res.postsSynced} posts, ${res.commentsSynced} comments)`,
        );
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to sync posts from Meta");
    },
  });
}

export function useSendCommentReply() {
  const queryClient = useQueryClient();
  const replyFn = useServerFn(sendManualCommentReply);

  return useMutation({
    mutationFn: (data: { commentId: string; message: string; postId: string }) =>
      replyFn({ data: { commentId: data.commentId, message: data.message } }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["social-comments", vars.postId] });
      queryClient.invalidateQueries({ queryKey: ["social-posts"] });
      toast.success("Reply published successfully");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to post reply");
    },
  });
}

export function useSendCommentPrivateReply() {
  const queryClient = useQueryClient();
  const privateReplyFn = useServerFn(sendManualCommentPrivateReply);

  return useMutation({
    mutationFn: (data: { commentId: string; message: string; postId: string }) =>
      privateReplyFn({ data: { commentId: data.commentId, message: data.message } }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["social-comments", vars.postId] });
      toast.success("Private message (DM) sent to customer inbox");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to send private DM");
    },
  });
}

export function useToggleCommentHidden() {
  const queryClient = useQueryClient();
  const toggleFn = useServerFn(toggleCommentHiddenAction);

  return useMutation({
    mutationFn: (data: { commentId: string; hide: boolean; postId: string }) =>
      toggleFn({ data: { commentId: data.commentId, hide: data.hide } }),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["social-comments", vars.postId] });
      toast.success(res.is_hidden ? "Comment hidden from public" : "Comment unhidden");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update comment visibility");
    },
  });
}

export function useDeleteComment() {
  const queryClient = useQueryClient();
  const deleteFn = useServerFn(deleteCommentAction);

  return useMutation({
    mutationFn: (data: { commentId: string; postId: string }) =>
      deleteFn({ data: { commentId: data.commentId } }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["social-comments", vars.postId] });
      queryClient.invalidateQueries({ queryKey: ["social-posts"] });
      toast.success("Comment deleted");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete comment");
    },
  });
}

export function useEditComment() {
  const queryClient = useQueryClient();
  const editFn = useServerFn(editCommentReplyAction);

  return useMutation({
    mutationFn: (data: { commentId: string; message: string; postId: string }) =>
      editFn({ data: { commentId: data.commentId, message: data.message } }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["social-comments", vars.postId] });
      toast.success("Comment updated successfully");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to edit comment");
    },
  });
}

export function useCommentAutomationSettings(integrationId: string | null) {
  const getSettingsFn = useServerFn(getCommentAutomationSettingsAction);
  return useQuery({
    queryKey: ["comment-automation-settings", integrationId],
    queryFn: () => getSettingsFn({ data: { integrationId: integrationId! } }),
    enabled: !!integrationId,
  });
}

export function useSaveCommentAutomationSettings() {
  const queryClient = useQueryClient();
  const saveFn = useServerFn(saveCommentAutomationSettingsAction);

  return useMutation({
    mutationFn: (data: {
      workspaceId: string;
      integrationId: string;
      isEnabled: boolean;
      mode: "public_thread" | "private_dm";
      model?: string | null;
      agentId?: string | null;
      customInstructions: string;
      publicDmNotice: string;
      sendPublicDmNotice: boolean;
      delaySeconds: number;
    }) => saveFn({ data }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: ["comment-automation-settings", vars.integrationId],
      });
      toast.success("Comment automation settings saved");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save settings");
    },
  });
}

export function useToggleCommentAutomation() {
  const queryClient = useQueryClient();
  const toggleFn = useServerFn(toggleCommentAutomationAction);

  return useMutation({
    mutationFn: (data: {
      workspaceId: string;
      integrationId: string;
      isEnabled: boolean;
      agentId?: string | null;
    }) => toggleFn({ data }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: ["comment-automation-settings", vars.integrationId],
      });
      toast.success(
        vars.isEnabled
          ? "Comment automation enabled for this page"
          : "Comment automation disabled for this page",
      );
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update comment automation");
    },
  });
}

export function useLinkPostProduct() {
  const queryClient = useQueryClient();
  const linkFn = useServerFn(linkPostProduct);

  return useMutation({
    mutationFn: (data: { workspaceId: string; postId: string; productId: string | null }) =>
      linkFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["social-posts"] });
      toast.success("Post product link updated");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to link product to post");
    },
  });
}

export function useAutoMatchPosts() {
  const queryClient = useQueryClient();
  const autoMatchFn = useServerFn(autoMatchPosts);

  return useMutation({
    mutationFn: (data: { workspaceId: string; integrationId?: string }) =>
      autoMatchFn({ data }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["social-posts"] });
      toast.success(`AI matching complete! (${res?.matchedCount ?? 0} posts matched)`);
    },
    onError: (err: any) => {
      toast.error(err?.message || "AI auto-match failed");
    },
  });
}

export function useFetchOlderPosts() {
  const queryClient = useQueryClient();
  const fetchOlderFn = useServerFn(fetchOlderSocialPosts);

  return useMutation({
    mutationFn: (data: { workspaceId: string; integrationId?: string | null }) =>
      fetchOlderFn({ data }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["social-posts"] });
      queryClient.invalidateQueries({ queryKey: ["social-comments"] });
      if (res.errors && res.errors.length > 0) {
        toast.warning(res.errors[0]);
      } else if (res.postsSynced > 0) {
        toast.success(`পূর্বের ${res.postsSynced}টি পোষ্ট লোড হয়েছে`);
      } else {
        toast.info("মেটাতে আর কোনো পূর্বের পোষ্ট পাওয়া যায়নি");
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to fetch older posts");
    },
  });
}


