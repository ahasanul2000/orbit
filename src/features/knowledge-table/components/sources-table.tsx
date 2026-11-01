// [KNOWLEDGE-TABLE · Ahasanul] The knowledge base sources as a table, with
// search, pages, and edit, re-index and delete on each row.
import { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useReindexSource, type KnowledgeSource } from "@/hooks/use-knowledge";
import { cn } from "@/lib/utils";

import { filterSources, pageOf, SOURCE_PAGE_SIZES } from "../sources";
import { EditSourceDialog } from "./edit-source-dialog";

export const KIND_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  website: Globe,
  text: FileText,
  faq: HelpCircle,
  document: FileText,
  image: ImageIcon,
};

const KIND_LABEL: Record<string, string> = {
  website: "Website",
  text: "Text",
  faq: "FAQ",
  document: "Document",
  image: "Photo",
};

export function SourcesTable({
  sources,
  onDelete,
}: {
  sources: KnowledgeSource[];
  onDelete: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(SOURCE_PAGE_SIZES[0]);
  const [editId, setEditId] = useState<string | null>(null);

  const matches = useMemo(() => filterSources(sources, query), [sources, query]);
  const current = pageOf(matches, page, pageSize);
  // Looked up by id so the dialog keeps its source while the list refreshes.
  const editing = useMemo(() => sources.find((s) => s.id === editId) ?? null, [sources, editId]);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative mb-3 max-w-sm">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search by name or text…"
          aria-label="Search sources"
          className="h-9 pl-8 text-sm"
        />
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Chunks</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {current.rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  No sources match “{query.trim()}”.
                </TableCell>
              </TableRow>
            ) : (
              current.rows.map((s) => (
                <SourceRow
                  key={s.id}
                  source={s}
                  onEdit={() => setEditId(s.id)}
                  onDelete={() => onDelete(s.id)}
                />
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {matches.length === 0
              ? "No sources"
              : `Showing ${current.start + 1}–${current.start + current.rows.length} of ${matches.length}`}
          </span>
          <label className="flex items-center gap-2">
            Rows
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-md border bg-background px-2 text-xs"
              aria-label="Rows per page"
            >
              {SOURCE_PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="ml-auto flex items-center gap-1">
            <Tip label="Previous page">
              <Button
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => setPage(current.page - 1)}
                disabled={current.page <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </Tip>
            <span className="px-2 tabular-nums">
              Page {current.page} of {current.pageCount}
            </span>
            <Tip label="Next page">
              <Button
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => setPage(current.page + 1)}
                disabled={current.page >= current.pageCount}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </Tip>
          </div>
        </div>
      </Card>

      <EditSourceDialog source={editing} onClose={() => setEditId(null)} />
    </TooltipProvider>
  );
}

/** Names an icon button on hover. The span keeps it working on a disabled button. */
function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{children}</span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function SourceRow({
  source,
  onEdit,
  onDelete,
}: {
  source: KnowledgeSource;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const Icon = KIND_ICON[source.kind] ?? BookOpen;
  const reindex = useReindexSource();
  const isBusy = source.status === "indexing" || source.status === "pending" || reindex.isPending;

  return (
    <TableRow>
      <TableCell className="max-w-xs">
        <div className="flex items-center gap-3">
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
          <div className="min-w-0">
            <div className="truncate text-sm font-medium" title={source.title}>
              {source.title}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {source.kind === "image"
                ? "The agent answers from it and can send it"
                : (source.url ?? `${(source.size_bytes / 1024).toFixed(1)} KB`)}
            </div>
            {source.error && (
              <div className="mt-1 truncate text-[11px] text-destructive" title={source.error}>
                ⚠ {source.error}
              </div>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs">
        {KIND_LABEL[source.kind] ?? source.kind}
      </TableCell>
      <TableCell>
        <Badge
          variant={
            source.status === "ready"
              ? "secondary"
              : source.status === "error"
                ? "destructive"
                : "outline"
          }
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
      </TableCell>
      <TableCell className="text-right text-xs tabular-nums">{source.chunk_count}</TableCell>
      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
        {new Date(source.created_at).toLocaleDateString()}
      </TableCell>
      <TableCell>
        <div className="flex justify-end">
          <Tip label="Edit">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={onEdit}
              aria-label={`Edit ${source.title}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </Tip>
          <Tip label="Re-index">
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
              aria-label={`Re-index ${source.title}`}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", reindex.isPending && "animate-spin")} />
            </Button>
          </Tip>
          <Tip label="Delete">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-destructive hover:text-destructive"
              onClick={onDelete}
              aria-label={`Delete ${source.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </Tip>
        </div>
      </TableCell>
    </TableRow>
  );
}
