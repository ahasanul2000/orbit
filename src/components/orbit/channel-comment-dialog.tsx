import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Bot, UserRound, Loader2 } from "lucide-react";
import { ChannelCommentSettings } from "@/components/orbit/channel-comment-settings";
import {
  useCommentAutomationSettings,
  useSaveCommentAutomationSettings,
} from "@/hooks/use-comments";
import { useDeployments } from "@/hooks/use-agent-deployments"; // [FEATURE · Ahasanul]
import {
  DEFAULT_COMMENT_AI_INSTRUCTIONS,
  DEFAULT_PUBLIC_DM_NOTICE,
  COMMENT_AI_MAX_CHARS,
} from "@/features/comment-automation/constants";

export interface ChannelCommentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId?: string;
  account: {
    id: string;
    provider: "messenger" | "instagram" | string;
    display_name: string;
    external_account_id?: string | null;
  } | null;
}

function ChannelCommentDialogBody({
  account,
  workspaceId,
  onClose,
}: {
  account: NonNullable<ChannelCommentDialogProps["account"]>;
  workspaceId?: string;
  onClose: () => void;
}) {
  const settingsQuery = useCommentAutomationSettings(account.id);
  const saveMutation = useSaveCommentAutomationSettings();
  // [FEATURE · Ahasanul] Comments follow the channel: while it is off they can't be turned on here.
  const deploymentsQuery = useDeployments();
  const channelOff =
    deploymentsQuery.isSuccess &&
    !deploymentsQuery.data.some(
      (d: { integration_id: string; is_enabled: boolean }) =>
        d.integration_id === account.id && d.is_enabled,
    );

  const [isEnabled, setIsEnabled] = useState<boolean>(true);
  const [instructions, setInstructions] = useState<string>(DEFAULT_COMMENT_AI_INSTRUCTIONS);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);

  useEffect(() => {
    if (settingsQuery.data) {
      setIsEnabled(settingsQuery.data.is_enabled !== false);
      setInstructions(
        settingsQuery.data.custom_instructions?.trim() || DEFAULT_COMMENT_AI_INSTRUCTIONS,
      );
      setIsInitialized(true);
    } else if (settingsQuery.isSuccess) {
      setIsEnabled(true);
      setInstructions(DEFAULT_COMMENT_AI_INSTRUCTIONS);
      setIsInitialized(true);
    }
  }, [settingsQuery.data, settingsQuery.isSuccess]);

  const handleSave = async () => {
    if (!workspaceId) return;
    try {
      await saveMutation.mutateAsync({
        workspaceId,
        integrationId: account.id,
        isEnabled: channelOff ? false : isEnabled, // [FEATURE · Ahasanul]
        mode: (settingsQuery.data?.mode as any) || "private_dm",
        model: settingsQuery.data?.model || null,
        agentId: settingsQuery.data?.agent_id || null,
        customInstructions: (instructions.trim() || DEFAULT_COMMENT_AI_INSTRUCTIONS).slice(
          0,
          COMMENT_AI_MAX_CHARS,
        ),
        publicDmNotice: settingsQuery.data?.public_dm_notice || DEFAULT_PUBLIC_DM_NOTICE,
        sendPublicDmNotice: settingsQuery.data?.send_public_dm_notice !== false,
        delaySeconds: settingsQuery.data?.delay_seconds ?? 5,
      });
      onClose();
    } catch {
      // Toast notification is handled by useSaveCommentAutomationSettings
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-base">
          <Bot className="h-4 w-4 text-primary" />
          Configure Comment Automation
        </DialogTitle>
        <DialogDescription className="text-xs">
          Manage automated comment replies and private inbox responses for{" "}
          <span className="font-semibold text-foreground">{account.display_name}</span>.
        </DialogDescription>
      </DialogHeader>

      {!isInitialized && settingsQuery.isLoading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="py-1">
          <ChannelCommentSettings
            channelLabel={account.display_name}
            channelProvider={account.provider}
            isEnabled={isEnabled}
            onEnabledChange={setIsEnabled}
            instructions={instructions}
            onInstructionsChange={setInstructions}
            isPending={saveMutation.isPending}
            channelOff={channelOff} // [FEATURE · Ahasanul]
          />
          {channelOff && (
            <div className="mt-2 flex justify-end">
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link to="/ai">Turn on channel</Link>
              </Button>
            </div>
          )}
        </div>
      )}

      <DialogFooter className="flex items-center justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          onClick={onClose}
          disabled={saveMutation.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={handleSave}
          disabled={saveMutation.isPending || (!isInitialized && settingsQuery.isLoading)}
        >
          {saveMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <UserRound className="h-3.5 w-3.5" />
          )}
          Save & deploy
        </Button>
      </DialogFooter>
    </>
  );
}

export function ChannelCommentDialog({
  open,
  onOpenChange,
  workspaceId,
  account,
}: ChannelCommentDialogProps) {
  if (!account) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[620px]">
        <ChannelCommentDialogBody
          key={account.id}
          account={account}
          workspaceId={workspaceId}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

