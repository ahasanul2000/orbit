import { useState } from "react";
import { RefreshCw, Trash2, Sparkles, Sliders, ThumbsUp } from "lucide-react";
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
import { YouTubeIcon } from "@/components/orbit/youtube-icon";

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
                <YouTubeIcon className="h-6 w-6" />
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg font-semibold">{channel.title}</CardTitle>
                <Badge
                  variant={channel.status === "connected" ? "default" : "destructive"}
                  className="text-xs"
                >
                  {channel.status === "connected" ? "Active" : "Disconnected"}
                </Badge>
              </div>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                {channel.custom_url ? `${channel.custom_url} • ` : ""}
                {channel.subscriber_count.toLocaleString()} subscribers • {channel.video_count.toLocaleString()} videos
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
              {syncComments.isPending ? "Syncing..." : "Sync Comments"}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  title="Disconnect Channel"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Disconnect YouTube Channel?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Disconnecting &ldquo;{channel.title}&rdquo; will immediately pause all automated comment replies for this channel. You can reconnect it at any time.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => disconnectChannel.mutate({ workspaceId, channelId: channel.id })}
                    className="bg-destructive hover:bg-destructive/90"
                  >
                    {disconnectChannel.isPending ? "Disconnecting..." : "Disconnect Channel"}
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
              <Label className="text-sm font-medium">Auto Comment Reply</Label>
              <p className="text-xs text-muted-foreground">Automatically respond to incoming viewer comments</p>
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
                <ThumbsUp className="h-3.5 w-3.5 text-blue-500" /> Auto-Like Comments
              </Label>
              <p className="text-xs text-muted-foreground">Give a thumbs-up to comments when sending a reply</p>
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
              <Sliders className="h-3.5 w-3.5 text-muted-foreground" /> Reply Mode
            </Label>
            <Select
              value={replyMode}
              onValueChange={(val: ReplyMode) => {
                setReplyMode(val);
                setHasChanges(true);
              }}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select reply mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hybrid" className="text-xs">
                  Hybrid (Try Canned Replies First, then AI)
                </SelectItem>
                <SelectItem value="ai_only" className="text-xs">
                  AI Only (All comments handled by channel persona)
                </SelectItem>
                <SelectItem value="common_only" className="text-xs">
                  Canned Replies Only (Respond only when keywords match)
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {replyMode === "hybrid"
                ? "First matches instant canned replies without consuming AI credits. If no match is found, AI replies using the channel persona."
                : replyMode === "ai_only"
                ? "All viewer comments are generated directly using the assigned AI persona."
                : "Only sends canned replies when specific keywords match; remaining comments stay pending."}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Channel Persona
            </Label>
            <Select value={persona} onValueChange={(val: ChannelPersona) => handlePersonaChange(val)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select channel persona" />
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
            <Label className="text-xs font-semibold">Custom AI Instructions</Label>
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                setInstructions(PERSONA_DEFINITIONS[persona]?.defaultPrompt || "");
                setHasChanges(true);
              }}
              className="text-[11px] h-auto p-0 text-muted-foreground hover:text-foreground"
            >
              Reset to default
            </Button>
          </div>
          <Textarea
            rows={3}
            value={instructions}
            onChange={(e) => {
              setInstructions(e.target.value);
              setHasChanges(true);
            }}
            placeholder="e.g. Greet viewers politely, answer questions concisely, and advise them to call our helpline for order details."
            className="text-xs font-sans resize-y leading-relaxed"
          />
          <p className="text-[11px] text-muted-foreground">
            Define the exact tone, language guidelines, and business details the AI should incorporate when generating replies for this channel.
          </p>
        </div>

        {/* Save Bar */}
        {hasChanges && (
          <div className="flex items-center justify-between p-2.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-xs">
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              You have unsaved changes to this channel&apos;s settings.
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
                Discard
              </Button>
              <Button
                size="sm"
                onClick={handleSaveSettings}
                disabled={updateSettings.isPending}
                className="h-7 text-xs bg-red-600 hover:bg-red-700 text-white"
              >
                {updateSettings.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
