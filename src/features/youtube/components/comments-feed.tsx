import { useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import {
  MessageSquare,
  Search,
  Bot,
  MessageSquareReply,
  Send,
  User,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Clock,
  CornerDownRight,
  Loader2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type YouTubeChannel } from "../types";
import { useYoutubeComments, useSendManualYoutubeReply } from "../hooks";

export function CommentsFeed({
  workspaceId,
  channels,
  selectedChannelId,
  onSelectChannel,
}: {
  workspaceId: string;
  channels: YouTubeChannel[];
  selectedChannelId?: string;
  onSelectChannel: (id: string | undefined) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [manualReplyText, setManualReplyText] = useState("");

  const { data, isLoading } = useYoutubeComments({
    workspaceId,
    channelId: selectedChannelId,
    search: search.trim() || undefined,
    status: status !== "all" ? status : undefined,
    page,
    pageSize,
  });

  const sendManualReply = useSendManualYoutubeReply();

  const handleSendManual = (channelId: string, commentId: string, threadId: string) => {
    if (!manualReplyText.trim()) return;
    sendManualReply.mutate(
      {
        workspaceId,
        channelId,
        commentId,
        threadId,
        replyText: manualReplyText.trim(),
      },
      {
        onSuccess: () => {
          setActiveReplyId(null);
          setManualReplyText("");
        },
      }
    );
  };

  const logs = data?.logs ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.ceil(totalCount / pageSize);

  const getStatusBadge = (log: (typeof logs)[0]) => {
    if (log.reply_status === "replied") {
      if (log.reply_type === "ai") {
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px] gap-1">
            <Bot className="h-3 w-3" /> AI Replied
          </Badge>
        );
      }
      if (log.reply_type === "common_reply") {
        return (
          <Badge className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 text-[10px] gap-1">
            <MessageSquareReply className="h-3 w-3" /> Common Reply
          </Badge>
        );
      }
      return (
        <Badge className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20 text-[10px] gap-1">
          <CheckCircle2 className="h-3 w-3" /> Manual Reply
        </Badge>
      );
    }
    if (log.reply_status === "skipped") {
      return (
        <Badge variant="outline" className="text-muted-foreground text-[10px]">
          Skipped
        </Badge>
      );
    }
    if (log.reply_status === "failed") {
      return (
        <Badge variant="destructive" className="text-[10px] gap-1">
          <AlertCircle className="h-3 w-3" /> Failed
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-amber-600 dark:text-amber-400 text-[10px] gap-1">
        <Clock className="h-3 w-3" /> Pending
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search comments, viewer name, or video title..."
            className="pl-8 h-8 text-xs bg-background"
          />
        </div>

        <div className="flex items-center gap-2">
          {channels.length > 1 && (
            <Select
              value={selectedChannelId || "all"}
              onValueChange={(val) => {
                onSelectChannel(val === "all" ? undefined : val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 text-xs w-[180px]">
                <SelectValue placeholder="Filter Channel" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  All Channels ({channels.length})
                </SelectItem>
                {channels.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select
            value={status}
            onValueChange={(val) => {
              setStatus(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 text-xs w-[140px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All Comments
              </SelectItem>
              <SelectItem value="replied" className="text-xs">
                Replied
              </SelectItem>
              <SelectItem value="pending" className="text-xs">
                Pending Reply
              </SelectItem>
              <SelectItem value="failed" className="text-xs">
                Failed
              </SelectItem>
              <SelectItem value="skipped" className="text-xs">
                Skipped
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Comments List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center py-12 text-xs text-muted-foreground">Loading comments...</div>
        ) : logs.length === 0 ? (
          <div className="text-center py-12 border border-dashed rounded-xl text-xs text-muted-foreground">
            {search
              ? "No comments found matching your search."
              : "No comments synced yet. Click 'Sync Comments' in the Channels tab to pull recent viewer comments."}
          </div>
        ) : (
          logs.map((log) => {
            const channel = channels.find((c) => c.id === log.channel_id);
            const isReplying = activeReplyId === log.id;
            const timeAgo = (() => {
              try {
                return formatDistanceToNowStrict(new Date(log.comment_published_at), { addSuffix: true });
              } catch {
                return "recently";
              }
            })();

            return (
              <Card key={log.id} className="border border-border/70 shadow-none hover:border-border transition-colors">
                <CardContent className="p-4 space-y-3">
                  {/* Top Bar: Channel & Video Info + Status */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground truncate">
                      {log.video_thumbnail && (
                        <img
                          src={log.video_thumbnail}
                          alt=""
                          className="h-5 w-9 rounded object-cover border border-border/50 shrink-0"
                        />
                      )}
                      {channel && (
                        <span className="font-semibold text-foreground truncate">{channel.title}</span>
                      )}
                      {log.video_title && (
                        <>
                          <span>•</span>
                          <span className="truncate max-w-[280px]" title={log.video_title}>
                            {log.video_title}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {getStatusBadge(log)}
                      <span className="text-[11px] text-muted-foreground">{timeAgo}</span>
                    </div>
                  </div>

                  {/* Comment Author & Text */}
                  <div className="flex items-start gap-3">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={log.author_avatar || undefined} />
                      <AvatarFallback className="text-[10px] bg-muted">
                        <User className="h-3.5 w-3.5" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{log.author_name}</span>
                        {log.author_channel_url && (
                          <a
                            href={log.author_channel_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-foreground/90 leading-relaxed font-sans break-words">
                        {log.comment_text}
                      </p>
                    </div>
                  </div>

                  {/* Replied Text Display */}
                  {log.reply_text && (
                    <div className="ml-6 pl-4 border-l-2 border-primary/30 space-y-1 py-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
                        <CornerDownRight className="h-3 w-3" />
                        {channel?.title || "Orbit Bot"} Reply:
                      </div>
                      <p className="text-xs text-foreground/90 bg-muted/40 p-2.5 rounded-lg border border-border/40 font-sans leading-relaxed">
                        {log.reply_text}
                      </p>
                    </div>
                  )}

                  {/* Error Note if any */}
                  {log.error_message && (
                    <div className="text-[11px] text-destructive bg-destructive/10 p-2 rounded">
                      Error: {log.error_message}
                    </div>
                  )}

                  {/* Action Bar (Manual Reply) */}
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                    {!isReplying ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setActiveReplyId(log.id);
                          setManualReplyText("");
                        }}
                        className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                      >
                        <MessageSquare className="h-3 w-3" />
                        {log.reply_text ? "Reply Again" : "Reply"}
                      </Button>
                    ) : (
                      <div className="w-full space-y-2 pt-1">
                        <Input
                          value={manualReplyText}
                          onChange={(e) => setManualReplyText(e.target.value)}
                          placeholder="Type your reply here..."
                          className="h-8 text-xs"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendManual(log.channel_id, log.comment_id, log.parent_comment_id || log.comment_id);
                            }
                          }}
                        />
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setActiveReplyId(null)}
                            className="h-7 text-xs"
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleSendManual(log.channel_id, log.comment_id, log.parent_comment_id || log.comment_id)}
                            disabled={sendManualReply.isPending || !manualReplyText.trim()}
                            className="h-7 text-xs gap-1.5 bg-red-600 hover:bg-red-700 text-white"
                          >
                            {sendManualReply.isPending ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                            {sendManualReply.isPending ? "Sending..." : "Send Reply"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
          <span>
            Total {totalCount} comments (Page {page} of {totalPages})
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-7 text-xs"
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
