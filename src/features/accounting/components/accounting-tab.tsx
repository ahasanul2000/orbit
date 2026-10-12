// [ACCOUNTING · Ahasanul] Admin → Accounting: what each user's AI cost over the
// chosen dates, by model, in dollars and taka, with a CSV for accounts and an
// invoice per user.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Receipt,
  Search,
} from "lucide-react";
import { toast } from "sonner";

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

import { getAiUsageReport, setAiUsageOwner, setAiUsageRate } from "../accounting.functions";
import {
  FEATURE_LABELS,
  PRESET_LABELS,
  RANGE_PRESETS,
  csvRows,
  dayOf,
  periodLabel,
  presetRange,
  toCsv,
  toTaka,
  type UsageReport,
  type UserUsage,
} from "../types";
import { invoiceHtml } from "../invoice";
import {
  USER_PAGE_SIZES,
  nextSort,
  paginateUsers,
  searchUsers,
  sortUsers,
  type SortDirection,
  type UserPageSize,
  type UserSortKey,
} from "../user-table";

const int = new Intl.NumberFormat("en");
const usd = (n: number) => `$${n < 1 ? n.toFixed(4) : n.toFixed(2)}`;
const bdt = (n: number) =>
  `৳${new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(n)}`;

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function AccountingTab() {
  const [range, setRange] = useState(() => presetRange("this_month", new Date()));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const qc = useQueryClient();
  const today = dayOf(new Date());
  const rangeValid = Boolean(range.from && range.to && range.from <= range.to);
  const activePreset = RANGE_PRESETS.find((p) => {
    const r = presetRange(p, new Date());
    return r.from === range.from && r.to === range.to;
  });

  const fetchReport = useServerFn(getAiUsageReport);
  const { data, isLoading, error } = useQuery({
    queryKey: ["accounting-report", range.from, range.to],
    queryFn: () => fetchReport({ data: range }) as Promise<UsageReport>,
    enabled: rangeValid,
    placeholderData: (previous) => previous,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["accounting-report"] });

  // The user list can run to hundreds: search, sort and page it here.
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: UserSortKey; direction: SortDirection }>({
    key: "cost_usd",
    direction: "desc",
  });
  const [pageSize, setPageSize] = useState<UserPageSize>(25);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [query, sort, pageSize, range]);
  const view = useMemo(
    () =>
      paginateUsers(
        sortUsers(searchUsers(data?.users ?? [], query), sort.key, sort.direction),
        pageSize,
        page,
      ),
    [data, query, sort, pageSize, page],
  );
  const sortBy = (key: UserSortKey) => setSort((current) => nextSort(current, key));

  const saveOwner = useServerFn(setAiUsageOwner);
  const owner = useMutation({
    mutationFn: (v: { integrationId: string; userId: string }) => saveOwner({ data: v }),
    onSuccess: () => {
      toast.success("Owner saved. This connection's replies now bill to them.");
      refresh();
    },
    onError: (e) => toast.error(errorText(e, "Couldn't save the owner")),
  });

  const saveRate = useServerFn(setAiUsageRate);
  const [rateDraft, setRateDraft] = useState("");
  const rate = useMutation({
    mutationFn: (value: number) => saveRate({ data: { rate: value } }),
    onSuccess: () => {
      toast.success("Rate saved");
      setRateDraft("");
      refresh();
    },
    onError: (e) => toast.error(errorText(e, "Couldn't save the rate")),
  });

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  function download() {
    if (!data) return;
    const blob = new Blob([toCsv(csvRows(data))], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orbit-accounting-${data.from}_${data.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Opens the user's invoice in the print dialog, where "Save as PDF" keeps it. */
  function printInvoice(user: UserUsage) {
    if (!data) return;
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      toast.error("Couldn't open the invoice.");
      return;
    }
    doc.open();
    doc.write(invoiceHtml(user, data, new Date()));
    doc.close();
    // The print dialog names the PDF after the parent page's title.
    const title = document.title;
    document.title = doc.title;
    setTimeout(() => {
      win.focus();
      win.print();
      document.title = title;
      setTimeout(() => frame.remove(), 1000);
    }, 250);
  }

  const r = data?.usd_to_bdt ?? 0;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Accounting</h2>
        <p className="text-sm text-muted-foreground">
          What each user's AI cost, by model. Automatic replies on a Page bill to the Page's owner.
        </p>
      </div>

      {/* Dates, rate, download */}
      <div className="flex flex-wrap gap-1">
        {RANGE_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setRange(presetRange(p, new Date()))}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activePreset === p
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {PRESET_LABELS[p]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          From
          <Input
            type="date"
            value={range.from}
            max={range.to || today}
            onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
            className="h-9 w-40"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          To
          <Input
            type="date"
            value={range.to}
            min={range.from}
            max={today}
            onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
            className="h-9 w-40"
          />
        </label>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = Number(rateDraft);
            if (!Number.isFinite(value) || value <= 0) {
              toast.error("Enter how many taka one dollar is.");
              return;
            }
            rate.mutate(value);
          }}
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            ৳ per $1
            <Input
              inputMode="decimal"
              placeholder={r ? String(r) : "122"}
              value={rateDraft}
              onChange={(e) => setRateDraft(e.target.value)}
              className="h-9 w-28"
            />
          </label>
          <Button type="submit" size="sm" variant="outline" disabled={!rateDraft || rate.isPending}>
            Save rate
          </Button>
        </form>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto gap-1.5"
          onClick={download}
          disabled={!data || data.users.length === 0}
        >
          <Download className="h-4 w-4" /> Download CSV
        </Button>
      </div>

      {!rangeValid && <Notice>Pick a start date on or before the end date.</Notice>}
      {error && <Notice>{errorText(error, "Couldn't load accounting.")}</Notice>}
      {data && (
        <p className="text-xs text-muted-foreground">
          Showing {periodLabel(data.from, data.to)} · days in Bangladesh time
        </p>
      )}

      {/* Totals */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total cost"
          value={data ? bdt(toTaka(data.total.cost_usd, r)) : null}
          sub={data ? usd(data.total.cost_usd) : undefined}
        />
        <Stat label="AI replies" value={data ? int.format(data.total.calls) : null} />
        <Stat
          label="Users billed"
          value={data ? int.format(data.users.filter((u) => u.user_id).length) : null}
        />
        <Stat label="Rate" value={data ? `৳${r} / $1` : null} />
      </div>

      {/* Connections nobody can be billed for yet */}
      {data && data.unowned.length > 0 && (
        <Card className="overflow-hidden border-warning/40">
          <div className="flex items-start gap-2 border-b bg-warning/10 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="font-medium">Pick who pays for these Pages</p>
              <p className="text-xs text-muted-foreground">
                They were connected before Orbit recorded who connected them. Their automatic
                replies are left out of the user totals until an owner is picked.
              </p>
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Connection</TableHead>
                <TableHead>Workspace</TableHead>
                <TableHead className="text-right">Replies</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="w-64 pr-4">Owner</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.unowned.map((c) => (
                <TableRow key={c.integration_id}>
                  <TableCell className="pl-4">
                    <p className="font-medium">{c.name ?? c.integration_id}</p>
                    <p className="text-xs capitalize text-muted-foreground">{c.provider}</p>
                  </TableCell>
                  <TableCell className="text-sm">{c.workspace_name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{int.format(c.calls)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {bdt(toTaka(c.cost_usd, r))}
                  </TableCell>
                  <TableCell className="pr-4">
                    <Select
                      onValueChange={(userId) =>
                        owner.mutate({ integrationId: c.integration_id, userId })
                      }
                      disabled={owner.isPending || c.members.length === 0}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue
                          placeholder={c.members.length ? "Choose a user" : "No members"}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {c.members.map((m) => (
                          <SelectItem key={m.user_id} value={m.user_id} className="text-xs">
                            {m.name ? `${m.name} · ${m.email ?? ""}` : (m.email ?? m.user_id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Per user */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Receipt className="h-4 w-4 text-primary" /> Users
            {data && (
              <span className="font-normal text-muted-foreground">
                {int.format(data.users.length)}
              </span>
            )}
          </div>
          <div className="relative ml-auto w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email"
              className="h-9 pl-8"
              aria-label="Search users"
            />
          </div>
        </div>
        {isLoading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : !data || data.users.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No AI usage recorded in these dates.
          </p>
        ) : view.total === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No user matches “{query}”.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead
                    label="User"
                    column="name"
                    sort={sort}
                    onSort={sortBy}
                    className="pl-4"
                  />
                  <SortHead label="Replies" column="calls" sort={sort} onSort={sortBy} right />
                  <SortHead
                    label="Input tokens"
                    column="input_tokens"
                    sort={sort}
                    onSort={sortBy}
                    right
                  />
                  <SortHead
                    label="Output tokens"
                    column="output_tokens"
                    sort={sort}
                    onSort={sortBy}
                    right
                  />
                  <SortHead label="Cost ($)" column="cost_usd" sort={sort} onSort={sortBy} right />
                  <SortHead label="Cost (৳)" column="cost_usd" sort={sort} onSort={sortBy} right />
                  <TableHead className="pr-4 text-right">Invoice</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.items.map((u) => {
                  const key = u.user_id ?? "none";
                  const expanded = open.has(key);
                  return (
                    <Fragment key={key}>
                      <TableRow className="cursor-pointer" onClick={() => toggle(key)}>
                        <TableCell className="pl-4">
                          <div className="flex items-center gap-2">
                            {expanded ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                            <UserName user={u} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {int.format(u.calls)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {int.format(u.input_tokens)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {int.format(u.output_tokens)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{usd(u.cost_usd)}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {bdt(toTaka(u.cost_usd, r))}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5"
                            onClick={(e) => {
                              e.stopPropagation();
                              printInvoice(u);
                            }}
                            title="Opens the print dialog; choose Save as PDF"
                          >
                            <FileText className="h-3.5 w-3.5" /> Invoice
                          </Button>
                        </TableCell>
                      </TableRow>
                      {expanded && (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={7} className="px-4 py-3">
                            <Breakdown user={u} rate={r} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Rows per page and paging */}
        {data && view.total > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {int.format(view.from)}–{int.format(view.to)} of {int.format(view.total)}
            </span>
            <div className="flex items-center gap-2">
              Rows
              <Select
                value={String(pageSize)}
                onValueChange={(v) => setPageSize(Number(v) as UserPageSize)}
              >
                <SelectTrigger className="h-8 w-[72px] text-xs" aria-label="Rows per page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {USER_PAGE_SIZES.map((n) => (
                    <SelectItem key={n} value={String(n)} className="text-xs">
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <Button
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => setPage(view.page - 1)}
                disabled={view.page <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2 tabular-nums">
                Page {view.page} of {view.pageCount}
              </span>
              <Button
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => setPage(view.page + 1)}
                disabled={view.page >= view.pageCount}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/** A column header that sorts the list when clicked. */
function SortHead({
  label,
  column,
  sort,
  onSort,
  right,
  className,
}: {
  label: string;
  column: UserSortKey;
  sort: { key: UserSortKey; direction: SortDirection };
  onSort: (key: UserSortKey) => void;
  right?: boolean;
  className?: string;
}) {
  const active = sort.key === column;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={className}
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

function UserName({ user }: { user: UserUsage }) {
  if (!user.user_id) {
    return (
      <div>
        <p className="font-medium">Not assigned</p>
        <p className="text-xs text-muted-foreground">AI calls with no user or Page behind them</p>
      </div>
    );
  }
  return (
    <div>
      <p className="font-medium">{user.name ?? user.email ?? user.user_id}</p>
      {user.name && user.email && <p className="text-xs text-muted-foreground">{user.email}</p>}
      {user.unpriced_calls > 0 && (
        <p className="text-xs text-warning">
          {int.format(user.unpriced_calls)} replies without a known price
        </p>
      )}
    </div>
  );
}

function Breakdown({ user, rate }: { user: UserUsage; rate: number }) {
  return (
    <div className="space-y-3">
      <table className="w-full text-xs">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-1 text-left font-medium">Model</th>
            <th className="py-1 text-right font-medium">Replies</th>
            <th className="py-1 text-right font-medium">Input</th>
            <th className="py-1 text-right font-medium">Output</th>
            <th className="py-1 text-right font-medium">Cost ($)</th>
            <th className="py-1 text-right font-medium">Cost (৳)</th>
          </tr>
        </thead>
        <tbody>
          {user.models.map((m) => (
            <tr key={m.model} className="border-t border-border/50">
              <td className="py-1.5 font-mono">{m.model}</td>
              <td className="py-1.5 text-right tabular-nums">{int.format(m.calls)}</td>
              <td className="py-1.5 text-right tabular-nums">{int.format(m.input_tokens)}</td>
              <td className="py-1.5 text-right tabular-nums">{int.format(m.output_tokens)}</td>
              <td className="py-1.5 text-right tabular-nums">{usd(m.cost_usd)}</td>
              <td className="py-1.5 text-right tabular-nums">{bdt(toTaka(m.cost_usd, rate))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap gap-2">
        {user.features.map((f) => (
          <span key={f.feature} className="rounded-md bg-background px-2 py-1 text-xs">
            {FEATURE_LABELS[f.feature] ?? f.feature}: {int.format(f.calls)} ·{" "}
            {bdt(toTaka(f.cost_usd, rate))}
          </span>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | null; sub?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {value === null ? (
        <div className="mt-2 h-7 w-20 animate-pulse rounded bg-muted" />
      ) : (
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      )}
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </Card>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
      <span>{children}</span>
    </div>
  );
}
