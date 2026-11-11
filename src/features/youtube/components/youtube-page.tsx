import { useState } from "react";
import { Youtube, Plus, MessageSquare, Radio, Sliders, ShieldCheck } from "lucide-react";
import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useOrbit } from "@/lib/orbit-context";
import { useYoutubeChannels, useYoutubeCommonReplies, useConnectYoutubeChannel } from "../hooks";
import { YouTubeChannelCard } from "./channel-card";
import { CommonRepliesManager } from "./common-replies-manager";
import { CommentsFeed } from "./comments-feed";

export function YouTubeAutomationPage() {
  const { workspaceId } = useOrbit();
  const [activeTab, setActiveTab] = useState<"comments" | "channels" | "common_replies">("comments");
  const [selectedChannelId, setSelectedChannelId] = useState<string | undefined>(undefined);

  const { data: channels = [], isLoading: channelsLoading } = useYoutubeChannels(workspaceId ?? undefined);
  const { data: commonReplies = [], isLoading: repliesLoading } = useYoutubeCommonReplies(workspaceId ?? undefined);
  const connectChannel = useConnectYoutubeChannel();

  const handleConnect = () => {
    if (workspaceId) {
      connectChannel.mutate({ workspaceId });
    }
  };

  return (
    <PageShell
      title="YouTube Automation"
      description="মাল্টিপল ইউটিউব চ্যানেল কানেক্ট করুন এবং প্রতিটি চ্যানেলের বিষয়বস্তু অনুযায়ী স্বয়ংক্রিয় এআই ও কমন রিপ্লাই সেট করুন।"
      actions={
        <Button
          onClick={handleConnect}
          disabled={connectChannel.isPending}
          className="gap-2 bg-red-600 hover:bg-red-700 text-white font-medium text-xs h-9 shadow-xs"
        >
          <Youtube className="h-4 w-4 fill-white" />
          {connectChannel.isPending ? "কানেক্ট হচ্ছে..." : "+ নতুন ইউটিউব চ্যানেল যোগ করুন"}
        </Button>
      }
    >
      <div className="space-y-6">
        {channels.length === 0 && !channelsLoading ? (
          /* Empty State */
          <Card className="border border-dashed border-red-500/30 bg-red-500/5 p-8 text-center">
            <CardContent className="space-y-4 max-w-lg mx-auto p-0">
              <div className="mx-auto w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center text-red-600">
                <Youtube className="h-8 w-8 fill-current" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold">কোনো ইউটিউব চ্যানেল কানেক্ট করা নেই</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  আপনার এক বা একাধিক ইউটিউব চ্যানেল কানেক্ট করে দর্শকদের কমেন্টে স্বয়ংক্রিয় রিপ্লাই চালু করুন। 
                  প্রতিটি চ্যানেলের ধরন (টেক, ভ্লগ, কাস্টমার সাপোর্ট) অনুযায়ী আলাদা এআই ব্যক্তিত্ব বা কাস্টম কমন উত্তর দিতে পারবেন।
                </p>
              </div>
              <div className="pt-2">
                <Button
                  onClick={handleConnect}
                  disabled={connectChannel.isPending}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs h-9 gap-2 shadow-sm"
                >
                  <Youtube className="h-4 w-4 fill-white" />
                  Google দিয়ে ইউটিউব চ্যানেল কানেক্ট করুন
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Google YouTube Data API v3 এর মাধ্যমে নিরাপদ ও অফিশিয়াল অথেন্টিকেশন।
              </p>
            </CardContent>
          </Card>
        ) : (
          /* Main Tabbed Interface */
          <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as "comments" | "channels" | "common_replies")} className="space-y-5">
            <TabsList className="bg-muted/60 p-1 border border-border/60">
              <TabsTrigger value="comments" className="text-xs gap-2">
                <MessageSquare className="h-3.5 w-3.5" />
                কমেন্ট ফিড ও হিস্ট্রি
              </TabsTrigger>
              <TabsTrigger value="channels" className="text-xs gap-2">
                <Radio className="h-3.5 w-3.5 text-red-500" />
                কানেক্টেড চ্যানেল ও পারসোনা
                <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
                  {channels.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="common_replies" className="text-xs gap-2">
                <Sliders className="h-3.5 w-3.5 text-amber-500" />
                কমন রিপ্লাই টেমপ্লেট
                <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
                  {commonReplies.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Comments Feed */}
            <TabsContent value="comments" className="space-y-4">
              <CommentsFeed
                workspaceId={workspaceId!}
                channels={channels}
                selectedChannelId={selectedChannelId}
                onSelectChannel={setSelectedChannelId}
              />
            </TabsContent>

            {/* Tab 2: Channels & Personas */}
            <TabsContent value="channels" className="space-y-4">
              <div className="grid grid-cols-1 gap-5">
                {channels.map((channel) => (
                  <YouTubeChannelCard
                    key={channel.id}
                    channel={channel}
                    workspaceId={workspaceId!}
                  />
                ))}
              </div>
            </TabsContent>

            {/* Tab 3: Common Replies */}
            <TabsContent value="common_replies" className="space-y-4">
              <CommonRepliesManager
                workspaceId={workspaceId!}
                channels={channels}
                replies={commonReplies}
                isLoading={repliesLoading}
              />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </PageShell>
  );
}

