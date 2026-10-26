import { MessageSquare, Sparkles, RotateCcw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DEFAULT_COMMENT_AI_INSTRUCTIONS } from "@/features/comment-automation/constants";

type Props = {
  channelLabel: string;
  channelProvider: string;
  isEnabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  instructions: string;
  onInstructionsChange: (instructions: string) => void;
};

export function ChannelCommentSettings({
  channelLabel,
  channelProvider,
  isEnabled,
  onEnabledChange,
  instructions,
  onInstructionsChange,
}: Props) {
  const isMetaChannel = channelProvider === "messenger" || channelProvider === "instagram";
  if (!isMetaChannel) return null;

  const currentInstructions = instructions.trim() ? instructions : DEFAULT_COMMENT_AI_INSTRUCTIONS;

  return (
    <div className="rounded-lg border bg-background/60 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-primary/10 text-primary">
            <MessageSquare className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">Enable Comment Automation</span>
              <Badge variant={isEnabled ? "default" : "secondary"} className="text-[9px] h-4 px-1.5 font-normal">
                {isEnabled ? "Active" : "Off"}
              </Badge>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Automatically reply to post comments and send private inbox messages for {channelLabel}.
            </p>
          </div>
        </div>
        <Switch
          checked={isEnabled}
          onCheckedChange={onEnabledChange}
          aria-label="Toggle Comment Automation"
        />
      </div>

      {isEnabled && (
        <div className="space-y-2.5 pt-1 border-t">
          <div className="rounded-md border border-primary/20 bg-primary/5 p-2 text-[11px] leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">Smart Workflow:</span> When a customer comments on a post, the AI automatically replies publicly with a polite thank-you asking them to check their inbox, and simultaneously sends a detailed message to their private inbox based on the post and product catalog.
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-medium text-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-primary" />
                Comment AI Instructions
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground gap-1"
                onClick={() => onInstructionsChange(DEFAULT_COMMENT_AI_INSTRUCTIONS)}
                title="Reset to recommended default instructions"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset to Default
              </Button>
            </div>
            <Textarea
              value={instructions}
              onChange={(e) => onInstructionsChange(e.target.value)}
              placeholder={DEFAULT_COMMENT_AI_INSTRUCTIONS}
              className="text-xs min-h-[110px] leading-relaxed font-sans"
            />
            <p className="text-[10px] text-muted-foreground">
              Customize tone, guidelines, or specific business policies for comment replies on this channel.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
