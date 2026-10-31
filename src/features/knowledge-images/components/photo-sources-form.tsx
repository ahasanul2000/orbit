// [KNOWLEDGE-IMAGES · Ahasanul] The knowledge base form for photos: choose or
// drop photos, the AI names and describes each one (with the words printed on
// it), a person checks and corrects that, then they are saved and indexed.
import { useRef, useState, type DragEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CloudUpload, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceId } from "@/lib/orbit-context";
import { cn } from "@/lib/utils";

import { addKnowledgeImage, describeKnowledgeImage } from "../knowledge-images.functions";
import { IMAGE_MAX_SIDE, MAX_IMAGES_AT_ONCE } from "../types";

const ACCEPT = "image/jpeg,image/png,image/webp";
/** Photos described at once; more trips the AI providers' rate limits. */
const PARALLEL = 3;

type Item = {
  key: string;
  name: string;
  dataUrl: string;
  reading: boolean;
  title: string;
  description: string;
  error?: string;
};

/** The photo as a JPEG no larger than IMAGE_MAX_SIDE on its longer side, on
 *  white where it was transparent. A camera photo can be 30 MB; this is
 *  well under 1 MB and still sharp in Messenger. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't read photos.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function PhotoSourcesForm({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const describe = useServerFn(describeKnowledgeImage);
  const add = useServerFn(addKnowledgeImage);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  const patch = (key: string, p: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...p } : it)));

  async function choose(files: File[]) {
    if (!workspaceId) return;
    const room = MAX_IMAGES_AT_ONCE - items.length;
    const picked = files.filter((f) => ACCEPT.split(",").includes(f.type));
    if (picked.length < files.length) toast.error("Only JPG, PNG or WebP photos can be added.");
    if (picked.length > room) toast.error(`Up to ${MAX_IMAGES_AT_ONCE} photos at a time.`);
    const queue = picked.slice(0, Math.max(0, room)).map((file) => ({
      file,
      key: `${file.name}-${file.size}-${Math.random()}`,
    }));
    setItems((list) => [
      ...list,
      ...queue.map(({ file, key }) => ({
        key,
        name: file.name,
        dataUrl: "",
        reading: true,
        title: "",
        description: "",
      })),
    ]);
    const work = async ({ file, key }: (typeof queue)[number]) => {
      try {
        const dataUrl = await shrink(file);
        patch(key, { dataUrl });
        const r = await describe({ data: { workspaceId, dataUrl } });
        patch(key, {
          reading: false,
          title: r.title || file.name.replace(/\.[a-z]+$/i, ""),
          description: r.description,
        });
      } catch (e) {
        patch(key, {
          reading: false,
          title: file.name.replace(/\.[a-z]+$/i, ""),
          error: e instanceof Error ? e.message : "The AI couldn't read this photo.",
        });
      }
    };
    for (let i = 0; i < queue.length; i += PARALLEL) {
      await Promise.all(queue.slice(i, i + PARALLEL).map(work));
    }
  }

  const ready =
    items.length > 0 &&
    items.every((it) => !it.reading && it.dataUrl && it.title.trim() && it.description.trim());

  async function save() {
    if (!workspaceId || !ready) return;
    setSaving(true);
    let saved = 0;
    try {
      for (const it of items) {
        await add({
          data: {
            workspaceId,
            dataUrl: it.dataUrl,
            title: it.title.trim(),
            description: it.description.trim(),
          },
        });
        saved++;
        setItems((list) => list.filter((x) => x.key !== it.key));
      }
      toast.success(saved === 1 ? "Photo added" : `${saved} photos added`);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the photo.");
    } finally {
      setSaving(false);
      if (saved) {
        qc.invalidateQueries({ queryKey: ["knowledge", workspaceId] });
        qc.invalidateQueries({ queryKey: ["agent-sources"] });
      }
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void choose(Array.from(e.dataTransfer.files));
  }

  return (
    <>
      <div>
        <Label>Photos</Label>
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          disabled={saving || items.length >= MAX_IMAGES_AT_ONCE}
          className={cn(
            "mt-1.5 flex w-full flex-col items-center gap-1 rounded-lg border border-dashed p-5 text-center text-sm transition",
            dragging ? "border-primary bg-primary/5" : "hover:bg-secondary/40",
          )}
        >
          <CloudUpload className="h-5 w-5 text-muted-foreground" />
          <span className="font-medium">Drop photos here, or click to choose</span>
          <span className="text-xs text-muted-foreground">
            JPG, PNG or WebP, up to {MAX_IMAGES_AT_ONCE} at a time. Product photos, posters, price
            lists.
          </span>
        </button>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            void choose(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <p className="mt-1 text-[11px] text-muted-foreground">
          The AI reads each photo and writes what it shows and the words on it. Check the name and
          description: the agent answers from them and sends the photo when it fits the question.
        </p>
      </div>

      {items.length > 0 && (
        <div className="max-h-[45vh] space-y-3 overflow-y-auto pr-1">
          {items.map((it) => (
            <div key={it.key} className="flex gap-3 rounded-lg border p-3">
              <div className="grid h-20 w-20 flex-shrink-0 place-items-center overflow-hidden rounded-md bg-secondary">
                {it.dataUrl ? (
                  <img src={it.dataUrl} alt={it.name} className="h-full w-full object-contain" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                {it.reading ? (
                  <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading the photo…
                  </div>
                ) : (
                  <>
                    <Input
                      value={it.title}
                      onChange={(e) => patch(it.key, { title: e.target.value })}
                      placeholder="Name, e.g. Mahindra Supro Maxi Truck T4 poster"
                      className="h-8 text-sm"
                    />
                    <Textarea
                      value={it.description}
                      onChange={(e) => patch(it.key, { description: e.target.value })}
                      placeholder="What the photo shows, and the words printed on it"
                      className="min-h-24 text-xs"
                    />
                    {it.error && <p className="text-[11px] text-destructive">⚠ {it.error}</p>}
                  </>
                )}
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 flex-shrink-0"
                onClick={() => setItems((list) => list.filter((x) => x.key !== it.key))}
                disabled={saving}
                title="Remove"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={save} disabled={!ready || saving}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {items.length > 1 ? `Add ${items.length} photos` : "Add photo"}
        </Button>
      </DialogFooter>
    </>
  );
}
