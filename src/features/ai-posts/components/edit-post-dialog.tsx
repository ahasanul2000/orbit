import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { readImageFile, useGeneratePostImage, useUploadPostImage, type PostPatch } from "../hooks";
import {
  MAX_CAPTION_LENGTH,
  PLATFORMS,
  PLATFORM_LABELS,
  platformProblem,
  type AiPost,
  type Platform,
  type PostAccount,
} from "../types";
import { downloadName, fromLocalInput, toLocalInput } from "./format";
import { PlatformIcon } from "./platform-icon";

export function EditPostDialog({
  post,
  accounts,
  saving,
  onOpenChange,
  onSave,
}: {
  post: AiPost | null;
  accounts: PostAccount[];
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (patch: PostPatch, opts: { approve: boolean }) => Promise<void>;
}) {
  const [caption, setCaption] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imagePrompt, setImagePrompt] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>(["facebook"]);
  const [when, setWhen] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);

  const generate = useGeneratePostImage();
  const upload = useUploadPostImage();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!post) return;
    setCaption(post.caption);
    setImageUrl(post.image_url);
    setImagePrompt(post.image_prompt ?? "");
    setPlatforms(post.platforms);
    setWhen(toLocalInput(post.scheduled_at));
    setAccountId(post.account_id ?? (accounts.length === 1 ? accounts[0].id : null));
    // Only when a different post opens: a background refetch must not wipe
    // what the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  const busyImage = generate.isPending || upload.isPending;
  const problem = platformProblem(platforms, Boolean(imageUrl));
  const scheduledIso = fromLocalInput(when);
  const inPast = scheduledIso ? new Date(scheduledIso) <= new Date() : false;
  const alreadyLive = post ? PLATFORMS.filter((p) => post.results?.[p]?.ok) : [];

  function togglePlatform(p: Platform, on: boolean) {
    setPlatforms((current) =>
      on ? [...new Set([...current, p])] : current.filter((x) => x !== p),
    );
  }

  async function regenerate() {
    const prompt = imagePrompt.trim() || caption.slice(0, 400);
    if (prompt.length < 3) {
      toast.error("Describe the picture you want first.");
      return;
    }
    try {
      const { image_url } = await generate.mutateAsync(prompt);
      setImageUrl(image_url);
      setImagePrompt(prompt);
      toast.success("New image ready");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the image");
    }
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    try {
      const { image_url } = await upload.mutateAsync(await readImageFile(file));
      setImageUrl(image_url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't upload the image");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save(approve: boolean) {
    if (!caption.trim()) {
      toast.error("The post needs some text.");
      return;
    }
    if (approve && problem) {
      toast.error(problem);
      return;
    }
    if (approve && (!scheduledIso || inPast)) {
      toast.error("Pick a future date and time to approve this post.");
      return;
    }
    await onSave(
      {
        caption: caption.trim(),
        image_url: imageUrl,
        image_prompt: imagePrompt.trim() || null,
        platforms,
        scheduled_at: scheduledIso,
        account_id: accountId,
      },
      { approve },
    );
  }

  return (
    <Dialog open={!!post} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit post</DialogTitle>
          <DialogDescription>
            {post?.status === "scheduled"
              ? "Saving changes moves this post back to Draft, so it needs approving again."
              : "Change anything you like, then save it as a draft or approve it."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-[260px_1fr]">
          {/* Image */}
          <div className="space-y-2">
            <Label>Image</Label>
            <div className="relative overflow-hidden rounded-lg border bg-muted">
              {imageUrl ? (
                <img src={imageUrl} alt="" className="aspect-square w-full object-cover" />
              ) : (
                <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                  <ImagePlus className="h-8 w-8" />
                  <span className="text-xs">No image</span>
                </div>
              )}
              {busyImage && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80 text-xs">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {generate.isPending ? "Drawing… up to 30 seconds" : "Uploading…"}
                </div>
              )}
            </div>
            <Textarea
              value={imagePrompt}
              onChange={(e) => setImagePrompt(e.target.value)}
              rows={3}
              placeholder="Describe the picture, e.g. a red motorbike on a city street at sunset"
              className="text-xs"
              disabled={busyImage}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="gap-1.5"
                onClick={regenerate}
                disabled={busyImage}
              >
                <Sparkles className="h-3.5 w-3.5" /> {imageUrl ? "New AI image" : "AI image"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => fileRef.current?.click()}
                disabled={busyImage}
              >
                <Upload className="h-3.5 w-3.5" /> Upload
              </Button>
              {imageUrl && (
                <>
                  <Button size="sm" variant="outline" className="gap-1.5" asChild>
                    <a href={imageUrl} download={downloadName(imageUrl)}>
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-1.5 text-destructive hover:text-destructive"
                    onClick={() => setImageUrl(null)}
                    disabled={busyImage}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </Button>
                </>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </div>

          {/* Text and settings */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="ai-post-caption">Text</Label>
                <span
                  className={cn(
                    "text-xs text-muted-foreground",
                    caption.length > MAX_CAPTION_LENGTH && "text-destructive",
                  )}
                >
                  {caption.length}/{MAX_CAPTION_LENGTH}
                </span>
              </div>
              <Textarea
                id="ai-post-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION_LENGTH))}
                rows={10}
                className="text-sm leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Post to</Label>
              <div className="flex flex-wrap gap-4">
                {PLATFORMS.map((p) => (
                  <label key={p} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={platforms.includes(p)}
                      onCheckedChange={(v) => togglePlatform(p, v === true)}
                    />
                    <PlatformIcon platform={p} className="h-4 w-4" /> {PLATFORM_LABELS[p]}
                  </label>
                ))}
              </div>
              {problem && <p className="text-xs text-warning">{problem}</p>}
              {alreadyLive.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Already live on {alreadyLive.map((p) => PLATFORM_LABELS[p]).join(" and ")} — it
                  won't be posted there again.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-post-when">Date & time</Label>
                <Input
                  id="ai-post-when"
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
                {inPast && <p className="text-xs text-warning">This time has passed.</p>}
              </div>
              {accounts.length > 1 && (
                <div className="space-y-1.5">
                  <Label>Facebook Page</Label>
                  <Select value={accountId ?? ""} onValueChange={(v) => setAccountId(v || null)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a Page" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.page_name ?? a.page_id}
                          {a.ig_username ? ` · @${a.ig_username}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="outline" onClick={() => save(false)} disabled={saving || busyImage}>
            Save as draft
          </Button>
          <Button onClick={() => save(true)} disabled={saving || busyImage}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Save & approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
