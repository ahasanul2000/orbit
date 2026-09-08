import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2, Users, RefreshCw, Filter, Zap } from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  listSegments, upsertSegment, deleteSegment, previewSegmentFilter, recountSegment,
  syncSegmentJourneysNow,
} from "@/lib/segments.functions";

export const Route = createFileRoute("/_app/segments")({
  head: () => ({
    meta: [
      { title: "Segments — Orbit Chatbot" },
      { name: "description", content: "Dynamic contact segments for campaigns and journeys." },
    ],
  }),
  component: SegmentsPage,
});

type Filter = {
  tags?: string[];
  exclude_tags?: string[];
  min_score?: number;
  max_score?: number;
  has_email?: boolean;
  has_phone?: boolean;
  business_unit?: string;
  search?: string;
};

type Segment = {
  id: string;
  name: string;
  description: string | null;
  filter: Filter;
  contact_count: number;
  last_synced_at: string | null;
};

function SegmentsPage() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const listFn = useServerFn(listSegments);
  const syncFn = useServerFn(syncSegmentJourneysNow);
  const recountFn = useServerFn(recountSegment);

  const { data: raw = [], isLoading } = useQuery({
    queryKey: ["segments", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listFn({ data: { workspaceId: workspaceId! } }),
  });
  const segments = raw as unknown as Segment[];

  const [editing, setEditing] = useState<Segment | null>(null);
  const [creating, setCreating] = useState(false);

  const sync = useMutation({
    mutationFn: () => syncFn({ data: { workspaceId: workspaceId! } }),
    onSuccess: (r) => {
      toast.success(`Synced ${r.journeys} journeys, enrolled ${r.enrolled}`);
      qc.invalidateQueries({ queryKey: ["segments", workspaceId] });
      qc.invalidateQueries({ queryKey: ["journeys", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const recount = useMutation({
    mutationFn: (id: string) => recountFn({ data: { workspaceId: workspaceId!, id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["segments", workspaceId] }),
  });

  return (
    <PageShell
      title="Segments"
      description="Reusable audience filters. Trigger journeys or target campaigns to segment members."
      actions={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
            <RefreshCw className={`h-4 w-4 ${sync.isPending ? "animate-spin" : ""}`} />
            Sync journeys
          </Button>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New segment
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : segments.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Filter className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <h3 className="font-semibold">No segments yet</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
              Create a segment to group contacts by tags, score, or activity. Use them in campaigns
              and as journey triggers to automatically enroll matching contacts.
            </p>
            <Button className="mt-4" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Create segment
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {segments.map((s) => (
            <Card key={s.id} className="hover:shadow-elevated transition-shadow cursor-pointer"
              onClick={() => setEditing(s)}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold truncate">{s.name}</h3>
                      <Badge variant="secondary" className="gap-1">
                        <Users className="h-3 w-3" /> {s.contact_count}
                      </Badge>
                    </div>
                    {s.description && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {s.filter.tags?.map((t) => (
                        <Badge key={t} variant="outline" className="text-[10px]">tag: {t}</Badge>
                      ))}
                      {s.filter.exclude_tags?.map((t) => (
                        <Badge key={t} variant="outline" className="text-[10px] border-red-300">not: {t}</Badge>
                      ))}
                      {(s.filter.min_score ?? 0) > 0 && (
                        <Badge variant="outline" className="text-[10px]">score ≥ {s.filter.min_score}</Badge>
                      )}
                      {s.filter.has_email && (
                        <Badge variant="outline" className="text-[10px]">has email</Badge>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); recount.mutate(s.id); }}>
                    <RefreshCw className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {(creating || editing) && workspaceId && (
        <SegmentEditor
          workspaceId={workspaceId}
          segment={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
        />
      )}
    </PageShell>
  );
}

function SegmentEditor({
  workspaceId, segment, onClose,
}: { workspaceId: string; segment: Segment | null; onClose: () => void }) {
  const qc = useQueryClient();
  const upsertFn = useServerFn(upsertSegment);
  const deleteFn = useServerFn(deleteSegment);
  const previewFn = useServerFn(previewSegmentFilter);

  const [name, setName] = useState(segment?.name ?? "");
  const [description, setDescription] = useState(segment?.description ?? "");
  const [tags, setTags] = useState((segment?.filter.tags ?? []).join(", "));
  const [excludeTags, setExcludeTags] = useState((segment?.filter.exclude_tags ?? []).join(", "));
  const [minScore, setMinScore] = useState(segment?.filter.min_score ?? 0);
  const [hasEmail, setHasEmail] = useState(segment?.filter.has_email ?? true);
  const [hasPhone, setHasPhone] = useState(segment?.filter.has_phone ?? false);
  const [search, setSearch] = useState(segment?.filter.search ?? "");

  const filter = useMemo(() => ({
    tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
    exclude_tags: excludeTags.split(",").map((t) => t.trim()).filter(Boolean),
    min_score: minScore || undefined,
    has_email: hasEmail || undefined,
    has_phone: hasPhone || undefined,
    search: search.trim() || undefined,
  }), [tags, excludeTags, minScore, hasEmail, hasPhone, search]);

  const preview = useQuery({
    queryKey: ["segment-preview", workspaceId, filter],
    queryFn: () => previewFn({ data: { workspaceId, filter: filter as never } }),
  });

  const save = useMutation({
    mutationFn: () => upsertFn({
      data: {
        workspaceId, id: segment?.id,
        name: name.trim() || "Untitled segment",
        description: description || null,
        filter: filter as never,
      },
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["segments", workspaceId] });
      toast.success("Segment saved");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: () => deleteFn({ data: { workspaceId, id: segment!.id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["segments", workspaceId] });
      toast.success("Segment deleted");
      onClose();
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{segment ? "Edit segment" : "New segment"}</DialogTitle>
          <DialogDescription>Filter contacts by tags, score, and more. Contacts matching this segment can be enrolled into journeys automatically.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="High-value leads" />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={description ?? ""} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Include tags (comma-separated)</Label>
              <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="vip, newsletter" />
            </div>
            <div>
              <Label>Exclude tags</Label>
              <Input value={excludeTags} onChange={(e) => setExcludeTags(e.target.value)} placeholder="churned" />
            </div>
            <div>
              <Label>Minimum lead score</Label>
              <Input type="number" min={0} max={100} value={minScore}
                onChange={(e) => setMinScore(parseInt(e.target.value) || 0)} />
            </div>
            <div>
              <Label>Search (name/email/phone)</Label>
              <Input value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={hasEmail} onChange={(e) => setHasEmail(e.target.checked)} />
              Has email
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={hasPhone} onChange={(e) => setHasPhone(e.target.checked)} />
              Has phone
            </label>
          </div>

          <Card className="bg-muted/40">
            <CardContent className="p-3 flex items-center justify-between">
              <div className="text-sm">
                <span className="font-semibold text-lg">{preview.data?.count ?? "—"}</span>
                <span className="text-muted-foreground ml-1">contacts match this filter</span>
              </div>
              <Badge variant="secondary" className="gap-1">
                <Zap className="h-3 w-3" /> Live preview
              </Badge>
            </CardContent>
          </Card>
        </div>

        <DialogFooter className="gap-2">
          {segment && (
            <Button variant="destructive" onClick={() => del.mutate()} disabled={del.isPending}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>Save segment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
