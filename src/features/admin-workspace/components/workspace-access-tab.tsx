// [ADMIN-WORKSPACE · Ahasanul] Super Admin → AI → Workspace access: every
// workspace with a column per media (how many are connected; click for the
// details), and Enter workspace to work inside it.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LogIn,
  Search,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { enterAdminView } from "../admin-view";
import {
  listWorkspaceAccess,
  type WorkspaceAccessRow,
  type WorkspaceChannel,
} from "../admin-workspace.functions";
import {
  MEDIA,
  channelsOf,
  facebookAccounts,
  hasProblem,
  type Media,
  type MediaKey,
} from "../media";

type SortKey = "name" | "owner" | MediaKey;
type Sort = { key: SortKey; direction: "asc" | "desc" };

const PAGE_SIZES = [10, 25, 50] as const;

const ownerLabel = (w: WorkspaceAccessRow) => w.owner_name || w.owner_email || "No owner";

function sortValue(w: WorkspaceAccessRow, key: SortKey): string | number {
  if (key === "name") return w.name.toLowerCase();
  if (key === "owner") return ownerLabel(w).toLowerCase();
  return channelsOf(w.channels, key).length;
}

export function WorkspaceAccessTab() {
  const fetchRows = useServerFn(listWorkspaceAccess);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-workspace-access"],
    queryFn: () => fetchRows() as Promise<WorkspaceAccessRow[]>,
  });
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<MediaKey | "all">("all");
  const [sort, setSort] = useState<Sort>({ key: "name", direction: "asc" });
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(10);
  const [page, setPage] = useState(1);
  const [card, setCard] = useState<{ workspace: WorkspaceAccessRow; media: Media } | null>(null);
  useEffect(() => setPage(1), [query, only, sort, pageSize]);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = rows.filter(
      (w) =>
        (only === "all" || channelsOf(w.channels, only).length > 0) &&
        (!q ||
          [w.name, w.owner_name, w.owner_email, ...w.channels.map((c) => c.name)].some((v) =>
            v?.toLowerCase().includes(q),
          )),
    );
    const dir = sort.direction === "asc" ? 1 : -1;
    return [...matches].sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      return (x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name)) * dir;
    });
  }, [rows, query, only, sort]);

  const pages = Math.max(1, Math.ceil(found.length / pageSize));
  const current = Math.min(page, pages);
  const shown = found.slice((current - 1) * pageSize, current * pageSize);

  const onSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, direction: s.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "name" || key === "owner" ? "asc" : "desc" },
    );

  const enter = (id: string) => {
    enterAdminView(id);
    void navigate({ to: "/dashboard" });
  };

  return (
    <div className="space-y-4">
      <Summary rows={rows} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Every workspace and what it has connected. Click a count for the details; Enter workspace
          to work inside it.
        </p>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Select value={only} onValueChange={(v) => setOnly(v as MediaKey | "all")}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All workspaces</SelectItem>
              {MEDIA.map((m) => (
                <SelectItem key={m.key} value={m.key}>
                  With {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workspace, owner or page…"
              className="pl-9"
            />
          </div>
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="Workspace" column="name" sort={sort} onSort={onSort} />
              <SortHead label="Owner" column="owner" sort={sort} onSort={onSort} />
              {MEDIA.map((m) => (
                <SortHead
                  key={m.key}
                  label={m.label}
                  column={m.key}
                  sort={sort}
                  onSort={onSort}
                  center
                />
              ))}
              <TableHead className="w-40" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : shown.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                  No workspace found.
                </TableCell>
              </TableRow>
            ) : (
              shown.map((w) => (
                <TableRow key={w.id}>
                  <TableCell>
                    <p className="font-medium">{w.name}</p>
                    {w.status && w.status !== "active" && (
                      <span className="text-xs capitalize text-destructive">{w.status}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <p>{ownerLabel(w)}</p>
                    {w.owner_name && w.owner_email && (
                      <p className="text-xs text-muted-foreground">{w.owner_email}</p>
                    )}
                  </TableCell>
                  {MEDIA.map((m) => (
                    <TableCell key={m.key} className="text-center">
                      <MediaChip
                        media={m}
                        channels={channelsOf(w.channels, m.key)}
                        onOpen={() => setCard({ workspace: w, media: m })}
                      />
                    </TableCell>
                  ))}
                  <TableCell className="text-right">
                    <Button size="sm" className="h-8 gap-1.5" onClick={() => enter(w.id)}>
                      <LogIn className="h-3.5 w-3.5" /> Enter workspace
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          {found.length} workspace{found.length === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-2">
          <Select
            value={String(pageSize)}
            onValueChange={(v) => setPageSize(Number(v) as typeof pageSize)}
          >
            <SelectTrigger className="h-8 w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8"
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="tabular-nums">
            {current} / {pages}
          </span>
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8"
            disabled={current >= pages}
            onClick={() => setPage(current + 1)}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <ChannelsCard card={card} onClose={() => setCard(null)} />
    </div>
  );
}

/** Totals across every workspace. */
function Summary({ rows }: { rows: WorkspaceAccessRow[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Card className="p-3">
        <p className="text-xs text-muted-foreground">Workspaces</p>
        <p className="text-2xl font-semibold tabular-nums">{rows.length}</p>
      </Card>
      {MEDIA.map((m) => (
        <Card key={m.key} className="p-3">
          <p className={`flex items-center gap-1.5 text-xs font-medium ${m.text}`}>
            <m.Icon className="h-3.5 w-3.5" /> {m.label}
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {rows.reduce((n, w) => n + channelsOf(w.channels, m.key).length, 0)}
          </p>
        </Card>
      ))}
    </div>
  );
}

/** How many of a media a workspace has; a red dot when one has a problem. */
function MediaChip({
  media,
  channels,
  onOpen,
}: {
  media: Media;
  channels: WorkspaceChannel[];
  onOpen: () => void;
}) {
  if (channels.length === 0) return <span className="text-muted-foreground">—</span>;
  const problem = channels.some(hasProblem);
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${channels.length} ${media.label} — click for details`}
      className={`relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm transition hover:opacity-90 ${media.chip}`}
    >
      <media.Icon className="h-3.5 w-3.5" />
      {channels.length}
      {problem && (
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-background" />
      )}
    </button>
  );
}

/** Every channel of one media in a workspace, with its status. */
function ChannelsCard({
  card,
  onClose,
}: {
  card: { workspace: WorkspaceAccessRow; media: Media } | null;
  onClose: () => void;
}) {
  const media = card?.media;
  const channels = card ? channelsOf(card.workspace.channels, card.media.key) : [];
  const accounts =
    card && card.media.key === "facebook" ? facebookAccounts(card.workspace.channels) : [];
  return (
    <Dialog open={!!card} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        {card && media && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className={`grid h-7 w-7 place-items-center rounded-full ${media.chip}`}>
                  <media.Icon className="h-4 w-4" />
                </span>
                {media.label} — {card.workspace.name}
              </DialogTitle>
            </DialogHeader>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">
                {media.item} ({channels.length})
              </h3>
              <ul className="divide-y rounded-lg border">
                {channels.map((c) => (
                  <ChannelLine key={c.id} channel={c} />
                ))}
              </ul>
            </section>
            {accounts.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Connected by (Facebook account)</h3>
                <ul className="divide-y rounded-lg border">
                  {accounts.map((c) => (
                    <ChannelLine key={c.id} channel={c} person />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChannelLine({
  channel: c,
  person = false,
}: {
  channel: WorkspaceChannel;
  person?: boolean;
}) {
  const connected = c.status === "connected";
  return (
    <li className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
      {person ? (
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      ) : (
        <span
          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
            connected ? "bg-success" : "border-2 border-muted-foreground/50"
          }`}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className={`truncate font-medium ${connected ? "" : "text-muted-foreground"}`}>
          {c.name}
        </p>
        {c.problem && (
          <p className="mt-0.5 flex items-start gap-1 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span className="line-clamp-2">{c.problem}</span>
          </p>
        )}
      </div>
      <div className="shrink-0 text-right text-xs">
        <p className={connected ? "font-medium text-success" : "capitalize text-muted-foreground"}>
          {connected ? "Connected" : c.status}
        </p>
        {c.connected_at && (
          <p className="text-muted-foreground">
            since {format(new Date(c.connected_at), "d MMM yyyy")}
          </p>
        )}
      </div>
    </li>
  );
}

function SortHead({
  label,
  column,
  sort,
  onSort,
  center = false,
}: {
  label: string;
  column: SortKey;
  sort: Sort;
  onSort: (key: SortKey) => void;
  center?: boolean;
}) {
  const active = sort.key === column;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={center ? "text-center" : undefined}
      aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex w-full items-center gap-1 hover:text-foreground ${center ? "justify-center" : ""} ${active ? "text-foreground" : ""}`}
      >
        {label}
        <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} />
      </button>
    </TableHead>
  );
}
