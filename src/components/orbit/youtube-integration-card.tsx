import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Plug, Settings2, Plus, ExternalLink, ShieldCheck, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useOrbit, useWorkspaceId } from "@/lib/orbit-context";
import { YouTubeIcon } from "./youtube-icon";
import { useYoutubeChannels, useConnectYoutubeChannel } from "@/features/youtube/hooks";

export function YouTubeIntegrationCard() {
  const { workspace } = useOrbit();
  const workspaceId = useWorkspaceId() || workspace?.id;
  const [open, setOpen] = useState(false);

  const { data: channels = [], isLoading } = useYoutubeChannels(workspaceId ?? undefined);
  const connectChannel = useConnectYoutubeChannel();

  const connected = channels.length > 0;

  const handleConnect = () => {
    if (workspaceId) {
      connectChannel.mutate({ workspaceId, redirectPath: "/settings?tab=integrations" });
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-red-600/10 text-red-600 shadow-xs">
          <YouTubeIcon className="h-5 w-5" />
        </div>
        {isLoading ? (
          <Badge variant="outline" className="text-xs">
            <Loader2 className="h-3 w-3 animate-spin mr-1" /> Loading
          </Badge>
        ) : connected ? (
          <Badge className="bg-emerald-500/15 text-emerald-600">Connected</Badge>
        ) : (
          <Badge variant="secondary">Not connected</Badge>
        )}
      </div>

      <div className="mt-3 text-sm font-semibold">YouTube</div>
      <div className="truncate text-xs text-muted-foreground">
        {connected
          ? `${channels.length} channel${channels.length > 1 ? "s" : ""} active`
          : "Comment reply automation"}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            variant={connected ? "outline" : "default"}
            size="sm"
            className="mt-3 w-full"
          >
            {connected ? (
              <Settings2 className="mr-2 h-3.5 w-3.5" />
            ) : (
              <Plug className="mr-2 h-3.5 w-3.5" />
            )}
            {connected ? "Manage" : "Connect"}
          </Button>
        </SheetTrigger>

        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <YouTubeIcon className="h-5 w-5" />
              YouTube Automation Setup
            </SheetTitle>
            <SheetDescription>
              Connect your YouTube channels to automatically respond to viewer comments using channel-specific AI personas or instant canned replies.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-6">
            {/* 1-Click Connect Button Card */}
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <YouTubeIcon className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                  Official Google OAuth
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Connect your YouTube channel using Google's secure OAuth flow. Orbit requests permissions to read and publish comment replies automatically.
              </p>
              <Button
                onClick={handleConnect}
                disabled={connectChannel.isPending || !workspaceId}
                className="w-full gap-2 bg-red-600 hover:bg-red-700 text-white text-xs h-9 shadow-xs"
              >
                {connectChannel.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <YouTubeIcon className="h-4 w-4" variant="white" />
                    {connected ? "Connect Another YouTube Channel" : "Connect YouTube Channel with Google"}
                  </>
                )}
              </Button>
            </div>

            {/* Connected Channels List */}
            {connected && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Connected Channels ({channels.length})
                  </span>
                  <Link
                    to="/youtube"
                    className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                  >
                    View in YouTube tab <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                <div className="divide-y rounded-lg border bg-card">
                  {channels.map((ch) => (
                    <div key={ch.id} className="flex items-center justify-between p-3 gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-9 w-9 shrink-0 border border-border/60">
                          <AvatarImage src={ch.thumbnail_url || undefined} alt={ch.title} />
                          <AvatarFallback className="bg-red-500/10 text-red-600 font-bold text-xs">
                            <YouTubeIcon className="h-4 w-4" />
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{ch.title}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {ch.subscriber_count.toLocaleString()} subscribers • {ch.auto_reply_enabled ? "Auto-reply on" : "Auto-reply paused"}
                          </div>
                        </div>
                      </div>

                      <Badge
                        variant={ch.status === "connected" ? "outline" : "destructive"}
                        className="text-[10px] shrink-0"
                      >
                        {ch.status === "connected" ? (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Active
                          </span>
                        ) : (
                          "Disconnected"
                        )}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Separator />

            {/* Feature Highlights */}
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                How It Works
              </div>
              <ol className="space-y-2.5 text-xs text-muted-foreground">
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red-500/10 text-[10px] font-semibold text-red-600">
                    1
                  </span>
                  <span>Connect one or more YouTube channels under your workspace.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red-500/10 text-[10px] font-semibold text-red-600">
                    2
                  </span>
                  <span>Choose a specialized AI persona (Support, Tech Review, Vlogger, Sales, or Custom) for each channel.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red-500/10 text-[10px] font-semibold text-red-600">
                    3
                  </span>
                  <span>Set up common keyword replies (pricing, showroom address, greetings) for instant 0-token answers.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red-500/10 text-[10px] font-semibold text-red-600">
                    4
                  </span>
                  <span>Sync comments and monitor replies in real-time from the YouTube Automation dashboard.</span>
                </li>
              </ol>
            </div>

            <div className="rounded-lg border border-border/80 bg-muted/30 p-3 text-xs text-muted-foreground flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Uses official Google YouTube Data API v3 with encrypted OAuth tokens.</span>
            </div>
          </div>

          <SheetFooter className="mt-6 flex-col sm:flex-row gap-2">
            <Button asChild className="w-full sm:w-auto" variant="default">
              <Link to="/youtube">
                <ExternalLink className="mr-2 h-3.5 w-3.5" />
                Open Full YouTube Dashboard
              </Link>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </Card>
  );
}

