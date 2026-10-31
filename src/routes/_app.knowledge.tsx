import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import {
  BookOpen,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { FileDropzone } from "@/features/knowledge-import/components/file-dropzone"; // [KNOWLEDGE-UPLOAD · Ahasanul]
import { PhotoSourcesForm } from "@/features/knowledge-images/components/photo-sources-form"; // [KNOWLEDGE-IMAGES · Ahasanul]
import {
  useCreateSource,
  useDeleteSource,
  useKnowledgeSearch,
  useKnowledgeSources,
  useReindexSource,
  type KnowledgeSource,
} from "@/hooks/use-knowledge";

export const Route = createFileRoute("/_app/knowledge")({
  head: () => ({ meta: [{ title: "Knowledge Base — Orbit Chatbot" }] }),
  component: KnowledgePage,
});

type Kind = "text" | "website" | "faq" | "document" | "image"; // [KNOWLEDGE-IMAGES · Ahasanul] image

const KIND_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  website: Globe,
  text: FileText,
  faq: HelpCircle,
  document: FileText,
  image: ImageIcon, // [KNOWLEDGE-IMAGES · Ahasanul]
};

function KnowledgePage() {
  const { data: sources = [], isLoading } = useKnowledgeSources();
  const [createOpen, setCreateOpen] = useState<{ open: boolean; kind: Kind }>({ open: false, kind: "text" });
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const deleteMut = useDeleteSource();

  const totalChunks = sources.reduce((n, s) => n + (s.chunk_count ?? 0), 0);

  return (
    <PageShell
      title="Knowledge Base"
      description="Everything your AI agents know about your business."
      actions={
        <Button size="sm" className="gap-1.5" onClick={() => setCreateOpen({ open: true, kind: "text" })}>
          <Plus className="h-4 w-4" /> Add source
        </Button>
      }
    >
      {/* [KNOWLEDGE-IMAGES · Ahasanul] five cards, with Photos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { icon: FileText, label: "Paste text", hint: "Docs, policies, guides", kind: "text" as Kind },
          { icon: Globe, label: "Add website", hint: "A web page, Google Sheet or Drive link", kind: "website" as Kind }, // [KNOWLEDGE-UPLOAD · Ahasanul]
          { icon: HelpCircle, label: "Create FAQ", hint: "Question / answer pairs", kind: "faq" as Kind },
          { icon: Upload, label: "Document", hint: "Upload PDF, Word, Excel or CSV", kind: "document" as Kind }, // [KNOWLEDGE-UPLOAD · Ahasanul]
          { icon: ImageIcon, label: "Photos", hint: "Product photos the AI reads and sends", kind: "image" as Kind }, // [KNOWLEDGE-IMAGES · Ahasanul]
        ].map((a) => (
          <Card
            key={a.label}
            onClick={() => setCreateOpen({ open: true, kind: a.kind })}
            className="cursor-pointer p-5 transition hover:border-primary/40 hover:shadow-elevated"
          >
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
              <a.icon className="h-4 w-4" />
            </div>
            <div className="mt-3 text-sm font-semibold">{a.label}</div>
            <div className="text-xs text-muted-foreground">{a.hint}</div>
          </Card>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-3 text-xs text-muted-foreground">
        <span>{sources.length} sources</span>
        <span>·</span>
        <span>{totalChunks.toLocaleString()} indexed chunks</span>
      </div>

      <Tabs defaultValue="sources" className="mt-3">
        <TabsList>
          <TabsTrigger value="sources">Sources</TabsTrigger>
          <TabsTrigger value="search">Semantic search</TabsTrigger>
        </TabsList>

        <TabsContent value="sources" className="mt-4">
          {isLoading ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" /> Loading…
            </Card>
          ) : sources.length === 0 ? (
            <Card className="flex flex-col items-center gap-3 p-12 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
                <BookOpen className="h-6 w-6" />
              </div>
              <div className="text-lg font-semibold">No sources yet</div>
              <div className="max-w-sm text-sm text-muted-foreground">
                Add your first knowledge source. Your AI agents will use it to answer
                questions accurately.
              </div>
            </Card>
          ) : (
            <Card>
              {sources.map((s) => (
                <SourceRow key={s.id} source={s} onDelete={() => setDeleteId(s.id)} />
              ))}
            </Card>
          )}
        </TabsContent>

        <TabsContent value="search" className="mt-4">
          <SearchPanel />
        </TabsContent>
      </Tabs>

      <CreateSourceDialog
        open={createOpen.open}
        initialKind={createOpen.kind}
        onOpenChange={(o) => setCreateOpen((c) => ({ ...c, open: o }))}
      />

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this source?</AlertDialogTitle>
            <AlertDialogDescription>
              All indexed chunks will be removed. Agents linked to this source will lose
              access to its content.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleteId) return;
                try {
                  await deleteMut.mutateAsync(deleteId);
                  toast.success("Source deleted");
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Failed to delete");
                } finally {
                  setDeleteId(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}

function SourceRow({ source, onDelete }: { source: KnowledgeSource; onDelete: () => void }) {
  const Icon = KIND_ICON[source.kind] ?? BookOpen;
  const reindex = useReindexSource();
  const isBusy = source.status === "indexing" || source.status === "pending" || reindex.isPending;

  return (
    <div className="flex items-center gap-4 border-t p-4 first:border-0">
      {/* [KNOWLEDGE-IMAGES · Ahasanul] a photo shows itself */}
      {source.kind === "image" && source.url ? (
        <img
          src={source.url}
          alt={source.title}
          className="h-9 w-9 flex-shrink-0 rounded-lg border object-cover"
        />
      ) : (
        <div className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg bg-secondary text-primary">
          <Icon className="h-4 w-4" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{source.title}</div>
        <div className="truncate text-xs text-muted-foreground">
          {source.kind === "image"
            ? "Photo · the agent answers from it and can send it"
            : (source.url ?? `${(source.size_bytes / 1024).toFixed(1)} KB`)}
        </div>
        {source.error && (
          <div className="mt-1 truncate text-[11px] text-destructive">⚠ {source.error}</div>
        )}
      </div>
      <Badge
        variant={source.status === "ready" ? "secondary" : source.status === "error" ? "destructive" : "outline"}
        className="text-[10px]"
      >
        {isBusy ? (
          <>
            <Loader2 className="mr-1 h-3 w-3 animate-spin" /> indexing
          </>
        ) : (
          source.status
        )}
      </Badge>
      <Badge variant="secondary" className="text-[10px]">
        {source.chunk_count} chunks
      </Badge>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={async () => {
          try {
            await reindex.mutateAsync(source.id);
            toast.success("Re-indexed");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed");
          }
        }}
        disabled={isBusy}
        title="Re-index"
      >
        <RefreshCw className={cn("h-3.5 w-3.5", reindex.isPending && "animate-spin")} />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 text-destructive hover:text-destructive"
        onClick={onDelete}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function SearchPanel() {
  const [q, setQ] = useState("");
  const search = useKnowledgeSearch();
  const { data: sources = [] } = useKnowledgeSources();
  const titleFor = (id: string) => sources.find((s) => s.id === id)?.title ?? "—";

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    try {
      await search.mutateAsync(q.trim());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Search failed");
    }
  }

  return (
    <Card className="p-6">
      <form onSubmit={run} className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask the knowledge base…"
          className="h-12 pl-10 text-base"
        />
      </form>
      <div className="mt-4">
        {search.isPending ? (
          <div className="flex items-center gap-2 rounded-lg border bg-secondary/30 p-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Searching…
          </div>
        ) : !search.data ? (
          <div className="rounded-lg border bg-secondary/30 p-4 text-sm text-muted-foreground">
            Type a query above to see semantic search results across all sources.
          </div>
        ) : search.data.length === 0 ? (
          <div className="rounded-lg border bg-secondary/30 p-4 text-sm text-muted-foreground">
            No matching passages found.
          </div>
        ) : (
          <div className="space-y-2">
            {search.data.map((r) => (
              <div key={r.id} className="rounded-lg border p-3">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{titleFor(r.source_id)}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {(r.similarity * 100).toFixed(0)}% match
                  </Badge>
                </div>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground line-clamp-6">
                  {r.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function CreateSourceDialog({
  open,
  initialKind,
  onOpenChange,
}: {
  open: boolean;
  initialKind: Kind;
  onOpenChange: (o: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>(initialKind);
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const createMut = useCreateSource();

  // [KNOWLEDGE-UPLOAD · Ahasanul] Open on the card that was clicked (this ran only on first mount).
  useEffect(() => {
    if (open) setKind(initialKind);
  }, [open, initialKind]);

  async function submit() {
    if (kind === "image") return; // [KNOWLEDGE-IMAGES · Ahasanul] saved by PhotoSourcesForm
    if (!title.trim()) {
      toast.error("Give it a title");
      return;
    }
    if (kind === "website" && !url.trim()) {
      toast.error("URL required");
      return;
    }
    if (kind !== "website" && !content.trim()) {
      toast.error("Content required");
      return;
    }
    try {
      await createMut.mutateAsync({
        title: title.trim(),
        kind,
        url: kind === "website" ? url.trim() : null,
        content: kind === "website" ? null : content.trim(),
      });
      toast.success("Source added — indexing in background");
      setTitle("");
      setUrl("");
      setContent("");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add knowledge source</DialogTitle>
          <DialogDescription>
            Content is chunked and embedded so agents can retrieve it during conversations.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Type</Label>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {/* [KNOWLEDGE-IMAGES · Ahasanul] image */}
              {(["text", "website", "faq", "document", "image"] as Kind[]).map((k) => {
                const Icon = KIND_ICON[k] ?? BookOpen;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-lg border p-2 text-xs capitalize transition",
                      kind === k ? "border-primary bg-primary/5" : "hover:bg-secondary/40",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {k}
                  </button>
                );
              })}
            </div>
          </div>

          {/* [KNOWLEDGE-IMAGES · Ahasanul] Photos have their own form, with names per photo. */}
          {kind === "image" ? (
            <PhotoSourcesForm onDone={() => onOpenChange(false)} onCancel={() => onOpenChange(false)} />
          ) : (
            <div>
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pricing FAQ" />
            </div>
          )}

          {kind === "image" ? null : kind === "website" ? (
            <div>
              <Label>URL</Label>
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://docs.example.com/pricing"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                We fetch the page, strip HTML, and index its text.
              </p>
              {/* [KNOWLEDGE-UPLOAD · Ahasanul] */}
              <p className="mt-1 text-[11px] text-muted-foreground">
                A Google Sheet, Google Doc or Drive file (PDF, Excel, Word) link works too, if anyone
                with the link can view it. Re-index reads it again; it also refreshes every day.
              </p>
            </div>
          ) : (
            <div>
              {/* [KNOWLEDGE-UPLOAD · Ahasanul] Drop or choose a file; its text lands in Content. */}
              <Label>Upload a file</Label>
              <div className="mb-3 mt-1.5">
                <FileDropzone
                  onLoaded={(file) => {
                    setContent(file.text);
                    if (!title.trim()) setTitle(file.title);
                  }}
                />
              </div>
              <Label>Content</Label>
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="min-h-40 text-sm"
                placeholder={
                  kind === "faq"
                    ? "Q: What's your refund policy?\nA: 30-day money back guarantee.\n\nQ: …"
                    : "Paste text here…"
                }
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Filled in from the file, or paste text. Up to ~200 KB.
              </p>
            </div>
          )}
        </div>

        {kind !== "image" && (
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={createMut.isPending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={createMut.isPending}>
              {createMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add & index
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
