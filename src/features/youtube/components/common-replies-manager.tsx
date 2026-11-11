import { useState } from "react";
import { Plus, Trash2, Edit3, MessageSquareReply, Sparkles, CheckCircle2, HelpCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
            ডিফল্ট ও কাস্টম কমন রিপ্লাই (Canned Instant Answers)
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            দর্শকদের সাধারণ প্রশ্নের (দাম, ঠিকানা, সালাম, অর্ডার) জন্য তৈরি করা ফিক্সড উত্তর। কি-ওয়ার্ড মিললে সঙ্গে সঙ্গে উত্তর চলে যাবে—০ টোকেন খরচ।
          </p>
        </div>
        <Button onClick={openCreateDialog} size="sm" className="gap-1.5 h-8 text-xs shrink-0 bg-red-600 hover:bg-red-700 text-white">
          <Plus className="h-3.5 w-3.5" />
          নতুন কমন রিপ্লাই যোগ করুন
        </Button>
      </div>

      {/* Live "Try it" Preview Box */}
      <Card className="border-dashed border-border/80 bg-muted/20">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              টেস্ট করুন (Live Reply Matcher)
            </Label>
            <span className="text-[11px] text-muted-foreground">এখানে যেকোনো কমেন্ট লিখে পরীক্ষা করুন</span>
          </div>
          <div className="flex gap-2">
            <Input
              value={testComment}
              onChange={(e) => setTestComment(e.target.value)}
              placeholder="যেমন: 'দাম কত?', 'ভাইয়া শোরুম কোথায়?', 'ভিডিওটা অনেক সুন্দর হইছে'..."
              className="h-8 text-xs bg-background"
            />
            {testComment && (
              <Button variant="ghost" size="sm" onClick={() => setTestComment("")} className="h-8 text-xs">
                ক্লিয়ার
              </Button>
            )}
          </div>

          {testComment.trim() && (
            <div className="p-3 rounded-lg border text-xs">
              {testMatch ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    ম্যাচ হয়েছে! টেমপ্লেট: <span className="font-semibold">{testMatch.reply.title}</span> (কি-ওয়ার্ড: "{testMatch.matchedKeyword}")
                  </div>
                  <div className="p-2 rounded bg-muted/50 text-foreground border border-border/40 font-sans">
                    {testMatch.reply.reply_text}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <HelpCircle className="h-4 w-4 text-amber-500" />
                  কোনো কমন রিপ্লাই কি-ওয়ার্ডের সাথে মেলেনি। এটি স্বয়ংক্রিয়ভাবে চ্যানেলের নির্দিষ্ট <strong>এআই পারসোনা</strong> দিয়ে উত্তর তৈরি করবে।
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Replies List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center py-8 text-xs text-muted-foreground">লোড হচ্ছে...</div>
        ) : replies.length === 0 ? (
          <div className="text-center py-10 border border-dashed rounded-lg text-xs text-muted-foreground">
            এখনো কোনো কমন রিপ্লাই নেই। উপরে বাটন দিয়ে নতুন কমন রিপ্লাই যোগ করুন।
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
                            ডিফল্ট
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[10px] h-4">
                          {channelName ? `চ্যানেল: ${channelName}` : "সব চ্যানেল"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] h-4 text-muted-foreground">
                          {reply.match_mode === "short_message" ? "সংক্ষিপ্ত মেসেজে" : "মেসেজের যেকোনো স্থানে"}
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
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTargetId(reply.id)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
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
            <DialogTitle>{editingReply ? "কমন রিপ্লাই এডিট করুন" : "নতুন কমন রিপ্লাই যোগ করুন"}</DialogTitle>
            <DialogDescription className="text-xs">
              দর্শকদের সাধারণ প্রশ্নের জন্য নির্দিষ্ট কি-ওয়ার্ড এবং উত্তর সেট করুন।
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">শিরোনাম / নাম</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: দামের তথ্য, শোরুমের ঠিকানা, ধন্যবাদ..."
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">কোন চ্যানেলে প্রযোজ্য</Label>
                <Select value={channelId} onValueChange={setChannelId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="চ্যানেল সিলেক্ট করুন" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-xs">
                      সব চ্যানেল (Workspace Global)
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
                <Label className="text-xs font-semibold">ম্যাচিং মোড</Label>
                <Select value={matchMode} onValueChange={(val: "short_message" | "anywhere") => setMatchMode(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="মোড সিলেক্ট করুন" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="short_message" className="text-xs">
                      সংক্ষিপ্ত প্রশ্নে (Short message only)
                    </SelectItem>
                    <SelectItem value="anywhere" className="text-xs">
                      মেসেজের যেকোনো স্থানে (Anywhere)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">কি-ওয়ার্ডসমূহ (কমা দিয়ে আলাদা করুন)</Label>
              <Input
                value={keywordsStr}
                onChange={(e) => setKeywordsStr(e.target.value)}
                placeholder="যেমন: দাম কত, price, কত টাকা, rate, dam koto"
                className="h-9 text-xs font-mono"
              />
              <p className="text-[11px] text-muted-foreground">
                বাংলা বা ইংরেজি যেকোনো হরফে লিখুন। বড়/ছোট হাতের অক্ষর এবং বিরামচিহ্ন স্বয়ংক্রিয়ভাবে হ্যান্ডেল করা হয়।
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">স্বয়ংক্রিয় রিপ্লাই মেসেজ</Label>
              <Textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="দর্শকের কমেন্টে যে উত্তরটি পাঠানো হবে..."
                className="text-xs leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between p-2 rounded border bg-muted/20">
              <span className="text-xs font-medium">এই রিপ্লাইটি সক্রিয় রাখুন</span>
              <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)} className="text-xs">
              বাতিল
            </Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={saveReply.isPending || !title.trim() || !keywordsStr.trim() || !replyText.trim()}
              className="text-xs bg-red-600 hover:bg-red-700 text-white"
            >
              {saveReply.isPending ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTargetId} onOpenChange={(open) => !open && setDeleteTargetId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>কমন রিপ্লাই ডিলিট করতে চান?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              এই কমন রিপ্লাইটি ডিলিট করলে দর্শকরা আর এই নির্দিষ্ট কি-ওয়ার্ডের জন্য স্বয়ংক্রিয় উত্তর পাবে না।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs">বাতিল</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTargetId) {
                  deleteReply.mutate({ workspaceId, replyId: deleteTargetId });
                  setDeleteTargetId(null);
                }
              }}
              className="text-xs bg-destructive hover:bg-destructive/90"
            >
              ডিলিট করুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

