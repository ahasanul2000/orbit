import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  addDraftToQueue,
  approveAiPost,
  deleteAiPost,
  generatePostImage,
  getLatestPostChat,
  listAiPosts,
  listPostTargets,
  sendPostChat,
  unapproveAiPost,
  updateAiPost,
  uploadPostImage,
} from "./ai-posts.functions";
import type { AiPost, ChatMessage, Platform, PostTarget } from "./types";

const keys = {
  posts: (ws: string | null) => ["ai-posts", ws] as const,
  targets: (ws: string | null) => ["ai-post-targets", ws] as const,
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

/** Pages connected in Settings → Integrations, with whether each may post. */
export function usePostTargets() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listPostTargets);
  return useQuery({
    queryKey: keys.targets(workspaceId),
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }) as Promise<PostTarget[]>,
    enabled: !!workspaceId,
    // Asks Meta about permissions, so don't repeat it on every focus.
    staleTime: 5 * 60_000,
  });
}

/** The Page new posts go to, remembered per workspace in this browser. Falls
 *  back to the first connected Page when nothing (or a removed Page) is saved. */
export function useDefaultPage(targets: PostTarget[]) {
  const workspaceId = useWorkspaceId();
  const storageKey = `orbit:ai-posts:page:${workspaceId}`;
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    try {
      setSaved(localStorage.getItem(storageKey));
    } catch {
      setSaved(null);
    }
  }, [storageKey]);

  const choose = useCallback(
    (pageId: string) => {
      setSaved(pageId);
      try {
        localStorage.setItem(storageKey, pageId);
      } catch {
        // Private mode: the choice lasts until the page reloads.
      }
    },
    [storageKey],
  );

  const pageId = targets.some((t) => t.page_id === saved) ? saved : (targets[0]?.page_id ?? null);
  return [pageId, choose] as const;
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
    mutationFn: (input: { messageId: string; pageId: string | null }) =>
      fn({ data: { workspaceId: workspaceId!, ...input } }) as Promise<AiPost>,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.posts(workspaceId) }),
  });
}

export type PostPatch = Partial<{
  caption: string;
  image_url: string | null;
  image_prompt: string | null;
  platforms: Platform[];
  scheduled_at: string | null;
  page_id: string | null;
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
