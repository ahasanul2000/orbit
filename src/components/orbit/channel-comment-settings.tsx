import { useState } from "react";
import { MessageSquare, Sparkles, RotateCcw, AlertTriangle } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  DEFAULT_COMMENT_AI_INSTRUCTIONS,
  COMMENT_AI_MAX_CHARS,
} from "@/features/comment-automation/constants";

type Props = {
  channelLabel: string;
  channelProvider: string;
  isEnabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  instructions: string;
  onInstructionsChange: (instructions: string) => void;
  isPending?: boolean;
  /** [FEATURE · Ahasanul] The channel itself is off: comments stay off until it is turned on. */
  channelOff?: boolean;
};

export function ChannelCommentSettings({
  channelLabel,
  channelProvider,
  isEnabled,
  onEnabledChange,
  instructions,
  onInstructionsChange,
  isPending = false,
  channelOff = false,
}: Props) {
  const isMetaChannel = channelProvider === "messenger" || channelProvider === "instagram";
  if (!isMetaChannel) return null;

  const [showLimitWarning, setShowLimitWarning] = useState<boolean>(false);

  const currentLength = instructions.length;
  const remaining = Math.max(0, COMMENT_AI_MAX_CHARS - currentLength);

  const handleTextChange = (val: string) => {
    if (val.length > COMMENT_AI_MAX_CHARS) {
      setShowLimitWarning(true);
      onInstructionsChange(val.slice(0, COMMENT_AI_MAX_CHARS));
    } else {
      if (val.length < COMMENT_AI_MAX_CHARS) {
        setShowLimitWarning(false);
      }
      onInstructionsChange(val);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasteText = e.clipboardData.getData("text");
    if (!pasteText) return;

    const textarea = e.currentTarget;
    const start = textarea.selectionStart ?? instructions.length;
    const end = textarea.selectionEnd ?? instructions.length;
    const currentVal = instructions;
    const potentialLength = currentVal.length - (end - start) + pasteText.length;

    if (potentialLength > COMMENT_AI_MAX_CHARS) {
      e.preventDefault();
      setShowLimitWarning(true);
      const availableSpace = Math.max(0, COMMENT_AI_MAX_CHARS - (currentVal.length - (end - start)));
      const allowedPaste = availableSpace > 0 ? pasteText.slice(0, availableSpace) : "";
      const updated = currentVal.slice(0, start) + allowedPaste + currentVal.slice(end);
      onInstructionsChange(updated.slice(0, COMMENT_AI_MAX_CHARS));
    }
  };

  const handleReset = () => {
    onInstructionsChange(DEFAULT_COMMENT_AI_INSTRUCTIONS);
    setShowLimitWarning(false);
  };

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
                {isPending ? "Updating..." : isEnabled ? "Active" : "Off"}
              </Badge>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Automatically reply to post comments and send private inbox messages for {channelLabel}.
            </p>
            {channelOff && (
              <p className="text-[10px] text-muted-foreground">
                Channel is off. Turn the channel on to use comment automation.
              </p>
            )}
          </div>
        </div>
        <Switch
          checked={isEnabled}
          onCheckedChange={onEnabledChange}
          disabled={isPending || channelOff}
          aria-label="Toggle Comment Automation"
        />
      </div>

      {(isEnabled || channelOff) && ( // [FEATURE · Ahasanul] instructions stay editable while the channel is off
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
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-[10px] tabular-nums font-medium transition-colors",
                    remaining === 0
                      ? "text-destructive font-semibold"
                      : remaining <= 500
                      ? "text-amber-500 font-medium"
                      : "text-muted-foreground"
                  )}
                  title={`${remaining.toLocaleString("en-US")} characters remaining out of 10,000`}
                >
                  {remaining.toLocaleString("en-US")} characters remaining
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground gap-1"
                  onClick={handleReset}
                  title="Reset to recommended default instructions"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset to Default
                </Button>
              </div>
            </div>

            <Textarea
              value={instructions}
              onChange={(e) => handleTextChange(e.target.value)}
              onPaste={handlePaste}
              maxLength={COMMENT_AI_MAX_CHARS}
              placeholder={DEFAULT_COMMENT_AI_INSTRUCTIONS}
              className={cn(
                "text-xs min-h-[110px] leading-relaxed font-sans transition-colors",
                showLimitWarning && "border-destructive focus-visible:ring-destructive"
              )}
            />

            {showLimitWarning && (
              <div
                role="alert"
                className="flex items-start gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-[11px] text-destructive animate-in fade-in-50"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-semibold">Character limit reached:</span> Maximum {COMMENT_AI_MAX_CHARS.toLocaleString()} characters allowed. Extra characters were discarded.
                </div>
                <button
                  type="button"
                  onClick={() => setShowLimitWarning(false)}
                  className="text-destructive/70 hover:text-destructive text-xs font-bold px-1"
                  aria-label="Dismiss warning"
                >
                  &times;
                </button>
              </div>
            )}

            <p className="text-[10px] text-muted-foreground">
              Customize tone, guidelines, or specific business policies for comment replies on this channel.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
