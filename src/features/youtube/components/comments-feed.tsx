import { useEffect, useRef, useState } from "react";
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
  RefreshCw,
  Video,
  Eye,
  X,
  ListFilter,
  Share2,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { cn } from "@/lib/utils";
import { type YouTubeChannel, type YouTubeVideoItem } from "../types";
import {
  useYoutubeComments,
  useYoutubeChannelVideos,
  useSyncYoutubeComments,
  useSendManualYoutubeReply,
} from "../hooks";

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

  const [selectedVideo, setSelectedVideo] = useState<YouTubeVideoItem | null>(null);
  const [videoSearch, setVideoSearch] = useState("");
  const [pageToken, setPageToken] = useState<string | undefined>(undefined);
  const [accumulatedVideos, setAccumulatedVideos] = useState<YouTubeVideoItem[]>([]);

  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [manualReplyText, setManualReplyText] = useState("");

  // For the left video sidebar: if only 1 channel exists, show its videos automatically.
  const activeVideoChannelId = selectedChannelId || (channels.length === 1 ? channels[0].id : undefined);

  const {
    data: videosData,
    isLoading: videosLoading,
    isFetching: videosFetching,
    refetch: refetchVideos,
  } = useYoutubeChannelVideos(workspaceId, activeVideoChannelId, pageToken);

  // Reset video selection & pagination when channel changes
  useEffect(() => {
    setSelectedVideo(null);
    setPageToken(undefined);
    setAccumulatedVideos([]);
    setPage(1);
  }, [activeVideoChannelId]);

  // Accumulate videos across "Load More" pages without duplicates
  useEffect(() => {
    if (!videosData?.videos) return;
    if (!pageToken) {
      setAccumulatedVideos(videosData.videos);
    } else {
      setAccumulatedVideos((prev) => {
        const seen = new Set(prev.map((v) => v.videoId));
        const next = [...prev];
        for (const v of videosData.videos) {
          if (!seen.has(v.videoId)) next.push(v);
        }
        return next;
      });
    }
  }, [videosData, pageToken]);

  const { data, isLoading } = useYoutubeComments({
    workspaceId,
    channelId: selectedChannelId,
    videoId: selectedVideo?.videoId,
    search: search.trim() || undefined,
    status: status !== "all" ? status : undefined,
    page,
    pageSize,
  });

  const syncComments = useSyncYoutubeComments();
  const autoSyncComments = useSyncYoutubeComments();
  const sendManualReply = useSendManualYoutubeReply();
  const autoSyncBusyRef = useRef(false);

  // Keep live comments, AI replies, and video ordering updated automatically
  useEffect(() => {
    if (!workspaceId || channels.length === 0) return;

    const runSilentSync = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (autoSyncBusyRef.current) return;
      autoSyncBusyRef.current = true;
      try {
        if (activeVideoChannelId) {
          await autoSyncComments.mutateAsync({
            workspaceId,
            channelId: activeVideoChannelId,
            videoId: selectedVideo?.videoId,
            silent: true,
          });
        } else {
          for (const ch of channels) {
            await autoSyncComments.mutateAsync({
              workspaceId,
              channelId: ch.id,
              silent: true,
            });
          }
        }
      } catch {
        // Silent background poll errors are suppressed to avoid interrupting the user
      } finally {
        autoSyncBusyRef.current = false;
      }
    };

    void runSilentSync();
    const timer = setInterval(() => {
      void runSilentSync();
    }, 15_000);

    return () => clearInterval(timer);
  }, [workspaceId, activeVideoChannelId, selectedVideo?.videoId, channels.length]);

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

  const handleSyncVideo = (channelId: string, videoId?: string) => {
    syncComments.mutate({ workspaceId, channelId, videoId });
  };

  const logs = data?.logs ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.ceil(totalCount / pageSize);

  const filteredVideos = videoSearch.trim()
    ? accumulatedVideos.filter((v) =>
        v.title.toLowerCase().includes(videoSearch.trim().toLowerCase())
      )
    : accumulatedVideos;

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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Sidebar: Channel Videos List */}
      <Card className="lg:col-span-4 border border-border/70 shadow-none">
        <CardContent className="p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Video className="h-3.5 w-3.5 text-red-600" />
              <span>Channel Videos</span>
              {accumulatedVideos.length > 0 && (
                <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
                  {accumulatedVideos.length}
                </Badge>
              )}
              <Badge
                variant="outline"
                className="text-[10px] h-4 px-1.5 gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-normal"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </Badge>
            </div>
            {activeVideoChannelId && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Refresh video list"
                onClick={() => {
                  setPageToken(undefined);
                  void refetchVideos();
                }}
                disabled={videosFetching}
              >
                <RefreshCw className={cn("h-3.5 w-3.5", videosFetching && "animate-spin")} />
              </Button>
            )}
          </div>

          {channels.length > 1 && (
            <Select
              value={selectedChannelId || "all"}
              onValueChange={(val) => {
                onSelectChannel(val === "all" ? undefined : val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 text-xs w-full">
                <SelectValue placeholder="Select Channel" />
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

          {!activeVideoChannelId ? (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] text-muted-foreground">
                Select a channel below to browse its videos and view video-specific comments:
              </p>
              <div className="space-y-1.5">
                {channels.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectChannel(c.id)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-lg border border-border/60 hover:border-red-500/40 hover:bg-muted/40 text-left transition-colors"
                  >
                    <Avatar className="h-7 w-7 shrink-0">
                      <AvatarImage src={c.thumbnail_url || undefined} />
                      <AvatarFallback className="text-[10px]">{c.title.slice(0, 2)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{c.title}</div>
                      <div className="text-[10px] text-muted-foreground">{c.video_count} videos</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={videoSearch}
                  onChange={(e) => setVideoSearch(e.target.value)}
                  placeholder="Filter videos..."
                  className="pl-8 h-7 text-xs bg-background"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedVideo(null);
                  setPage(1);
                }}
                className={cn(
                  "w-full flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs transition-colors",
                  !selectedVideo
                    ? "border-red-500/50 bg-red-500/10 text-foreground font-medium"
                    : "border-border/60 hover:bg-muted/40 text-muted-foreground"
                )}
              >
                <span className="flex items-center gap-2">
                  <ListFilter className="h-3.5 w-3.5 text-red-600" />
                  All Videos (All Comments)
                </span>
              </button>

              <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                {videosLoading && accumulatedVideos.length === 0 ? (
                  <div className="flex items-center justify-center py-10 text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-red-600" />
                    Loading videos...
                  </div>
                ) : filteredVideos.length === 0 ? (
                  <div className="text-center py-8 text-[11px] text-muted-foreground border border-dashed rounded-lg">
                    {videoSearch ? "No matching videos found." : "No videos found on this channel."}
                  </div>
                ) : (
                  filteredVideos.map((video) => {
                    const isSelected = selectedVideo?.videoId === video.videoId;
                    const publishedAgo = (() => {
                      try {
                        return formatDistanceToNowStrict(new Date(video.publishedAt), { addSuffix: true });
                      } catch {
                        return "";
                      }
                    })();

                    const videoUrl = `https://www.youtube.com/watch?v=${video.videoId}`;

                    return (
                      <div
                        key={video.videoId}
                        className={cn(
                          "w-full flex items-start gap-1.5 p-2 rounded-lg border transition-all",
                          isSelected
                            ? "border-red-500 bg-red-500/5 ring-1 ring-red-500/30"
                            : "border-border/60 hover:border-border hover:bg-muted/30"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVideo(video);
                            setPage(1);
                            if (activeVideoChannelId && !autoSyncBusyRef.current) {
                              autoSyncComments.mutate({
                                workspaceId,
                                channelId: activeVideoChannelId,
                                videoId: video.videoId,
                                silent: true,
                              });
                            }
                          }}
                          className="flex items-start gap-2.5 flex-1 min-w-0 text-left"
                        >
                          <div className="relative h-12 w-20 rounded overflow-hidden bg-muted shrink-0 border border-border/40">
                            {video.thumbnailUrl ? (
                              <img
                                src={video.thumbnailUrl}
                                alt=""
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="h-full w-full grid place-items-center text-muted-foreground">
                                <Video className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="text-xs font-medium leading-snug line-clamp-2" title={video.title}>
                              {video.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                              <span className="inline-flex items-center gap-0.5">
                                <Eye className="h-2.5 w-2.5" /> {video.viewCount.toLocaleString()}
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <MessageSquare className="h-2.5 w-2.5" /> {video.commentCount}
                              </span>
                              {typeof video.syncedCommentCount === "number" && video.syncedCommentCount > 0 && (
                                <Badge variant="secondary" className="text-[9px] h-3.5 px-1">
                                  {video.syncedCommentCount} synced
                                </Badge>
                              )}
                              {publishedAgo && <span>• {publishedAgo}</span>}
                            </div>
                          </div>
                        </button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                              title="Share video"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-36">
                            <DropdownMenuItem
                              onSelect={() => {
                                window.open(videoUrl, "_blank", "noopener,noreferrer");
                              }}
                              className="text-xs cursor-pointer"
                            >
                              <ExternalLink className="h-3.5 w-3.5 mr-2" />
                              Open
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => {
                                navigator.clipboard.writeText(videoUrl);
                                toast.success("Video link copied");
                              }}
                              className="text-xs cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5 mr-2" />
                              Copy link
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })
                )}

                {videosData?.nextPageToken && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full h-7 text-xs"
                    disabled={videosFetching}
                    onClick={() => setPageToken(videosData.nextPageToken)}
                  >
                    {videosFetching ? (
                      <Loader2 className="h-3 w-3 animate-spin mr-1.5" />
                    ) : null}
                    Load More Videos
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Right Column: Selected Video Banner + Comments Feed */}
      <div className="lg:col-span-8 space-y-4">
        {selectedVideo && (
          <Card className="border-red-500/20 bg-red-500/5 shadow-none">
            <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {selectedVideo.thumbnailUrl && (
                  <img
                    src={selectedVideo.thumbnailUrl}
                    alt=""
                    className="h-11 w-20 rounded object-cover border border-border/50 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate" title={selectedVideo.title}>
                    {selectedVideo.title}
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-0.5">
                    <span>{selectedVideo.commentCount} comments on YouTube</span>
                    <a
                      href={`https://www.youtube.com/watch?v=${selectedVideo.videoId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-red-600 hover:underline"
                    >
                      Watch <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeVideoChannelId && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1.5"
                    disabled={syncComments.isPending}
                    onClick={() => handleSyncVideo(activeVideoChannelId, selectedVideo.videoId)}
                  >
                    {syncComments.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    Sync Video Comments
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Show all videos"
                  onClick={() => {
                    setSelectedVideo(null);
                    setPage(1);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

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
              placeholder={
                selectedVideo
                  ? "Search comments on this video..."
                  : "Search comments, viewer name, or video title..."
              }
              className="pl-8 h-8 text-xs bg-background"
            />
          </div>

          <div className="flex items-center gap-2">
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
            <div className="text-center py-12 border border-dashed rounded-xl text-xs text-muted-foreground space-y-3 px-4">
              <div>
                {search
                  ? "No comments found matching your search."
                  : selectedVideo
                  ? "No synced comments found for this video yet."
                  : "No comments synced yet. Click 'Sync Comments' in the Channels tab or select a video to sync its comments."}
              </div>
              {selectedVideo && activeVideoChannelId && !search && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5"
                  disabled={syncComments.isPending}
                  onClick={() => handleSyncVideo(activeVideoChannelId, selectedVideo.videoId)}
                >
                  {syncComments.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Sync Comments for This Video
                </Button>
              )}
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
    </div>
  );
}
