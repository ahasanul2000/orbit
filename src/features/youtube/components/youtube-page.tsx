import { useEffect, useState } from "react";
import { MessageSquare, Radio, Sliders, ShieldCheck, Loader2, Plus } from "lucide-react";
import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOrbit, useWorkspaceId } from "@/lib/orbit-context";
import { YouTubeIcon } from "@/components/orbit/youtube-icon";
import { useYoutubeChannels, useYoutubeCommonReplies, useConnectYoutubeChannel } from "../hooks";
import { YouTubeChannelCard } from "./channel-card";
import { CommonRepliesManager } from "./common-replies-manager";
import { CommentsFeed } from "./comments-feed";

export function YouTubeAutomationPage() {
  const { workspace } = useOrbit();
  const workspaceId = useWorkspaceId() || workspace?.id;
  const [activeTab, setActiveTab] = useState<"comments" | "channels" | "common_replies">("comments");
  const [selectedChannelId, setSelectedChannelId] = useState<string | undefined>(undefined);

  const { data: channels = [], isLoading: channelsLoading } = useYoutubeChannels(workspaceId ?? undefined);
  const { data: commonReplies = [], isLoading: repliesLoading } = useYoutubeCommonReplies(workspaceId ?? undefined);
  const connectChannel = useConnectYoutubeChannel();

  // Keep selectedChannelId valid if a channel is removed
  useEffect(() => {
    if (selectedChannelId && !channels.some((c) => c.id === selectedChannelId)) {
      setSelectedChannelId(undefined);
    }
  }, [channels, selectedChannelId]);

  const handleConnect = () => {
    if (workspaceId) {
      connectChannel.mutate({ workspaceId });
    }
  };

  const visibleChannels = selectedChannelId
    ? channels.filter((c) => c.id === selectedChannelId)
    : channels;

  return (
    <PageShell
      title="YouTube Automation"
      description="Connect multiple YouTube channels and automate comment replies with channel-specific AI personas or instant canned answers."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {channels.length > 1 && (
            <Select
              value={selectedChannelId || "all"}
              onValueChange={(val) => setSelectedChannelId(val === "all" ? undefined : val)}
            >
              <SelectTrigger className="h-9 text-xs w-[210px] bg-background">
                <SelectValue placeholder="Switch Channel" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-medium">
                  All Channels ({channels.length})
                </SelectItem>
                {channels.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    <span className="flex items-center gap-2">
                      <Avatar className="h-4 w-4">
                        <AvatarImage src={c.thumbnail_url || undefined} />
                        <AvatarFallback className="text-[8px]">{c.title.slice(0, 2)}</AvatarFallback>
                      </Avatar>
                      <span className="truncate max-w-[140px]">{c.title}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            onClick={handleConnect}
            disabled={connectChannel.isPending || !workspaceId}
            className="gap-2 bg-red-600 hover:bg-red-700 text-white font-medium text-xs h-9 shadow-xs"
          >
            {connectChannel.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <YouTubeIcon className="h-4 w-4" variant="white" />
            )}
            {connectChannel.isPending ? "Connecting..." : "+ Connect YouTube Channel"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {channelsLoading ? (
          <div className="flex items-center justify-center py-20 text-xs text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-red-600" />
            Loading YouTube channels...
          </div>
        ) : channels.length === 0 ? (
          /* Empty State */
          <Card className="border border-dashed border-red-500/30 bg-red-500/5 p-8 text-center">
            <CardContent className="space-y-4 max-w-lg mx-auto p-0">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center shadow-xs">
                <YouTubeIcon className="h-10 w-10" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-foreground">No YouTube channels connected yet</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Connect one or more YouTube channels to activate automated replies to viewers' comments.
                  Configure distinct AI personas (Tech, Vlog, Customer Support, Sales) or canned instant answers for each channel.
                </p>
              </div>
              <div className="pt-2">
                <Button
                  onClick={handleConnect}
                  disabled={connectChannel.isPending || !workspaceId}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs h-9 gap-2 shadow-sm"
                >
                  {connectChannel.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <YouTubeIcon className="h-4 w-4" variant="white" />
                  )}
                  {connectChannel.isPending ? "Connecting..." : "Connect Channel with Google"}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground flex items-center justify-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Official and secure connection directly with Google.
              </p>
            </CardContent>
          </Card>
        ) : (
          /* Main Tabbed Interface */
          <Tabs
            value={activeTab}
            onValueChange={(val) => setActiveTab(val as "comments" | "channels" | "common_replies")}
            className="space-y-5"
          >
            <TabsList className="bg-muted/60 p-1 border border-border/60">
              <TabsTrigger value="comments" className="text-xs gap-2">
                <MessageSquare className="h-3.5 w-3.5" />
                Comments &amp; Activity
              </TabsTrigger>
              <TabsTrigger value="channels" className="text-xs gap-2">
                <Radio className="h-3.5 w-3.5 text-red-500" />
                Connected Channels &amp; Personas
                <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
                  {channels.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="common_replies" className="text-xs gap-2">
                <Sliders className="h-3.5 w-3.5 text-amber-500" />
                Canned &amp; Common Replies
                <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
                  {commonReplies.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Comments Feed */}
            <TabsContent value="comments" className="space-y-4">
              {workspaceId && (
                <CommentsFeed
                  workspaceId={workspaceId}
                  channels={channels}
                  selectedChannelId={selectedChannelId}
                  onSelectChannel={setSelectedChannelId}
                />
              )}
            </TabsContent>

            {/* Tab 2: Channels & Personas */}
            <TabsContent value="channels" className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs text-muted-foreground">
                  Manage individual channel AI personas, tone, reply modes, and auto-reply preferences.
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleConnect}
                  disabled={connectChannel.isPending || !workspaceId}
                  className="gap-1.5 text-xs h-8"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Connect Another Channel
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-5">
                {workspaceId &&
                  visibleChannels.map((channel) => (
                    <YouTubeChannelCard
                      key={channel.id}
                      channel={channel}
                      workspaceId={workspaceId}
                    />
                  ))}
              </div>
            </TabsContent>

            {/* Tab 3: Common Replies */}
            <TabsContent value="common_replies" className="space-y-4">
              {workspaceId && (
                <CommonRepliesManager
                  workspaceId={workspaceId}
                  channels={channels}
                  replies={commonReplies}
                  isLoading={repliesLoading}
                />
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </PageShell>
  );
}
