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
  getPostAnalytics,
  listAiPosts,
  listPostTargets,
  sendPostChat,
  unapproveAiPost,
  updateAiPost,
  uploadPostImage,
} from "./ai-posts.functions";
import type { PostAnalytics } from "./analytics";
import type { AiPost, ChatMessage, Platform, PostTarget } from "./types";

const keys = {
  posts: (ws: string | null) => ["ai-posts", ws] as const,
  targets: (ws: string | null) => ["ai-post-targets", ws] as const,
  chat: (ws: string | null) => ["ai-post-chat", ws] as const,
  analytics: (ws: string | null, pageIds: string[]) => ["ai-post-analytics", ws, pageIds] as const,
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

/** [POST-ANALYTICS · Ahasanul] Numbers for the Analytics tab. Each load asks
 *  Meta about every post, so it only runs while the tab is open and is kept
 *  for a few minutes; Refresh asks again. */
export function usePostAnalytics(pageIds: string[], enabled: boolean) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getPostAnalytics);
  return useQuery({
    queryKey: keys.analytics(workspaceId, pageIds),
    queryFn: () => fn({ data: { workspaceId: workspaceId!, pageIds } }) as Promise<PostAnalytics>,
    enabled: !!workspaceId && enabled,
    staleTime: 5 * 60_000,
  });
}

/** The Pages new posts go to, remembered per workspace in this browser.
 *  Pages that are no longer connected are dropped; when none are left, the
 *  first connected Page is used. */
export function useDefaultPages(targets: PostTarget[]) {
  const workspaceId = useWorkspaceId();
  const storageKey = `orbit:ai-posts:pages:${workspaceId}`;
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      setSaved(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
    } catch {
      setSaved([]);
    }
  }, [storageKey]);

  const choose = useCallback(
    (pageIds: string[]) => {
      setSaved(pageIds);
      try {
        localStorage.setItem(storageKey, JSON.stringify(pageIds));
      } catch {
        // Private mode: the choice lasts until the page reloads.
      }
    },
    [storageKey],
  );

  const connected = saved.filter((id) => targets.some((t) => t.page_id === id));
  const pageIds = connected.length ? connected : targets[0] ? [targets[0].page_id] : [];
  return [pageIds, choose] as const;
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
    mutationFn: (input: { messageId: string; pageIds: string[] }) =>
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
  page_ids: string[];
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
