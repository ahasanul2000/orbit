import { useEffect, useState } from "react";
import { Bot, MessageSquare, Send, Sparkles, Sliders, CheckCircle2, AlertCircle, Cpu } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAvailableModels, normalizeAgentModel } from "@/hooks/use-agents";
import {
  useCommentAutomationSettings,
  useSaveCommentAutomationSettings,
} from "@/hooks/use-comments";
import type { ConnectedAccount } from "@/lib/comments.functions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: ConnectedAccount[];
  workspaceId: string;
  defaultAccountId?: string | null;
};

export function CommentAutomationDialog({ open, onOpenChange, accounts, workspaceId, defaultAccountId }: Props) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    (defaultAccountId && accounts.some((a) => a.id === defaultAccountId) ? defaultAccountId : accounts[0]?.id) || "",
  );
  const availableModels = useAvailableModels();

  // Update selected account when accounts change or when dialog opens with a defaultAccountId
  useEffect(() => {
    if (defaultAccountId && accounts.some((a) => a.id === defaultAccountId)) {
      setSelectedAccountId(defaultAccountId);
    } else if (!selectedAccountId && accounts.length > 0) {
      setSelectedAccountId(accounts[0].id);
    }
  }, [accounts, defaultAccountId, open]);

  const activeAccount = accounts.find((a) => a.id === selectedAccountId);
  const settingsQuery = useCommentAutomationSettings(selectedAccountId || null);
  const saveMutation = useSaveCommentAutomationSettings();

  const [isEnabled, setIsEnabled] = useState(false);
  const [model, setModel] = useState<string>("");
  const [mode, setMode] = useState<"public_thread" | "private_dm">("public_thread");
  const [customInstructions, setCustomInstructions] = useState("");
  const [publicDmNotice, setPublicDmNotice] = useState(
    "Thank you for your comment! We have sent you a private message in your inbox, please check it out 😊",
  );
  const [sendPublicDmNotice, setSendPublicDmNotice] = useState(true);
  const [delaySeconds, setDelaySeconds] = useState(5);

  // Sync settings when loaded
  useEffect(() => {
    if (settingsQuery.data) {
      const s = settingsQuery.data;
      setIsEnabled(!!s.is_enabled);
      setModel(s.model ? normalizeAgentModel(s.model) : availableModels[0]?.value || "");
      setMode((s.mode as any) || "public_thread");
      setCustomInstructions(s.custom_instructions || "");
      setPublicDmNotice(
        s.public_dm_notice ||
          "Thank you for your comment! We have sent you a private message in your inbox, please check it out 😊",
      );
      setSendPublicDmNotice(s.send_public_dm_notice !== false);
      setDelaySeconds(s.delay_seconds ?? 5);
    } else {
      setIsEnabled(false);
      setModel(availableModels[0]?.value || "");
      setMode("public_thread");
      setCustomInstructions("");
      setPublicDmNotice(
        "Thank you for your comment! We have sent you a private message in your inbox, please check it out 😊",
      );
      setSendPublicDmNotice(true);
      setDelaySeconds(5);
    }
  }, [settingsQuery.data, selectedAccountId, availableModels]);

  async function handleSave() {
    if (!selectedAccountId) return;
    await saveMutation.mutateAsync({
      workspaceId,
      integrationId: selectedAccountId,
      isEnabled,
      mode,
      model: model || null,
      customInstructions,
      publicDmNotice,
      sendPublicDmNotice,
      delaySeconds,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">AI Comment Automation Settings</DialogTitle>
              <DialogDescription className="text-xs">
                Configure automated AI responses for each Facebook Page and Instagram Account.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {accounts.length > 1 && (
          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-medium text-muted-foreground">Select Social Account</Label>
            <div className="flex flex-wrap gap-2">
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccountId(acc.id)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    selectedAccountId === acc.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card hover:bg-muted/50 text-foreground"
                  }`}
                >
                  <span className="capitalize">{acc.provider}</span>
                  <span className="font-semibold">{acc.display_name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeAccount && (
          <div className="space-y-5 py-2">
            {/* Enable toggle */}
            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">Enable Comment Automation</span>
                  <Badge variant={isEnabled ? "default" : "secondary"} className="text-[10px]">
                    {isEnabled ? "Active" : "Disabled"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Allow AI to automatically answer or DM customers who comment on {activeAccount.display_name}.
                </p>
              </div>
              <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
            </div>

            {/* Model Selection */}
            <div className="space-y-1.5 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-primary" />
                  <Label htmlFor="comment-ai-model" className="text-xs font-semibold text-foreground">
                    AI Model
                  </Label>
                </div>
                <span className="text-[11px] text-muted-foreground">Select Provider / Model</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Choose the AI model used to generate comment replies and direct messages for this page.
              </p>
              <div className="pt-1">
                <Select value={model} onValueChange={setModel}>
                  <SelectTrigger id="comment-ai-model" className="h-9 text-xs">
                    <SelectValue placeholder="Select AI Model" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableModels.map((m) => (
                      <SelectItem key={m.value} value={m.value} className="text-xs">
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Mode selection */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Automation Mode
              </Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div
                  onClick={() => setMode("public_thread")}
                  className={`relative flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition ${
                    mode === "public_thread"
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border bg-card hover:bg-muted/30"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-primary" />
                      <span className="text-sm font-semibold text-foreground">Mode 1: Public Thread</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Continuous conversation in public comments. When a customer comments, AI replies. If they reply back, AI continues the conversation in the thread.
                    </p>
                  </div>
                  {mode === "public_thread" && (
                    <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Selected
                    </div>
                  )}
                </div>

                <div
                  onClick={() => setMode("private_dm")}
                  className={`relative flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition ${
                    mode === "private_dm"
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border bg-card hover:bg-muted/30"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Send className="h-4 w-4 text-primary" />
                      <span className="text-sm font-semibold text-foreground">Mode 2: Private Direct Message</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Direct Message to customer's inbox. AI sends a private DM to the customer and optionally posts an auto-reply notice on the comment.
                    </p>
                  </div>
                  {mode === "private_dm" && (
                    <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Selected
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Option 2: Page-Specific Instructions */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="custom-instructions" className="text-xs font-semibold text-foreground">
                  Page-Specific AI Instructions
                </Label>
                <span className="text-[11px] text-muted-foreground">Option 2</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Provide custom guidelines, product pricing, or tone specifically for {activeAccount.display_name}.
              </p>
              <Textarea
                id="custom-instructions"
                rows={4}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="e.g., You represent our brand on this page. When customers ask about price, answer with standard catalog prices or invite them to order through our website. Keep comments concise, warm, and professional."
                className="text-xs leading-relaxed"
              />
            </div>

            {/* Mode 2 options */}
            {mode === "private_dm" && (
              <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold text-foreground">Post Public Notice on Comment</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Leaves a friendly public comment notifying the customer to check their inbox.
                    </p>
                  </div>
                  <Switch checked={sendPublicDmNotice} onCheckedChange={setSendPublicDmNotice} />
                </div>

                {sendPublicDmNotice && (
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="public-dm-notice" className="text-xs text-muted-foreground">
                      Public Notice Template
                    </Label>
                    <Input
                      id="public-dm-notice"
                      value={publicDmNotice}
                      onChange={(e) => setPublicDmNotice(e.target.value)}
                      placeholder="Thank you for your comment! We have sent you a private message..."
                      className="h-9 text-xs"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      You can use <code className="text-primary">&#123;customer_name&#125;</code> as a variable.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Delay setting */}
            <div className="space-y-2 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="delay-sec" className="text-xs font-semibold text-foreground">
                    Response Delay
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Simulates natural human response time to prevent Meta bot spam triggers.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    id="delay-sec"
                    type="number"
                    min={0}
                    max={60}
                    value={delaySeconds}
                    onChange={(e) => setDelaySeconds(Number(e.target.value) || 0)}
                    className="h-8 w-16 text-center text-xs"
                  />
                  <span className="text-xs text-muted-foreground">sec</span>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? "Saving..." : "Save Configuration"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
