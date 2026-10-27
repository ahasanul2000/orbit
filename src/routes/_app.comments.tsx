import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo, useEffect, useRef } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import {
  MessageSquare,
  RefreshCw,
  Search,
  ExternalLink,
  Eye,
  EyeOff,
  Trash2,
  Send,
  CornerDownRight,
  Bot,
  Mail,
  ShieldAlert,
  Loader2,
  Facebook,
  Instagram,
  Filter,
  Pencil,
  Package,
  Sparkles,
} from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOrbit } from "@/lib/orbit-context";
import {
  useConnectedSocialAccounts,
  useSocialPosts,
  usePostComments,
  useSyncSocialPosts,
  useSendCommentReply,
  useSendCommentPrivateReply,
  useToggleCommentHidden,
  useDeleteComment,
  useEditComment,
  useLinkPostProduct,
  useAutoMatchPosts,
  useFetchOlderPosts,
} from "@/hooks/use-comments";
import { useCatalogItems } from "@/hooks/use-inventory";

export const Route = createFileRoute("/_app/comments")({
  head: () => ({ meta: [{ title: "Comments & Post Management — Orbit" }] }),
  component: CommentsPage,
});

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function CommentsPage() {
  const { workspace } = useOrbit();
  const workspaceId = workspace?.id;

  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedPostIds, setHighlightedPostIds] = useState<Set<string>>(new Set());

  // Listen for real-time comment arrivals to highlight posts
  useEffect(() => {
    const handleCommentReceived = (e: Event) => {
      const customEvent = e as CustomEvent;
      const postId = customEvent.detail?.postId;
      const isFromPage = customEvent.detail?.isFromPage;
      if (postId && !isFromPage) {
        setHighlightedPostIds((prev) => {
          const next = new Set(prev);
          next.add(postId);
          return next;
        });
      }
    };

    window.addEventListener("orbit:comment-received", handleCommentReceived);
    return () => window.removeEventListener("orbit:comment-received", handleCommentReceived);
  }, []);

  // Queries & Mutations
  const accountsQuery = useConnectedSocialAccounts(workspaceId);
  const accounts = accountsQuery.data || [];

  const [displayLimit, setDisplayLimit] = useState<number>(20);
  const filterIntegrationId = selectedAccountId === "all" ? null : selectedAccountId;
  const postsQuery = useSocialPosts({
    workspaceId,
    integrationId: filterIntegrationId,
    search: searchQuery,
    limit: displayLimit,
  });
  const posts = postsQuery.data || [];

  // Auto-select first post if none selected
  const activePostId = selectedPostId || posts[0]?.id || null;
  const selectedPost = useMemo(() => posts.find((p) => p.id === activePostId), [posts, activePostId]);

  const commentsQuery = usePostComments(activePostId);
  const comments = commentsQuery.data || [];

  const syncMutation = useSyncSocialPosts();
  const fetchOlderMutation = useFetchOlderPosts();
  const linkProductMutation = useLinkPostProduct();
  const autoMatchMutation = useAutoMatchPosts();
  const { data: catalogItems = [] } = useCatalogItems({ status: "active" });

  function handleSync(targetIntegrationId = filterIntegrationId, isManual = true) {
    if (!workspaceId) return;
    syncMutation.mutate({
      workspaceId,
      integrationId: targetIntegrationId,
      silent: !isManual,
    });
  }

  // Auto Sync Posts when a page is selected or changed
  const lastSyncedAccountId = useRef<string | null>(null);
  useEffect(() => {
    if (!workspaceId || accounts.length === 0) return;
    if (lastSyncedAccountId.current !== selectedAccountId) {
      lastSyncedAccountId.current = selectedAccountId;
      handleSync(filterIntegrationId, false);
    }
  }, [workspaceId, selectedAccountId, accounts.length]);

  const handleAccountChange = (val: string) => {
    setSelectedAccountId(val);
    setDisplayLimit(20);
  };

  return (
    <PageShell
      title="Comments"
      description="Manage customer comments, reply manually, and configure automated AI responses for Facebook Pages and Instagram accounts."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 0 && (
            <Select value={selectedAccountId} onValueChange={handleAccountChange}>
              <SelectTrigger className="h-8 w-[190px] text-xs">
                <SelectValue placeholder="All Accounts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  All Accounts ({accounts.length})
                </SelectItem>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id} className="text-xs">
                    {acc.provider === "messenger" ? "FB: " : "IG: "}
                    {acc.display_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSync(filterIntegrationId, true)}
            disabled={syncMutation.isPending || !workspaceId || accounts.length === 0}
            className="h-8 text-xs"
            title="Sync posts and latest comments from Facebook / Instagram"
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${syncMutation.isPending ? "animate-spin" : ""}`}
            />
            {syncMutation.isPending ? "Syncing..." : "Sync Posts"}
          </Button>

          <Button asChild size="sm" variant="outline" className="h-8 text-xs">
            <Link to="/ai">
              <Bot className="mr-1.5 h-3.5 w-3.5" />
              Configure AI Agents
            </Link>
          </Button>
        </div>
      }
    >
      {/* If no accounts connected */}
      {accountsQuery.isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : accounts.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MessageSquare className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">No Social Accounts Connected</h2>
          <p className="mt-1.5 max-w-md text-xs text-muted-foreground">
            Connect your Facebook Page or Instagram Business account to monitor comments, reply to customers, and enable AI comment automation.
          </p>
          <Button asChild size="sm" className="mt-5 text-xs">
            <Link to="/settings">Connect Facebook & Instagram</Link>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Posts List */}
          <div className="space-y-4 lg:col-span-5 xl:col-span-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search posts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>

            {postsQuery.isLoading ? (
              <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : posts.length === 0 ? (
              <Card className="p-6 text-center">
                <p className="text-xs text-muted-foreground">No posts found.</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleSync(filterIntegrationId, true)}
                  disabled={syncMutation.isPending || !workspaceId}
                  className="mt-3 h-7 text-xs"
                >
                  <RefreshCw
                    className={`mr-1.5 h-3 w-3 ${syncMutation.isPending ? "animate-spin" : ""}`}
                  />
                  {syncMutation.isPending ? "Syncing..." : "Sync from Facebook / Instagram"}
                </Button>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {posts.map((post) => {
                  const isSelected = post.id === activePostId;
                  const isHighlighted = highlightedPostIds.has(post.id);
                  const isFb = post.platform === "facebook";

                  return (
                    <Card
                      key={post.id}
                      onClick={() => {
                        setSelectedPostId(post.id);
                        if (isHighlighted) {
                          setHighlightedPostIds((prev) => {
                            const next = new Set(prev);
                            next.delete(post.id);
                            return next;
                          });
                        }
                      }}
                      className={`cursor-pointer overflow-hidden p-3.5 transition-all duration-200 ${
                        isHighlighted
                          ? "border-amber-500 bg-amber-500/10 shadow-md ring-2 ring-amber-500/60 dark:border-amber-400 dark:bg-amber-950/30"
                          : isSelected
                          ? "border-primary bg-primary/5 shadow-soft ring-1 ring-primary/40"
                          : "border-border bg-card hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {post.media_url ? (
                          <img
                            src={post.media_url}
                            alt=""
                            className="h-14 w-14 shrink-0 rounded-md object-cover border border-border/50"
                          />
                        ) : (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                            {isFb ? (
                              <Facebook className="h-5 w-5 text-blue-500" />
                            ) : (
                              <Instagram className="h-5 w-5 text-pink-500" />
                            )}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className={`text-[9px] px-1.5 py-0 ${
                                  isFb
                                    ? "border-blue-500/40 text-blue-600 dark:text-blue-400"
                                    : "border-pink-500/40 text-pink-600 dark:text-pink-400"
                                }`}
                              >
                                {isFb ? "Facebook" : "Instagram"}
                              </Badge>
                              {isHighlighted && (
                                <Badge className="bg-amber-500 hover:bg-amber-500 text-white text-[9px] px-1.5 py-0 font-semibold animate-pulse shadow-sm">
                                  New Comment
                                </Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              {post.posted_at
                                ? formatDistanceToNowStrict(new Date(post.posted_at), {
                                    addSuffix: true,
                                  })
                                : ""}
                            </span>
                          </div>

                          <p className="line-clamp-2 text-xs font-medium text-foreground">
                            {post.caption?.trim() ||
                              (post.media_url ? "Photo Post" : isFb ? "Facebook Post" : "Instagram Post")}
                          </p>

                          {post.linked_product_name && (
                            <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium truncate">
                              <Package className="h-3 w-3 shrink-0" />
                              <span className="truncate">{post.linked_product_name}</span>
                              {post.linked_product_price && (
                                <span className="shrink-0 text-muted-foreground text-[10px]">
                                  ({post.linked_product_currency || "BDT"} {post.linked_product_price})
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <MessageSquare className="h-3 w-3" />
                              {post.local_comments_count ?? post.comments_count ?? 0} comments
                            </span>
                            {Number(post.ai_replied_count) > 0 && (
                              <span className="flex items-center gap-0.5 text-primary">
                                <Bot className="h-3 w-3" />
                                {post.ai_replied_count} AI
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}

                {/* See More Posts Button */}
                <div className="pt-2 pb-1 text-center">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs h-8.5 border-dashed border-border/80 hover:border-primary/60 hover:bg-primary/5 transition-all flex items-center justify-center gap-1.5"
                    disabled={fetchOlderMutation.isPending || !workspaceId}
                    onClick={async () => {
                      if (!workspaceId) return;
                      await fetchOlderMutation.mutateAsync({
                        workspaceId,
                        integrationId: filterIntegrationId,
                      });
                      setDisplayLimit((prev) => prev + 20);
                    }}
                  >
                    {fetchOlderMutation.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        <span>পূর্বের ২০টি পোষ্ট আনা হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>See more (পূর্বের আরো ২০টি পোষ্ট আনুন)</span>
                      </>
                    )}
                  </Button>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    বর্তমানে {posts.length}টি পোষ্ট প্রদর্শিত হচ্ছে (মেটা পেজ থেকে ২০টি করে লোড হবে)
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Selected Post & Comments Stream */}
          <div className="lg:col-span-7 xl:col-span-8">
            {selectedPost ? (
              <Card className="flex flex-col rounded-xl border border-border bg-card p-5">
                {/* Post Summary Header */}
                <div className="flex items-start justify-between border-b border-border pb-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {selectedPost.account_name || "Social Post"}
                      </span>
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {selectedPost.platform}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                      {selectedPost.caption?.trim() ||
                        (selectedPost.media_url
                          ? "Photo Post"
                          : selectedPost.platform === "facebook"
                          ? "Facebook Post"
                          : "Instagram Post")}
                    </p>
                  </div>

                  {selectedPost.permalink && (
                    <Button
                      size="sm"
                      variant="ghost"
                      asChild
                      className="h-7 shrink-0 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <a href={selectedPost.permalink} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1 h-3.5 w-3.5" />
                        View on {selectedPost.platform === "facebook" ? "Facebook" : "Instagram"}
                      </a>
                    </Button>
                  )}
                </div>

                {/* Linked Inventory Product Bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 p-2.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                        selectedPost.linked_product_id
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Package className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground">
                          {selectedPost.linked_product_name
                            ? selectedPost.linked_product_name
                            : "No inventory product linked"}
                        </span>
                        {selectedPost.linked_product_price && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                          >
                            {selectedPost.linked_product_currency || "BDT"} {selectedPost.linked_product_price}
                          </Badge>
                        )}
                        {selectedPost.product_metadata?.matched_by && (
                          <Badge variant="secondary" className="text-[9px] uppercase tracking-wide">
                            {selectedPost.product_metadata.matched_by === "ai" ? "✨ AI Matched" : "👤 Manual Link"}
                          </Badge>
                        )}
                      </div>
                      {selectedPost.product_metadata?.reason && (
                        <p className="text-[11px] text-muted-foreground truncate">
                          {selectedPost.product_metadata.reason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Select
                      value={selectedPost.linked_product_id || "none"}
                      onValueChange={(val) => {
                        if (!workspaceId) return;
                        linkProductMutation.mutate({
                          workspaceId,
                          postId: selectedPost.id,
                          productId: val === "none" ? null : val,
                        });
                      }}
                      disabled={linkProductMutation.isPending}
                    >
                      <SelectTrigger className="h-7 w-[170px] text-xs">
                        <SelectValue placeholder="Link product..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 text-xs">
                        <SelectItem value="none">-- No Product Linked --</SelectItem>
                        {catalogItems.map((item: any) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name} {item.sku ? `(${item.sku})` : ""} - ৳{item.price}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={autoMatchMutation.isPending || !workspaceId}
                      onClick={() => {
                        if (!workspaceId) return;
                        autoMatchMutation.mutate({
                          workspaceId,
                          integrationId: selectedPost.integration_id,
                        });
                      }}
                      title="Re-run AI auto-match for posts in this page"
                    >
                      <Sparkles
                        className={`h-3 w-3 text-amber-500 ${
                          autoMatchMutation.isPending ? "animate-spin" : ""
                        }`}
                      />
                      {autoMatchMutation.isPending ? "Matching..." : "Auto-match"}
                    </Button>
                  </div>
                </div>

                {/* Comments List */}
                <div className="pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Comments ({comments.length})
                    </h3>
                  </div>

                  {commentsQuery.isLoading ? (
                    <div className="flex h-36 items-center justify-center">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : comments.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground">
                      No comments on this post yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {comments.map((comment: any) => (
                        <CommentCard
                          key={comment.id}
                          comment={comment}
                          postId={selectedPost.id}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            ) : (
              <Card className="flex h-64 items-center justify-center text-xs text-muted-foreground">
                Select a post on the left to view its comments.
              </Card>
            )}
          </div>
        </div>
      )}

    </PageShell>
  );
}

function CommentCard({
  comment,
  postId,
  isReply = false,
}: {
  comment: any;
  postId: string;
  isReply?: boolean;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [dmOpen, setDmOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [dmText, setDmText] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Edit comment state (e.g. if AI reply made a mistake)
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(comment.message || "");

  const replyMutation = useSendCommentReply();
  const privateReplyMutation = useSendCommentPrivateReply();
  const toggleHideMutation = useToggleCommentHidden();
  const deleteMutation = useDeleteComment();
  const editMutation = useEditComment();

  async function handleSendReply() {
    if (!replyText.trim()) return;
    await replyMutation.mutateAsync({
      commentId: comment.id,
      message: replyText.trim(),
      postId,
    });
    setReplyText("");
    setReplyOpen(false);
  }

  async function handleSendDm() {
    if (!dmText.trim()) return;
    await privateReplyMutation.mutateAsync({
      commentId: comment.id,
      message: dmText.trim(),
      postId,
    });
    setDmText("");
    setDmOpen(false);
  }

  async function handleToggleHide() {
    await toggleHideMutation.mutateAsync({
      commentId: comment.id,
      hide: !comment.is_hidden,
      postId,
    });
  }

  async function handleDelete() {
    await deleteMutation.mutateAsync({
      commentId: comment.id,
      postId,
    });
    setDeleteConfirmOpen(false);
  }

  async function handleSaveEdit() {
    if (!editText.trim()) return;
    await editMutation.mutateAsync({
      commentId: comment.id,
      message: editText.trim(),
      postId,
    });
    setIsEditing(false);
  }

  return (
    <div
      className={`rounded-lg border transition ${
        comment.is_from_page
          ? "border-primary/20 bg-primary/5"
          : comment.is_hidden
          ? "border-muted bg-muted/40 opacity-70"
          : "border-border/80 bg-card"
      } p-3.5`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Avatar className="h-6 w-6">
            {comment.sender_avatar && (
              <AvatarImage src={comment.sender_avatar} alt={comment.sender_name || "User"} />
            )}
            <AvatarFallback className="text-[10px] bg-secondary text-secondary-foreground">
              {initialsOf(comment.sender_name || "User")}
            </AvatarFallback>
          </Avatar>
          <span className="text-xs font-semibold text-foreground">
            {comment.sender_name || "User"}
          </span>
          {comment.is_from_page && (
            <Badge variant="outline" className="text-[9px] px-1 py-0 border-primary text-primary">
              Page
            </Badge>
          )}
          {comment.is_from_page && (comment.ai_replied || /\bAI\b/i.test(comment.sender_name || "")) && (
            <Badge
              variant="secondary"
              className="flex items-center gap-1 text-[9px] px-1.5 py-0 bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30 font-medium"
            >
              <Bot className="h-2.5 w-2.5 text-violet-600 dark:text-violet-400" />
              AI Replied
            </Badge>
          )}
          {comment.private_reply_sent && (
            <Badge variant="secondary" className="flex items-center gap-1 text-[9px] px-1.5 py-0">
              <Mail className="h-2.5 w-2.5 text-blue-500" /> DM Sent
            </Badge>
          )}
          {comment.is_hidden && (
            <Badge variant="outline" className="text-[9px] px-1 py-0 text-amber-500 border-amber-500/40">
              Hidden
            </Badge>
          )}
        </div>

        <span className="text-[10px] text-muted-foreground">
          {comment.created_at
            ? formatDistanceToNowStrict(new Date(comment.created_at), { addSuffix: true })
            : ""}
        </span>
      </div>

      {/* Message Text or Inline Edit Form */}
      {isEditing ? (
        <div className="mt-2 pl-8 space-y-2">
          <Textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={2}
            className="text-xs resize-none min-h-[55px] bg-background"
            autoFocus
          />
          <div className="flex gap-2 justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => {
                setIsEditing(false);
                setEditText(comment.message);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-primary text-primary-foreground"
              disabled={editMutation.isPending || !editText.trim() || editText === comment.message}
              onClick={handleSaveEdit}
            >
              {editMutation.isPending ? (
                <>
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save"
              )}
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-1.5 text-xs text-foreground leading-relaxed whitespace-pre-wrap pl-8">
          {comment.message}
        </p>
      )}

      {/* Action buttons bar */}
      <div className="mt-2.5 flex items-center gap-2 pl-8 text-xs">
        {!comment.is_from_page ? (
          <>
            <button
              type="button"
              onClick={() => {
                setReplyOpen(!replyOpen);
                setDmOpen(false);
              }}
              className="text-[11px] font-medium text-muted-foreground hover:text-primary transition"
            >
              Reply
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => {
                setDmOpen(!dmOpen);
                setReplyOpen(false);
              }}
              className="text-[11px] font-medium text-muted-foreground hover:text-blue-500 transition"
            >
              Send DM
            </button>
            <span>•</span>
          </>
        ) : (
          comment.platform === "facebook" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(!isEditing);
                  setEditText(comment.message);
                }}
                className="text-[11px] font-medium text-muted-foreground hover:text-primary transition flex items-center gap-1"
              >
                <Pencil className="h-2.5 w-2.5" />
                {isEditing ? "Cancel" : "Edit"}
              </button>
              <span>•</span>
            </>
          )
        )}

        <button
          type="button"
          onClick={handleToggleHide}
          disabled={toggleHideMutation.isPending}
          className="text-[11px] font-medium text-muted-foreground hover:text-amber-500 transition"
        >
          {comment.is_hidden ? "Unhide" : "Hide"}
        </button>

        <span>•</span>
        <button
          type="button"
          onClick={() => setDeleteConfirmOpen(true)}
          className="text-[11px] font-medium text-muted-foreground hover:text-destructive transition"
        >
          Delete
        </button>
      </div>

      {/* Inline Reply Box */}
      {replyOpen && (
        <div className="mt-3 pl-8 space-y-2">
          <div className="flex gap-2">
            <Input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${comment.sender_name}...`}
              className="h-8 text-xs"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendReply();
                }
              }}
            />
            <Button
              size="sm"
              onClick={handleSendReply}
              disabled={replyMutation.isPending || !replyText.trim()}
              className="h-8 px-3 text-xs"
            >
              <Send className="h-3 w-3" />
            </Button>
          </div>
        </div>
      )}

      {/* Inline Direct Message Box */}
      {dmOpen && (
        <div className="mt-3 pl-8 space-y-2">
          <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-2.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
              <Mail className="h-3.5 w-3.5" />
              <span>Send Private Message to {comment.sender_name}'s Inbox</span>
            </div>
            <div className="flex gap-2">
              <Input
                value={dmText}
                onChange={(e) => setDmText(e.target.value)}
                placeholder="Type private message to customer..."
                className="h-8 text-xs"
                autoFocus
              />
              <Button
                size="sm"
                onClick={handleSendDm}
                disabled={privateReplyMutation.isPending || !dmText.trim()}
                className="h-8 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Send className="h-3 w-3" />
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              * Meta allows sending a private reply within 7 days of the comment.
            </p>
          </div>
        </div>
      )}

      {/* Nested Replies */}
      {comment.replies && comment.replies.length > 0 && (
        <div className="mt-3 space-y-2.5 pl-6 border-l-2 border-border/60">
          {comment.replies.map((sub: any) => (
            <CommentCard
              key={sub.id}
              comment={sub}
              postId={postId}
              isReply={true}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm font-semibold">Delete Comment?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              This action will permanently delete this comment from both Orbit and Facebook / Instagram.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="h-8 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
