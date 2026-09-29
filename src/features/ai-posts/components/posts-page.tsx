import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Download, ListTodo, MessageSquarePlus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  const [tab, setTab] = useState<"create" | "queue">("create");
  const [newChatRequest, setNewChatRequest] = useState(0);
  const [chatStatus, setChatStatus] = useState({ empty: true, busy: false });
  // Hidden for this browser session only, and only for this exact warning:
  // a new problem shows again.
  const [warningHidden, setWarningHidden] = useState(false);
  useEffect(() => {
    try {
      setWarningHidden(sessionStorage.getItem("orbit:ai-posts:warning") === pageWarning);
    } catch {
      setWarningHidden(false);
    }
  }, [pageWarning]);
  const hideWarning = () => {
    setWarningHidden(true);
    try {
      if (pageWarning) sessionStorage.setItem("orbit:ai-posts:warning", pageWarning);
    } catch {
      // storage blocked: hidden until reload
    }
  };
  // What still needs a person: drafts to approve and failures to retry.
  const needsAttention = posts.filter((p) => p.status === "draft" || p.status === "failed").length;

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
    // No PageShell here: its header takes several lines, and this page needs
    // the height for the chat. Same width and side padding as other pages.
    <div className="mx-auto w-full max-w-[1400px] px-4 py-3 sm:px-6 lg:px-8 lg:py-4">
      <Tabs value={tab} onValueChange={(v) => setTab(v as "create" | "queue")}>
        {/* One row: title, the two tabs, New chat, and the Page picker. */}
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1
            className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
            title="Create Facebook and Instagram posts with AI, then approve and schedule them."
          >
            AI Posts
          </h1>
          <TabsList>
            <TabsTrigger value="create" className="gap-1.5">
              <Sparkles className="h-4 w-4" /> Create with AI
            </TabsTrigger>
            <TabsTrigger value="queue" className="gap-1.5">
              <ListTodo className="h-4 w-4" /> Post queue
              {needsAttention > 0 && (
                <span
                  className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums text-primary"
                  title={`${needsAttention} waiting for approval or a retry`}
                >
                  {needsAttention}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
          {tab === "create" && (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 px-2 text-xs sm:px-3"
              aria-label="New chat"
              onClick={() => setNewChatRequest((n) => n + 1)}
              disabled={chatStatus.empty || chatStatus.busy}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New chat</span>
            </Button>
          )}
          <div className="w-full sm:ml-auto sm:w-auto">
            <PagePicker
              className="w-full sm:w-64"
              targets={targets}
              loading={targetsLoading}
              value={pageIds}
              onChange={setPageIds}
            />
          </div>
        </div>

        {pageWarning && !warningHidden && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
            <span className="min-w-0 flex-1 truncate" title={pageWarning}>
              {pageWarning}
            </span>
            <Link
              to="/settings"
              search={{ tab: "integrations" }}
              className="shrink-0 font-medium text-primary hover:underline"
            >
              Open Settings
            </Link>
            <button
              type="button"
              onClick={hideWarning}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-warning/20 hover:text-foreground"
              aria-label="Hide this warning"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Kept mounted while hidden, so switching tabs never loses the chat. */}
        <TabsContent value="create" forceMount className="mt-0 data-[state=inactive]:hidden">
          <PostChat
            pageIds={pageIds}
            onOpenImage={setViewing}
            onViewQueue={() => setTab("queue")}
            newChatRequest={newChatRequest}
            onStatusChange={setChatStatus}
          />
        </TabsContent>
        <TabsContent value="queue" className="mt-0">
          <PostQueue
            posts={posts}
            targets={targets}
            loading={isLoading}
            busyId={busyId}
            actions={actions}
          />
        </TabsContent>
      </Tabs>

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
    </div>
  );
}
