// [ADMIN-KNOWLEDGE · Ahasanul] Super Admin → Knowledge base: every account in a
// table; Open shows the account's knowledge exactly as its own Knowledge page
// does, to see, add, edit or delete. The account isn't told.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNowStrict } from "date-fns";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Building2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { WorkspaceOverride } from "@/lib/orbit-context";
import { KnowledgePage } from "@/routes/_app.knowledge";

import { listKnowledgeAccounts, type KnowledgeAccount } from "../admin-knowledge.functions";

type SortKey = "name" | "owner" | "sources" | "last_update";
type Sort = { key: SortKey; direction: "asc" | "desc" };

const PAGE_SIZES = [10, 25, 50] as const;

const ownerLabel = (a: KnowledgeAccount) => a.owner_name || a.owner_email || "No owner";

function sortValue(a: KnowledgeAccount, key: SortKey): string | number {
  if (key === "name") return a.name.toLowerCase();
  if (key === "owner") return ownerLabel(a).toLowerCase();
  if (key === "sources") return a.sources;
  return a.last_update ?? "";
}

export function AdminKnowledgeTab() {
  const fetchAccounts = useServerFn(listKnowledgeAccounts);
  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ["admin-knowledge-accounts"],
    queryFn: () => fetchAccounts() as Promise<KnowledgeAccount[]>,
  });

  // The open account lives in the URL, so a refresh or a shared link keeps it.
  const { account: accountId } = useSearch({ strict: false }) as { account?: string };
  const navigate = useNavigate();
  const openAccount = (id: string | undefined) =>
    navigate({
      to: "/admin",
      search: id ? { section: "knowledge", account: id } : { section: "knowledge" },
    });
  const account = accounts.find((a) => a.id === accountId) ?? null;

  if (accountId) {
    if (isLoading) {
      return (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" /> Loading…
        </Card>
      );
    }
    return (
      <div className="space-y-4">
        {/* Whose knowledge this is stands out, with the way back on the right. */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
          {account ? (
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-primary">{account.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ownerLabel(account)}
                  {account.owner_name && account.owner_email ? ` · ${account.owner_email}` : ""}
                </p>
              </div>
            </div>
          ) : (
            <span />
          )}
          <Button size="sm" className="gap-1.5" onClick={() => openAccount(undefined)}>
            <ArrowLeft className="h-4 w-4" /> Back to all accounts
          </Button>
        </div>
        {account ? (
          // keyed, so search results and open dialogs don't carry over to the next account
          <WorkspaceOverride key={account.id} workspace={account}>
            <KnowledgePage className="max-w-none p-0 sm:p-0 lg:p-0" />
          </WorkspaceOverride>
        ) : (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            This account no longer exists.
          </Card>
        )}
      </div>
    );
  }

  return <AccountsTable accounts={accounts} isLoading={isLoading} onOpen={openAccount} />;
}

function AccountsTable({
  accounts,
  isLoading,
  onOpen,
}: {
  accounts: KnowledgeAccount[];
  isLoading: boolean;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "sources", direction: "desc" });
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(10);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [query, sort, pageSize]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = q
      ? accounts.filter((a) =>
          [a.name, a.owner_name, a.owner_email].some((v) => v?.toLowerCase().includes(q)),
        )
      : accounts;
    const dir = sort.direction === "asc" ? 1 : -1;
    return [...found].sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      return (x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name)) * dir;
    });
  }, [accounts, query, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * pageSize, current * pageSize);

  const onSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, direction: s.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "name" || key === "owner" ? "asc" : "desc" },
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Every account's knowledge base. Open one to see and change what its AI agents know.
        </p>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search account, owner or email…"
            className="pl-9"
          />
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="Account" column="name" sort={sort} onSort={onSort} />
              <SortHead label="Owner" column="owner" sort={sort} onSort={onSort} />
              <SortHead label="Sources" column="sources" sort={sort} onSort={onSort} right />
              <SortHead label="Last update" column="last_update" sort={sort} onSort={onSort} />
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : shown.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No account found.
                </TableCell>
              </TableRow>
            ) : (
              shown.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{a.name}</TableCell>
                  <TableCell>
                    <p>{ownerLabel(a)}</p>
                    {a.owner_name && a.owner_email && (
                      <p className="text-xs text-muted-foreground">{a.owner_email}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{a.sources}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {a.last_update
                      ? `${formatDistanceToNowStrict(new Date(a.last_update))} ago`
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => onOpen(a.id)}
                    >
                      Open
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
          {rows.length} account{rows.length === 1 ? "" : "s"}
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
    </div>
  );
}

function SortHead({
  label,
  column,
  sort,
  onSort,
  right = false,
}: {
  label: string;
  column: SortKey;
  sort: Sort;
  onSort: (key: SortKey) => void;
  right?: boolean;
}) {
  const active = sort.key === column;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={right ? "text-right" : undefined}
      aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex w-full items-center gap-1 hover:text-foreground ${right ? "justify-end" : ""} ${active ? "text-foreground" : ""}`}
      >
        {label}
        <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} />
      </button>
    </TableHead>
  );
}
