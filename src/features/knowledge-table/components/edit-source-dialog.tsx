// [KNOWLEDGE-TABLE · Ahasanul] Edit a knowledge source. A link is read again
// every day, so its text can't be edited here: only its title and URL.
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { useUpdateSource, type KnowledgeSource } from "@/hooks/use-knowledge";

function isUrl(value: string) {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

const TEXT_LABEL: Record<string, string> = {
  image: "Description",
  document: "Text from the file",
};

export function EditSourceDialog({
  source,
  onClose,
}: {
  source: KnowledgeSource | null;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const update = useUpdateSource();

  useEffect(() => {
    if (!source) return;
    setTitle(source.title);
    setUrl(source.url ?? "");
    setContent(source.content ?? "");
  }, [source]);

  const isLink = source?.kind === "website";

  async function save() {
    if (!source) return;
    if (!title.trim()) {
      toast.error("Give it a title");
      return;
    }
    if (isLink && !isUrl(url.trim())) {
      toast.error("Enter a full URL, starting with https://");
      return;
    }
    if (!isLink && !content.trim()) {
      toast.error("Content required");
      return;
    }
    // Only what changed: new text or a new link is indexed again, a new title isn't.
    const changes: { title?: string; url?: string; content?: string } = {};
    if (title.trim() !== source.title) changes.title = title.trim();
    if (isLink && url.trim() !== source.url) changes.url = url.trim();
    if (!isLink && content.trim() !== (source.content ?? "").trim())
      changes.content = content.trim();
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync({ id: source.id, ...changes });
      toast.success("Source updated");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  }

  return (
    <Dialog open={!!source} onOpenChange={(open) => !open && !update.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit source</DialogTitle>
          <DialogDescription>
            Your agents use the new version as soon as it is saved.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {source?.kind === "image" && source.url && (
            <img
              src={source.url}
              alt={source.title}
              className="max-h-40 rounded-lg border object-contain"
            />
          )}
          <div>
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </div>
          {isLink ? (
            <div>
              <Label>URL</Label>
              <Input value={url} onChange={(e) => setUrl(e.target.value)} />
              <p className="mt-1 text-[11px] text-muted-foreground">
                The text comes from this link and is read again every day.
              </p>
            </div>
          ) : (
            <div>
              <Label>{TEXT_LABEL[source?.kind ?? ""] ?? "Content"}</Label>
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="h-[55vh] min-h-64 text-sm leading-relaxed"
                maxLength={200000}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
