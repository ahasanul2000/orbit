import { useEffect, useState } from "react";
import { Download } from "lucide-react";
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
  usePostAccounts,
  useUnapproveAiPost,
  useUpdateAiPost,
} from "../hooks";
import type { AiPost } from "../types";
import { AccountsBar } from "./accounts-bar";
import { EditPostDialog } from "./edit-post-dialog";
import { downloadName, formatWhen } from "./format";
import { PostChat } from "./post-chat";
import { PostQueue, type QueueActions } from "./post-queue";

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function PostsPage() {
  const { data: posts = [], isLoading } = useAiPosts();
  const { data: accounts = [] } = usePostAccounts();
  const update = useUpdateAiPost();
  const approve = useApproveAiPost();
  const unapprove = useUnapproveAiPost();
  const remove = useDeleteAiPost();

  const [editing, setEditing] = useState<AiPost | null>(null);
  const [deleting, setDeleting] = useState<AiPost | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Back from "Connect Facebook Page".
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "1") {
      toast.success("Facebook Page connected — you can publish now");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  async function runApprove(post: AiPost, now: boolean) {
    if (now && accounts.length === 0) {
      toast.error("Connect a Facebook Page first (top right).");
      return;
    }
    setBusyId(post.id);
    try {
      const result = await approve.mutateAsync({ postId: post.id, now });
      if (!now) {
        toast.success(`Approved — it will go out ${formatWhen(result.scheduled_at).toLowerCase()}`);
        if (accounts.length === 0)
          toast.warning("Remember to connect a Facebook Page before then.");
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
      actions={<AccountsBar />}
    >
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <PostChat onOpenImage={setViewing} />
        </div>
        <div className="lg:col-span-3">
          <PostQueue posts={posts} loading={isLoading} busyId={busyId} actions={actions} />
        </div>
      </div>

      <EditPostDialog
        post={editing}
        accounts={accounts}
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
