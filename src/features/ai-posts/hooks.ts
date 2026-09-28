import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  addDraftToQueue,
  approveAiPost,
  deleteAiPost,
  disconnectPostAccount,
  generatePostImage,
  getLatestPostChat,
  listAiPosts,
  listPostAccounts,
  sendPostChat,
  startPostingConnect,
  unapproveAiPost,
  updateAiPost,
  uploadPostImage,
} from "./ai-posts.functions";
import type { AiPost, ChatMessage, Platform, PostAccount } from "./types";

const keys = {
  posts: (ws: string | null) => ["ai-posts", ws] as const,
  accounts: (ws: string | null) => ["ai-post-accounts", ws] as const,
  chat: (ws: string | null) => ["ai-post-chat", ws] as const,
};

export function useAiPosts() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listAiPosts);
  return useQuery({
    queryKey: keys.posts(workspaceId),
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }) as Promise<AiPost[]>,
    enabled: !!workspaceId,
    // Keeps "Publishing" and "Scheduled" rows honest without a refresh.
    refetchInterval: 30_000,
  });
}

export function usePostAccounts() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listPostAccounts);
  return useQuery({
    queryKey: keys.accounts(workspaceId),
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }) as Promise<PostAccount[]>,
    enabled: !!workspaceId,
  });
}

export function useLatestPostChat() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getLatestPostChat);
  return useQuery({
    queryKey: keys.chat(workspaceId),
    queryFn: () =>
      fn({ data: { workspaceId: workspaceId! } }) as Promise<{
        threadId: string | null;
        messages: ChatMessage[];
      }>,
    enabled: !!workspaceId,
    staleTime: Infinity,
  });
}

export function useSendPostChat() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(sendPostChat);
  return useMutation({
    mutationFn: (input: {
      threadId: string | null;
      message: string;
      imageDataUrl: string | null;
    }) =>
      fn({
        data: {
          workspaceId: workspaceId!,
          ...input,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
      }) as Promise<{ threadId: string; messages: ChatMessage[] }>,
  });
}

export function useAddDraftToQueue() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(addDraftToQueue);
  return useMutation({
    mutationFn: (messageId: string) =>
      fn({ data: { workspaceId: workspaceId!, messageId } }) as Promise<AiPost>,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.posts(workspaceId) }),
  });
}

export type PostPatch = Partial<{
  caption: string;
  image_url: string | null;
  image_prompt: string | null;
  platforms: Platform[];
  scheduled_at: string | null;
  account_id: string | null;
}>;

/** Every queue action refreshes the table the same way. */
function usePostAction<TInput, TResult>(
  call: (workspaceId: string, input: TInput) => Promise<TResult>,
) {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => call(workspaceId!, input),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.posts(workspaceId) }),
  });
}

export function useUpdateAiPost() {
  const fn = useServerFn(updateAiPost);
  return usePostAction((workspaceId, input: { postId: string; patch: PostPatch }) =>
    fn({ data: { workspaceId, ...input } }),
  );
}

export function useApproveAiPost() {
  const fn = useServerFn(approveAiPost);
  return usePostAction(
    (workspaceId, input: { postId: string; now?: boolean }) =>
      fn({
        data: { workspaceId, postId: input.postId, now: input.now ?? false },
      }) as Promise<AiPost>,
  );
}

export function useUnapproveAiPost() {
  const fn = useServerFn(unapproveAiPost);
  return usePostAction((workspaceId, postId: string) => fn({ data: { workspaceId, postId } }));
}

export function useDeleteAiPost() {
  const fn = useServerFn(deleteAiPost);
  return usePostAction((workspaceId, postId: string) => fn({ data: { workspaceId, postId } }));
}

export function useGeneratePostImage() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(generatePostImage);
  return useMutation({
    mutationFn: (prompt: string) =>
      fn({ data: { workspaceId: workspaceId!, prompt } }) as Promise<{ image_url: string }>,
  });
}

export function useUploadPostImage() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(uploadPostImage);
  return useMutation({
    mutationFn: (dataUrl: string) =>
      fn({ data: { workspaceId: workspaceId!, dataUrl } }) as Promise<{ image_url: string }>,
  });
}

export function useStartPostingConnect() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(startPostingConnect);
  return useMutation({
    mutationFn: () => fn({ data: { workspaceId: workspaceId! } }) as Promise<{ url: string }>,
  });
}

export function useDisconnectPostAccount() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(disconnectPostAccount);
  return useMutation({
    mutationFn: (accountId: string) => fn({ data: { workspaceId: workspaceId!, accountId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.accounts(workspaceId) }),
  });
}

/** Reads a picked file as a data URL, refusing anything that isn't a usable
 *  image before it is sent anywhere. */
export function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      reject(new Error("Please choose a PNG, JPG or WebP image."));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("Images must be 8 MB or smaller."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });
}
