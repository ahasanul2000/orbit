import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Download } from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

import {
  useAiPosts,
  useApproveAiPost,
  useDeleteAiPost,
  useDefaultPages,
  usePostTargets,
  useUnapproveAiPost,
  useUpdateAiPost,
} from "../hooks";
import { targetProblem, type AiPost } from "../types";
import { EditPostDialog } from "./edit-post-dialog";
import { PagePicker } from "./page-picker";
import { downloadName, formatWhen } from "./format";
import { PostChat } from "./post-chat";
import { PostQueue, type QueueActions } from "./post-queue";

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function PostsPage() {
  const { data: posts = [], isLoading } = useAiPosts();
  const { data: targets = [], isLoading: targetsLoading } = usePostTargets();
  const [pageIds, setPageIds] = useDefaultPages(targets);
  // Name the selected Pages that can't post yet, so the fix is obvious.
  const blocked = targets.filter((t) => pageIds.includes(t.page_id) && targetProblem(t));
  const pageWarning =
    blocked.length === 0
      ? null
      : blocked.length === 1
        ? `${blocked[0].page_name ?? "A selected Page"}: ${targetProblem(blocked[0])}`
        : `${blocked.length} of the selected Pages aren't allowed to post yet (${blocked
            .map((t) => t.page_name ?? t.page_id)
            .join(", ")}). Reconnect them in Settings → Integrations and allow posting.`;
  const update = useUpdateAiPost();
  const approve = useApproveAiPost();
  const unapprove = useUnapproveAiPost();
  const remove = useDeleteAiPost();

  const [editing, setEditing] = useState<AiPost | null>(null);
  const [deleting, setDeleting] = useState<AiPost | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function runApprove(post: AiPost, now: boolean) {
    if (now && targets.length === 0) {
      toast.error("Connect a Facebook Page in Settings → Integrations first.");
      return;
    }
    setBusyId(post.id);
    try {
      const result = await approve.mutateAsync({ postId: post.id, now });
      if (!now) {
        toast.success(`Approved — it will go out ${formatWhen(result.scheduled_at).toLowerCase()}`);
        if (targets.length === 0)
          toast.warning("Remember to connect a Facebook Page in Settings before then.");
      } else if (result.status === "posted") {
        toast.success("Posted!");
      } else {
        toast.error(result.error ?? "Publishing failed. See the post for details.");
      }
    } catch (e) {
      toast.error(errorText(e, "Couldn't approve the post"));
    } finally {
      setBusyId(null);
    }
  }

  const actions: QueueActions = {
    edit: setEditing,
    approve: runApprove,
    unapprove: async (post) => {
      setBusyId(post.id);
      try {
        await unapprove.mutateAsync(post.id);
        toast.success("Moved back to draft");
      } catch (e) {
        toast.error(errorText(e, "Couldn't move it back"));
      } finally {
        setBusyId(null);
      }
    },
    remove: setDeleting,
    openImage: setViewing,
  };

  return (
    <PageShell
      title="AI Posts"
      description="Chat with AI to create Facebook and Instagram posts, approve them, and schedule when they go out."
      actions={
        <PagePicker
          targets={targets}
          loading={targetsLoading}
          value={pageIds}
          onChange={setPageIds}
        />
      }
    >
      {pageWarning && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span className="flex-1">{pageWarning}</span>
          <Link
            to="/settings"
            search={{ tab: "integrations" }}
            className="shrink-0 font-medium text-primary hover:underline"
          >
            Open Settings
          </Link>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <PostChat pageIds={pageIds} onOpenImage={setViewing} />
        </div>
        <div className="lg:col-span-3">
          <PostQueue
            posts={posts}
            targets={targets}
            loading={isLoading}
            busyId={busyId}
            actions={actions}
          />
        </div>
      </div>

      <EditPostDialog
        post={editing}
        targets={targets}
        saving={update.isPending || approve.isPending}
        onOpenChange={(open) => !open && setEditing(null)}
        onSave={async (patch, { approve: andApprove }) => {
          if (!editing) return;
          try {
            await update.mutateAsync({ postId: editing.id, patch });
            if (andApprove) {
              const result = await approve.mutateAsync({ postId: editing.id, now: false });
              toast.success(
                `Approved — it will go out ${formatWhen(result.scheduled_at).toLowerCase()}`,
              );
            } else {
              toast.success("Saved as draft");
            }
            setEditing(null);
          } catch (e) {
            toast.error(errorText(e, "Couldn't save the post"));
          }
        }}
      />

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.status === "posted"
                ? "This only removes it from Orbit. The post stays live on Facebook and Instagram."
                : "It will be removed from the queue and won't be published."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return;
                try {
                  await remove.mutateAsync(deleting.id);
                  toast.success("Post deleted");
                } catch (e) {
                  toast.error(errorText(e, "Couldn't delete the post"));
                } finally {
                  setDeleting(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl p-3">
          <DialogTitle className="sr-only">Image preview</DialogTitle>
          {viewing && (
            <div className="space-y-3">
              <img src={viewing} alt="" className="max-h-[75vh] w-full rounded-md object-contain" />
              {!viewing.startsWith("data:") && (
                <div className="flex justify-end">
                  <Button size="sm" variant="outline" className="gap-1.5" asChild>
                    <a href={viewing} download={downloadName(viewing)}>
                      <Download className="h-4 w-4" /> Download
                    </a>
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
