import { useState } from "react";
import { RefreshCw, Trash2, Youtube, Sparkles, Sliders, ThumbsUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  type YouTubeChannel,
  type ChannelPersona,
  type ReplyMode,
  PERSONA_DEFINITIONS,
} from "../types";
import { useUpdateYoutubeChannelSettings, useDisconnectYoutubeChannel, useSyncYoutubeComments } from "../hooks";

export function YouTubeChannelCard({
  channel,
  workspaceId,
}: {
  channel: YouTubeChannel;
  workspaceId: string;
}) {
  const updateSettings = useUpdateYoutubeChannelSettings();
  const disconnectChannel = useDisconnectYoutubeChannel();
  const syncComments = useSyncYoutubeComments();

  const [persona, setPersona] = useState<ChannelPersona>(channel.channel_type);
  const [instructions, setInstructions] = useState(channel.ai_instructions);
  const [replyMode, setReplyMode] = useState<ReplyMode>(channel.reply_mode);
  const [autoReply, setAutoReply] = useState(channel.auto_reply_enabled);
  const [autoLike, setAutoLike] = useState(channel.auto_like_enabled);
  const [hasChanges, setHasChanges] = useState(false);

  const handlePersonaChange = (newPersona: ChannelPersona) => {
    setPersona(newPersona);
    setHasChanges(true);
    // If switching to a predefined persona and instructions were default or empty, prefill default
    if (newPersona !== "custom" && (!instructions || instructions === PERSONA_DEFINITIONS[persona]?.defaultPrompt)) {
      setInstructions(PERSONA_DEFINITIONS[newPersona].defaultPrompt);
    }
  };

  const handleSaveSettings = () => {
    updateSettings.mutate(
      {
        workspaceId,
        channelId: channel.id,
        channel_type: persona,
        ai_instructions: instructions,
        reply_mode: replyMode,
        auto_reply_enabled: autoReply,
        auto_like_enabled: autoLike,
      },
      {
        onSuccess: () => setHasChanges(false),
      }
    );
  };

  const personaDef = PERSONA_DEFINITIONS[persona] || PERSONA_DEFINITIONS.customer_support;

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-4 border-b border-border/50">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-12 w-12 border border-red-500/20">
              <AvatarImage src={channel.thumbnail_url || undefined} alt={channel.title} />
              <AvatarFallback className="bg-red-500/10 text-red-600 font-bold">
                <Youtube className="h-6 w-6" />
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg font-semibold">{channel.title}</CardTitle>
                <Badge variant={channel.status === "connected" ? "default" : "destructive"} className="text-xs">
                  {channel.status === "connected" ? "সক্রিয়" : "ডিসকানেক্টেড"}
                </Badge>
              </div>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                {channel.custom_url ? `${channel.custom_url} • ` : ""}
                {channel.subscriber_count.toLocaleString()} সাবস্ক্রাইবার • {channel.video_count.toLocaleString()} টি ভিডিও
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => syncComments.mutate({ workspaceId, channelId: channel.id })}
              disabled={syncComments.isPending}
              className="gap-1.5 h-8 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncComments.isPending ? "animate-spin" : ""}`} />
              সিঙ্ক কমেন্টস
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>ইউটিউব চ্যানেল ডিসকানেক্ট করবেন?</AlertDialogTitle>
                  <AlertDialogDescription>
                    "{channel.title}" চ্যানেলটি ডিসকানেক্ট করলে এর স্বয়ংক্রিয় কমেন্ট রিপ্লাই বন্ধ হয়ে যাবে। আপনি পরবর্তীতে আবার কানেক্ট করতে পারবেন।
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>বাতিল</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => disconnectChannel.mutate({ workspaceId, channelId: channel.id })}
                    className="bg-destructive hover:bg-destructive/90"
                  >
                    ডিসকানেক্ট করুন
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 space-y-5">
        {/* Toggle Switches */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-lg bg-muted/40 border border-border/50">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">অটো কমেন্ট রিপ্লাই</Label>
              <p className="text-xs text-muted-foreground">নতুন কমেন্টে স্বয়ংক্রিয় উত্তর দেওয়া চালু রাখুন</p>
            </div>
            <Switch
              checked={autoReply}
              onCheckedChange={(val) => {
                setAutoReply(val);
                setHasChanges(true);
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium flex items-center gap-1.5">
                <ThumbsUp className="h-3.5 w-3.5 text-blue-500" /> অটো লাইক কমেন্ট
              </Label>
              <p className="text-xs text-muted-foreground">রিপ্লাই দেওয়ার সময় কমেন্টটিতে স্বয়ংক্রিয় লাইক দিবে</p>
            </div>
            <Switch
              checked={autoLike}
              onCheckedChange={(val) => {
                setAutoLike(val);
                setHasChanges(true);
              }}
            />
          </div>
        </div>

        {/* Reply Mode & Persona Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-muted-foreground" /> রিপ্লাই মোড (Reply Mode)
            </Label>
            <Select
              value={replyMode}
              onValueChange={(val: ReplyMode) => {
                setReplyMode(val);
                setHasChanges(true);
              }}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="রিপ্লাই মোড সিলেক্ট করুন" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hybrid" className="text-xs">
                  হাঁইব্রিড (কমন রিপ্লাই আগে খুঁজবে, না পেলে AI)
                </SelectItem>
                <SelectItem value="ai_only" className="text-xs">
                  শুধুমাত্র AI রিপ্লাই (সব কমেন্ট AI হ্যান্ডেল করবে)
                </SelectItem>
                <SelectItem value="common_only" className="text-xs">
                  শুধুমাত্র কমন রিপ্লাই (কি-ওয়ার্ড মিললে উত্তর দিবে)
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {replyMode === "hybrid"
                ? "সবার আগে কমন কি-ওয়ার্ড রিপ্লাই ম্যাচ করবে (০ টোকেন খরচ)। মিল না পেলে AI চ্যানেলের টোনে উত্তর দিবে।"
                : replyMode === "ai_only"
                ? "সব কমেন্ট সরাসরি চ্যানেলের এআই পারসোনা অনুসারে উত্তর তৈরি করবে।"
                : "শুধুমাত্র সেট করা নির্দিষ্ট কমন কি-ওয়ার্ডের প্রশ্নের উত্তর যাবে, বাকিগুলো পেন্ডিং থাকবে।"}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" /> চ্যানেলের ধরন / পারসোনা (Channel Persona)
            </Label>
            <Select value={persona} onValueChange={(val: ChannelPersona) => handlePersonaChange(val)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="পারসোনা সিলেক্ট করুন" />
              </SelectTrigger>
              <SelectContent>
                {Object.values(PERSONA_DEFINITIONS).map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-xs">
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">{personaDef.description}</p>
          </div>
        </div>

        {/* AI System Instructions Editor */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">চ্যানেলভিত্তিক এআই নির্দেশনা (Custom AI Prompt)</Label>
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                setInstructions(PERSONA_DEFINITIONS[persona]?.defaultPrompt || "");
                setHasChanges(true);
              }}
              className="text-[11px] h-auto p-0 text-muted-foreground hover:text-foreground"
            >
              ডিফল্ট রিসেট করুন
            </Button>
          </div>
          <Textarea
            rows={3}
            value={instructions}
            onChange={(e) => {
              setInstructions(e.target.value);
              setHasChanges(true);
            }}
            placeholder="যেমন: সব সময় দর্শকদের সালাম দিয়ে শুরু করবে এবং অর্ডার বা দাম জানতে হটলাইন ০১৭০০-০০০০০০ এ কল করার পরামর্শ দিবে।"
            className="text-xs font-sans resize-y leading-relaxed"
          />
          <p className="text-[11px] text-muted-foreground">
            এই চ্যানেলের কমেন্টগুলোতে এআই ঠিক কোন টোনে, কোন ভাষায় এবং কী কী তথ্যের ভিত্তিতে উত্তর দিবে তা এখানে লিখে দিতে পারেন।
          </p>
        </div>

        {/* Save Bar */}
        {hasChanges && (
          <div className="flex items-center justify-between p-2.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-xs">
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              আপনার চ্যানেল সেটিংসে পরিবর্তন করা হয়েছে।
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPersona(channel.channel_type);
                  setInstructions(channel.ai_instructions);
                  setReplyMode(channel.reply_mode);
                  setAutoReply(channel.auto_reply_enabled);
                  setAutoLike(channel.auto_like_enabled);
                  setHasChanges(false);
                }}
                className="h-7 text-xs"
              >
                বাতিল
              </Button>
              <Button
                size="sm"
                onClick={handleSaveSettings}
                disabled={updateSettings.isPending}
                className="h-7 text-xs"
              >
                {updateSettings.isPending ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

