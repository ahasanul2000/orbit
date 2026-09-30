import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Download, ImagePlus, Loader2, Plug, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { readImageFile, useGeneratePostImage, useUploadPostImage, type PostPatch } from "../hooks";
import {
  MAX_CAPTION_LENGTH,
  PLATFORMS,
  PLATFORM_LABELS,
  STATUS_LABELS,
  platformProblem,
  type AiPost,
  type Platform,
  type PostTarget,
} from "../types";
import { DateTimePicker } from "./date-time-picker";
import { downloadName } from "./format";
import { PageChoiceList } from "./page-picker";
import { PlatformIcon } from "./platform-icon";

function SectionLabel({
  children,
  hint,
  htmlFor,
}: {
  children: React.ReactNode;
  hint?: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
      <Label htmlFor={htmlFor} className="text-sm font-semibold">
        {children}
      </Label>
      {hint}
    </div>
  );
}

export function EditPostDialog({
  post,
  targets,
  saving,
  onOpenChange,
  onSave,
}: {
  post: AiPost | null;
  targets: PostTarget[];
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (patch: PostPatch, opts: { approve: boolean }) => Promise<void>;
}) {
  const [caption, setCaption] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imagePrompt, setImagePrompt] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>(["facebook"]);
  const [when, setWhen] = useState<string | null>(null);
  const [pageIds, setPageIds] = useState<string[]>([]);

  const generate = useGeneratePostImage();
  const upload = useUploadPostImage();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!post) return;
    setCaption(post.caption);
    setImageUrl(post.image_url);
    setImagePrompt(post.image_prompt ?? "");
    setPlatforms(post.platforms);
    setWhen(post.scheduled_at);
    setPageIds(post.page_ids.length ? post.page_ids : targets[0] ? [targets[0].page_id] : []);
    // Only when a different post opens: a background refetch must not wipe
    // what the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  const busyImage = generate.isPending || upload.isPending;
  const problem = platformProblem(platforms, Boolean(imageUrl));
  const inPast = when ? new Date(when) <= new Date() : false;
  // "Page · Facebook" for everything this post already published.
  const alreadyLive = post
    ? Object.entries(post.results ?? {})
        .filter(([, r]) => r.ok)
        .map(([key, r]) => {
          const platform = key.split(":").pop() as Platform;
          return r.page_name
            ? `${r.page_name} · ${PLATFORM_LABELS[platform]}`
            : PLATFORM_LABELS[platform];
        })
    : [];
  const nearLimit = caption.length > MAX_CAPTION_LENGTH * 0.9;

  function togglePlatform(p: Platform) {
    setPlatforms((current) =>
      current.includes(p) ? current.filter((x) => x !== p) : [...current, p],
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
    if (approve && (!when || inPast)) {
      toast.error("Pick a future date and time to approve this post.");
      return;
    }
    await onSave(
      {
        caption: caption.trim(),
        image_url: imageUrl,
        image_prompt: imagePrompt.trim() || null,
        platforms,
        scheduled_at: when,
        page_ids: pageIds,
      },
      { approve },
    );
  }

  return (
    <Dialog open={!!post} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-5xl">
        {/* Header */}
        <div className="flex items-start gap-3 border-b px-4 py-4 pr-12 sm:px-6 sm:py-5 sm:pr-14">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-lg">Edit post</DialogTitle>
              {post && (
                <Badge variant="secondary" className="font-medium">
                  {STATUS_LABELS[post.status]}
                </Badge>
              )}
            </div>
            <DialogDescription className="mt-1">
              {post?.status === "scheduled"
                ? "Saving changes moves this post back to Draft, so it needs approving again."
                : "Change anything you like, then save it as a draft or approve it."}
            </DialogDescription>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-6 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 md:gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* Left: image */}
          <section className="flex flex-col">
            <SectionLabel>Image</SectionLabel>
            <div className="group relative overflow-hidden rounded-xl border bg-muted/50">
              {imageUrl ? (
                <img src={imageUrl} alt="" className="aspect-square w-full object-cover" />
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busyImage}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-3 text-muted-foreground transition-colors hover:bg-muted"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-background shadow-soft">
                    <ImagePlus className="h-6 w-6" />
                  </span>
                  <span className="text-sm font-medium text-foreground">No image yet</span>
                  <span className="max-w-[220px] text-center text-xs">
                    Let AI draw one from the description below, or upload your own.
                  </span>
                </button>
              )}

              {imageUrl && !busyImage && (
                <div className="absolute right-2 top-2 flex gap-1.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
                  <Button size="icon" variant="secondary" className="h-8 w-8 shadow-soft" asChild>
                    <a
                      href={imageUrl}
                      download={downloadName(imageUrl)}
                      aria-label="Download image"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                  </Button>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="h-8 w-8 text-destructive shadow-soft hover:text-destructive"
                    onClick={() => setImageUrl(null)}
                    aria-label="Remove image"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}

              {busyImage && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/85 text-sm">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  {generate.isPending ? "Drawing… up to 30 seconds" : "Uploading…"}
                </div>
              )}
            </div>

            <div className="mt-4">
              <SectionLabel htmlFor="ai-post-image-prompt">Describe the image</SectionLabel>
              <Textarea
                id="ai-post-image-prompt"
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                rows={3}
                placeholder="e.g. A red motorbike on a city street at sunset"
                className="resize-none text-sm"
                disabled={busyImage}
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button className="gap-1.5" onClick={regenerate} disabled={busyImage}>
                <Sparkles className="h-4 w-4" /> {imageUrl ? "New AI image" : "Create with AI"}
              </Button>
              <Button
                variant="outline"
                className="gap-1.5"
                onClick={() => fileRef.current?.click()}
                disabled={busyImage}
              >
                <Upload className="h-4 w-4" /> Upload
              </Button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </section>

          {/* Right: text and settings */}
          <section className="flex flex-col gap-6">
            <div className="flex flex-1 flex-col">
              <SectionLabel
                htmlFor="ai-post-caption"
                hint={
                  <span
                    className={cn(
                      "text-xs tabular-nums text-muted-foreground",
                      nearLimit && "text-warning",
                    )}
                  >
                    {caption.length.toLocaleString()} / {MAX_CAPTION_LENGTH.toLocaleString()}
                  </span>
                }
              >
                Text
              </SectionLabel>
              <Textarea
                id="ai-post-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION_LENGTH))}
                className="min-h-[260px] flex-1 resize-none text-sm leading-relaxed"
              />
            </div>

            <div>
              <SectionLabel>Post to</SectionLabel>
              <div className="grid grid-cols-2 gap-3">
                {PLATFORMS.map((p) => {
                  const on = platforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlatform(p)}
                      aria-pressed={on}
                      className={cn(
                        "flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        on
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "hover:bg-muted/50",
                      )}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-background shadow-soft">
                        <PlatformIcon platform={p} className="h-5 w-5" />
                      </span>
                      <span className="flex-1 text-sm font-medium">{PLATFORM_LABELS[p]}</span>
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full border",
                          on && "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {on && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
              {problem && <p className="mt-2 text-xs text-warning">{problem}</p>}
              {alreadyLive.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Already live on {alreadyLive.join(", ")} — it won't be posted there again.
                </p>
              )}
            </div>

            {/* Always shown, so it's clear where the post will go. */}
            <div>
              <SectionLabel
                hint={
                  targets.length > 1 ? (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {pageIds.length} of {targets.length} selected
                      <button
                        type="button"
                        className="font-medium text-primary hover:underline"
                        onClick={() =>
                          setPageIds(
                            pageIds.length === targets.length
                              ? [targets[0].page_id]
                              : targets.map((t) => t.page_id),
                          )
                        }
                      >
                        {pageIds.length === targets.length ? "Clear" : "Select all"}
                      </button>
                    </span>
                  ) : targets.length === 1 ? (
                    <span className="text-xs text-muted-foreground">Your only connected Page</span>
                  ) : null
                }
              >
                {targets.length > 1 ? "Facebook Pages" : "Facebook Page"}
              </SectionLabel>
              {targets.length === 0 ? (
                <div className="flex items-start gap-3 rounded-lg border border-dashed px-3 py-3 text-sm">
                  <Plug className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">No Page connected</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Connect one in{" "}
                      <Link
                        to="/settings"
                        search={{ tab: "integrations" }}
                        className="font-medium text-primary hover:underline"
                      >
                        Settings → Integrations
                      </Link>
                      . Save this post as a draft first so nothing is lost.
                    </p>
                  </div>
                </div>
              ) : (
                <PageChoiceList targets={targets} value={pageIds} onChange={setPageIds} />
              )}
            </div>

            <div>
              <SectionLabel>Date & time</SectionLabel>
              <DateTimePicker value={when} onChange={setWhen} />
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 border-t bg-muted/30 px-4 py-3 sm:px-6 sm:py-4">
          <p className="mr-auto hidden text-xs text-muted-foreground md:block">
            Approved posts go out automatically at the chosen time.
          </p>
          <Button
            variant="ghost"
            className="hidden sm:inline-flex"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            className="flex-1 sm:flex-none"
            onClick={() => save(false)}
            disabled={saving || busyImage}
          >
            Save as draft
          </Button>
          <Button
            onClick={() => save(true)}
            disabled={saving || busyImage}
            className="flex-1 gap-1.5 sm:flex-none"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Save & approve
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
