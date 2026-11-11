import { useState } from "react";
import { Plus, Trash2, Edit3, MessageSquareReply, Sparkles, CheckCircle2, HelpCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
} from "@/components/ui/alert-dialog";
import { type YouTubeCommonReply, type YouTubeChannel } from "../types";
import { useSaveYoutubeCommonReply, useDeleteYoutubeCommonReply } from "../hooks";
import { findMatchingYouTubeCommonReply } from "../match";

export function CommonRepliesManager({
  workspaceId,
  channels,
  replies,
  isLoading,
}: {
  workspaceId: string;
  channels: YouTubeChannel[];
  replies: YouTubeCommonReply[];
  isLoading: boolean;
}) {
  const saveReply = useSaveYoutubeCommonReply();
  const deleteReply = useDeleteYoutubeCommonReply();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingReply, setEditingReply] = useState<YouTubeCommonReply | null>(null);

  // Form State
  const [title, setTitle] = useState("");
  const [channelId, setChannelId] = useState<string>("all");
  const [keywordsStr, setKeywordsStr] = useState("");
  const [replyText, setReplyText] = useState("");
  const [matchMode, setMatchMode] = useState<"short_message" | "anywhere">("short_message");
  const [isEnabled, setIsEnabled] = useState(true);

  // Delete State
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Live "Try it" tester
  const [testComment, setTestComment] = useState("");

  const openCreateDialog = () => {
    setEditingReply(null);
    setTitle("");
    setChannelId("all");
    setKeywordsStr("");
    setReplyText("");
    setMatchMode("short_message");
    setIsEnabled(true);
    setDialogOpen(true);
  };

  const openEditDialog = (reply: YouTubeCommonReply) => {
    setEditingReply(reply);
    setTitle(reply.title);
    setChannelId(reply.channel_id || "all");
    setKeywordsStr(reply.keywords.join(", "));
    setReplyText(reply.reply_text);
    setMatchMode(reply.match_mode);
    setIsEnabled(reply.is_enabled);
    setDialogOpen(true);
  };

  const handleSubmit = () => {
    const keywords = keywordsStr
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (!title.trim() || keywords.length === 0 || !replyText.trim()) return;

    saveReply.mutate(
      {
        id: editingReply?.id,
        workspaceId,
        channelId: channelId === "all" ? null : channelId,
        title: title.trim(),
        keywords,
        reply_text: replyText.trim(),
        match_mode: matchMode,
        is_enabled: isEnabled,
      },
      {
        onSuccess: () => setDialogOpen(false),
      }
    );
  };

  const handleToggle = (reply: YouTubeCommonReply, enabled: boolean) => {
    saveReply.mutate({
      id: reply.id,
      workspaceId,
      channelId: reply.channel_id,
      title: reply.title,
      keywords: reply.keywords,
      reply_text: reply.reply_text,
      match_mode: reply.match_mode,
      is_enabled: enabled,
    });
  };

  // Test match calculation
  const testMatch = testComment.trim()
    ? findMatchingYouTubeCommonReply(testComment, replies)
    : null;

  return (
    <div className="space-y-6">
      {/* Top Banner & Action */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-gradient-to-r from-red-500/10 via-amber-500/5 to-transparent border border-red-500/20">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <MessageSquareReply className="h-4 w-4 text-red-500" />
            Canned &amp; Instant Common Replies
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Predefined answers for common viewer questions (pricing, location, greetings, orders). Triggers instantly when keywords match without consuming AI credits.
          </p>
        </div>
        <Button
          onClick={openCreateDialog}
          size="sm"
          className="gap-1.5 h-8 text-xs shrink-0 bg-red-600 hover:bg-red-700 text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          + Add Common Reply
        </Button>
      </div>

      {/* Live "Try it" Preview Box */}
      <Card className="border-dashed border-border/80 bg-muted/20">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Live Reply Matcher &amp; Tester
            </Label>
            <span className="text-[11px] text-muted-foreground">Type any sample viewer comment to test matching</span>
          </div>
          <div className="flex gap-2">
            <Input
              value={testComment}
              onChange={(e) => setTestComment(e.target.value)}
              placeholder="e.g. 'What is the price?', 'Where is your showroom?', 'Great video!'..."
              className="h-8 text-xs bg-background"
            />
            {testComment && (
              <Button variant="ghost" size="sm" onClick={() => setTestComment("")} className="h-8 text-xs">
                Clear
              </Button>
            )}
          </div>

          {testComment.trim() && (
            <div className="p-3 rounded-lg border text-xs">
              {testMatch ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    Matched template: <span className="font-semibold">{testMatch.reply.title}</span> (Keyword: &ldquo;{testMatch.matchedKeyword}&rdquo;)
                  </div>
                  <div className="p-2 rounded bg-muted/50 text-foreground border border-border/40 font-sans">
                    {testMatch.reply.reply_text}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <HelpCircle className="h-4 w-4 text-amber-500" />
                  No canned keyword matched. This comment will automatically be answered by the channel&apos;s assigned <strong>AI Persona</strong>.
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Replies List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center py-8 text-xs text-muted-foreground">Loading canned replies...</div>
        ) : replies.length === 0 ? (
          <div className="text-center py-10 border border-dashed rounded-lg text-xs text-muted-foreground">
            No common replies configured yet. Click the button above to add your first canned reply template.
          </div>
        ) : (
          replies.map((reply) => {
            const channelName = channels.find((c) => c.id === reply.channel_id)?.title;
            return (
              <Card key={reply.id} className="border border-border/60 shadow-none hover:border-border transition-colors">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold">{reply.title}</span>
                        {reply.is_system_default && (
                          <Badge variant="secondary" className="text-[10px] h-4">
                            Default
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[10px] h-4">
                          {channelName ? `Channel: ${channelName}` : "All Channels"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] h-4 text-muted-foreground">
                          {reply.match_mode === "short_message" ? "Short query only" : "Anywhere in text"}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {reply.keywords.map((kw, i) => (
                          <span
                            key={i}
                            className="px-1.5 py-0.5 text-[11px] rounded bg-muted text-muted-foreground border border-border/40 font-mono"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={reply.is_enabled}
                        onCheckedChange={(val) => handleToggle(reply, val)}
                        aria-label="Toggle active"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(reply)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                        title="Edit Common Reply"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTargetId(reply.id)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                        title="Delete Common Reply"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="text-xs p-2.5 rounded bg-muted/40 border border-border/40 text-foreground leading-relaxed font-sans">
                    {reply.reply_text}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>{editingReply ? "Edit Common Reply" : "Add New Common Reply"}</DialogTitle>
            <DialogDescription className="text-xs">
              Configure trigger keywords and automated canned reply text for frequent questions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Title / Label</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Pricing Information, Showroom Address, Greeting..."
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Channel Scope</Label>
                <Select value={channelId} onValueChange={setChannelId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select channel" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-xs">
                      All Channels (Workspace Global)
                    </SelectItem>
                    {channels.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Matching Mode</Label>
                <Select value={matchMode} onValueChange={(val: "short_message" | "anywhere") => setMatchMode(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="short_message" className="text-xs">
                      Short question only (Concise queries)
                    </SelectItem>
                    <SelectItem value="anywhere" className="text-xs">
                      Anywhere in comment (Substring)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Keywords (comma-separated)</Label>
              <Input
                value={keywordsStr}
                onChange={(e) => setKeywordsStr(e.target.value)}
                placeholder="e.g. price, cost, rate, how much, dam koto"
                className="h-9 text-xs font-mono"
              />
              <p className="text-[11px] text-muted-foreground">
                Works across English, Bengali, or transliterated keywords. Matches are case-insensitive and ignore punctuation.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Automated Reply Message</Label>
              <Textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="The reply message to be posted on the viewer's comment..."
                className="text-xs leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between p-2 rounded border bg-muted/20">
              <span className="text-xs font-medium">Keep this common reply active</span>
              <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)} className="text-xs">
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={saveReply.isPending || !title.trim() || !keywordsStr.trim() || !replyText.trim()}
              className="text-xs bg-red-600 hover:bg-red-700 text-white"
            >
              {saveReply.isPending ? "Saving..." : "Save Common Reply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTargetId} onOpenChange={(open) => !open && setDeleteTargetId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Common Reply?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Deleting this common reply template will stop instant automated responses for these keywords.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTargetId) {
                  deleteReply.mutate({ workspaceId, replyId: deleteTargetId });
                  setDeleteTargetId(null);
                }
              }}
              className="text-xs bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
