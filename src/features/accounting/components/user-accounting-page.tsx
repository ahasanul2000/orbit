// [ACCOUNTING · Ahasanul] Workspace Accounting page: each user's own AI cost,
// in taka, by feature, Page and day, with every reply listed. Owners and
// admins also get a Team tab and can open any member's details.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  MessageSquare,
  Search,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspaceId } from "@/lib/orbit-context";

import { downloadXlsx, printHtml } from "../browser-files";
import { invoiceHtml } from "../invoice";
import { FEATURE_LABELS, periodLabel, presetRange, type UsageFeature } from "../types";
import { getMyAccounting, getTeamAccounting } from "../user-accounting.functions";
import { invoiceInputs, lineTime, myExcelRows, teamExcelRows } from "../user-export";
import {
  LINE_PAGE_SIZE,
  LINE_PAGE_SIZES,
  SOURCE_LABELS,
  type MyUsage,
  type TeamUsage,
} from "../user-types";
import { buildXlsx } from "../xlsx";
import { AiBalanceCard } from "./ai-balance-card";
import { DateRangeControls, isValidRange, type DateRange } from "./date-range";
import { FilterSelect } from "./filter-select";

type LinePageSize = (typeof LINE_PAGE_SIZES)[number];

const int = new Intl.NumberFormat("en");
const bdt = (n: number) =>
  `৳${new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
const TEAM_PAGE_SIZE = 10;
const TEAM_PAGE_SIZES = [10, 25, 50, 100, 0] as const;

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function UserAccountingPage() {
  const workspaceId = useWorkspaceId();
  const [range, setRange] = useState<DateRange>(() => presetRange("this_month", new Date()));
  const [tab, setTab] = useState<"mine" | "team">("mine");
  /** A team member opened from the Team tab; null shows the viewer's own. */
  const [member, setMember] = useState<{ id: string; label: string } | null>(null);
  const valid = isValidRange(range);

  // The page's own usage tells us whether the viewer may see the team.
  const fetchMine = useServerFn(getMyAccounting);
  const mine = useQuery({
    queryKey: ["accounting-mine", workspaceId, range.from, range.to],
    queryFn: () =>
      fetchMine({
        data: { workspaceId: workspaceId!, ...range, page: 1, userId: null },
      }) as Promise<MyUsage>,
    enabled: !!workspaceId && valid,
    placeholderData: (previous) => previous,
  });
  const canSeeTeam = mine.data?.can_see_team ?? false;

  return (
    <PageShell title="Accounting" className="py-4 lg:py-5">
      <AiBalanceCard className="mb-3" />
      <Tabs
        value={canSeeTeam ? tab : "mine"}
        onValueChange={(v) => {
          setTab(v as "mine" | "team");
          setMember(null);
        }}
        className="space-y-3"
      >
        {/* Dates and (for owners and admins) the Team switch, on one line. */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <DateRangeControls range={range} onChange={setRange} />
          </div>
          {canSeeTeam && (
            <TabsList>
              <TabsTrigger value="mine" className="gap-1.5">
                <Wallet className="h-4 w-4" /> My usage
              </TabsTrigger>
              <TabsTrigger value="team" className="gap-1.5">
                <Users className="h-4 w-4" /> Team
              </TabsTrigger>
            </TabsList>
          )}
        </div>
        {!valid && (
          <p className="text-xs text-destructive">Pick a start date on or before the end date.</p>
        )}

        <TabsContent value="mine" className="mt-0">
          <UsageDetails range={range} userId={null} />
        </TabsContent>
        {canSeeTeam && (
          <TabsContent value="team" className="mt-0">
            {member ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setMember(null)}
                  >
                    <ArrowLeft className="h-4 w-4" /> Back to team
                  </Button>
                  <span className="text-sm font-medium">{member.label}</span>
                </div>
                <UsageDetails range={range} userId={member.id} />
              </div>
            ) : (
              <TeamTable range={range} onOpen={(id, label) => setMember({ id, label })} />
            )}
          </TabsContent>
        )}
      </Tabs>
    </PageShell>
  );
}

/** One person's usage: totals, breakdowns, every reply, and their files. */
function UsageDetails({ range, userId }: { range: DateRange; userId: string | null }) {
  const workspaceId = useWorkspaceId();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<LinePageSize>(LINE_PAGE_SIZE);
  // Filters on the list of replies; null means all.
  const [feature, setFeature] = useState<UsageFeature | null>(null);
  const [connection, setConnection] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => setPage(1), [range, userId, feature, connection, day, pageSize]);
  // A day outside a new date range would match nothing.
  useEffect(() => setDay(null), [range]);
  const filtered = Boolean(feature || connection || day);

  const fetchUsage = useServerFn(getMyAccounting);
  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: [
      "accounting-details",
      workspaceId,
      userId,
      range.from,
      range.to,
      page,
      pageSize,
      feature,
      connection,
      day,
    ],
    queryFn: () =>
      fetchUsage({
        data: {
          workspaceId: workspaceId!,
          ...range,
          page,
          pageSize,
          userId,
          feature,
          connection,
          day,
        },
      }) as Promise<MyUsage>,
    enabled: !!workspaceId && isValidRange(range),
    placeholderData: (previous) => previous,
  });

  if (error)
    return (
      <p className="text-sm text-destructive">{errorText(error, "Couldn't load the usage.")}</p>
    );
  if (isLoading || !data) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }

  const pageCount = Math.max(1, Math.ceil(data.lines_total / data.page_size));
  const fileName = `orbit-accounting-${data.user.email ?? data.user.id}-${data.from}_${data.to}`;

  function downloadExcel() {
    const rows = myExcelRows(data!);
    downloadXlsx(
      buildXlsx(rows, {
        sheetName: "My AI cost",
        widths: [12, 12, 24, 30, 16, 34, 10, 14],
        boldRows: [0, rows.length - 1],
      }),
      `${fileName}.xlsx`,
    );
  }

  function printInvoice() {
    const { user, report } = invoiceInputs(data!);
    if (!printHtml(invoiceHtml(user, report, new Date())))
      toast.error("Couldn't open the invoice.");
  }

  return (
    <div className="space-y-3">
      <StatStrip
        items={[
          { label: "Total cost", value: bdt(data.total.cost_bdt), icon: Wallet, tone: "primary" },
          {
            label: "AI replies",
            value: int.format(data.total.calls),
            icon: MessageSquare,
            tone: "sky",
          },
          {
            label: "Input tokens",
            value: int.format(data.total.input_tokens),
            icon: ArrowDownToLine,
            tone: "emerald",
          },
          {
            label: "Output tokens",
            value: int.format(data.total.output_tokens),
            icon: ArrowUpFromLine,
            tone: "amber",
          },
        ]}
        note={
          data.total.unpriced_calls > 0
            ? `${int.format(data.total.unpriced_calls)} replies had no known price and are counted at ৳0.`
            : undefined
        }
      />

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="min-w-0 overflow-hidden">
          <div className="space-y-3 border-b p-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              Every reply
              <span className="font-normal text-muted-foreground">
                {int.format(data.lines_total)}
              </span>
              {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={downloadExcel}>
                  <Download className="h-4 w-4" /> Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5"
                  onClick={printInvoice}
                  title="Opens the print dialog; choose Save as PDF"
                >
                  <FileText className="h-4 w-4" /> Invoice
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                label="Feature"
                allLabel="All features"
                value={feature}
                onChange={(v) => setFeature(v as UsageFeature | null)}
                options={data.by_feature.map((f) => ({
                  value: f.feature,
                  label: FEATURE_LABELS[f.feature] ?? f.feature,
                  hint: int.format(f.calls),
                }))}
              />
              <FilterSelect
                label="Page"
                allLabel="All Pages"
                value={connection}
                onChange={setConnection}
                options={data.by_connection.map((c) => ({
                  value: c.integration_id ?? "own",
                  label: c.name ?? "Own use (AI Posts, playground)",
                  hint: int.format(c.calls),
                }))}
              />
              <FilterSelect
                label="Date"
                allLabel="All dates"
                value={day}
                onChange={setDay}
                options={[...data.by_day].reverse().map((d) => ({
                  value: d.day,
                  label: periodLabel(d.day, d.day),
                  hint: int.format(d.calls),
                }))}
              />
              {filtered && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9"
                  onClick={() => {
                    setFeature(null);
                    setConnection(null);
                    setDay(null);
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </div>
          {data.lines.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">
              {filtered ? "No replies match these filters." : "No AI use in these dates."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Time</TableHead>
                    <TableHead>Feature</TableHead>
                    <TableHead>Page or channel</TableHead>
                    <TableHead className="text-right">Input</TableHead>
                    <TableHead className="text-right">Output</TableHead>
                    <TableHead className="pr-4 text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.lines.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="whitespace-nowrap pl-4 text-xs">
                        {lineTime(l.created_at)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {FEATURE_LABELS[l.feature] ?? l.feature}
                        {l.source !== "orbit" && (
                          <span
                            className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              l.source === "own_key"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {SOURCE_LABELS[l.source]}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {l.connection ?? "Own use"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {int.format(l.input_tokens)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {int.format(l.output_tokens)}
                      </TableCell>
                      <TableCell className="pr-4 text-right tabular-nums">
                        {l.cost_bdt === null ? "—" : bdt(l.cost_bdt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                {/* Totals of every reply the filters match, not just this page. */}
                <TableFooter>
                  <TableRow className="hover:bg-transparent">
                    <TableCell className="pl-4 font-semibold" colSpan={3}>
                      {filtered ? "Total (filtered)" : "Total"} · {int.format(data.lines_sum.calls)}{" "}
                      replies
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {int.format(data.lines_sum.input_tokens)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {int.format(data.lines_sum.output_tokens)}
                    </TableCell>
                    <TableCell className="pr-4 text-right font-semibold tabular-nums">
                      {bdt(data.lines_sum.cost_bdt)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          )}
          {data.lines_total > 0 && (
            <Pager
              page={data.page}
              pageCount={pageCount}
              onPage={setPage}
              total={data.lines_total}
              pageSize={pageSize}
              onPageSize={(n) => setPageSize(n as LinePageSize)}
              sizes={LINE_PAGE_SIZES}
            />
          )}
        </Card>

        <div className="space-y-3">
          {data.plan_tokens && <PlanMeter tokens={data.plan_tokens} />}
          <SourceCard sources={data.by_source} />
          <Breakdown
            title="By feature"
            rows={data.by_feature.map((f) => ({
              key: f.feature,
              label: FEATURE_LABELS[f.feature] ?? f.feature,
              calls: f.calls,
              cost: f.cost_bdt,
            }))}
          />
          <Breakdown
            title="By Page or channel"
            rows={data.by_connection.map((c) => ({
              key: c.integration_id ?? "own",
              label: c.name ?? "Own use (AI Posts, playground)",
              sub: c.provider ?? undefined,
              calls: c.calls,
              cost: c.cost_bdt,
            }))}
          />
        </div>
      </div>
    </div>
  );
}

/** Owners and admins: every member's total; click one for their details. */
function TeamTable({
  range,
  onOpen,
}: {
  range: DateRange;
  onOpen: (userId: string, label: string) => void;
}) {
  const workspaceId = useWorkspaceId();
  const fetchTeam = useServerFn(getTeamAccounting);
  const { data, isLoading, error } = useQuery({
    queryKey: ["accounting-team", workspaceId, range.from, range.to],
    queryFn: () =>
      fetchTeam({ data: { workspaceId: workspaceId!, ...range } }) as Promise<TeamUsage>,
    enabled: !!workspaceId && isValidRange(range),
    placeholderData: (previous) => previous,
  });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [teamSize, setTeamSize] = useState<number>(TEAM_PAGE_SIZE);
  useEffect(() => setPage(1), [query, range, teamSize]);

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (data?.members ?? []).filter((m) => {
      const hay = `${m.name ?? ""} ${m.email ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [data, query]);
  const size = teamSize === 0 ? Math.max(filtered.length, 1) : teamSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pageCount);
  const shown = filtered.slice((current - 1) * size, current * size);

  if (error)
    return (
      <p className="text-sm text-destructive">{errorText(error, "Couldn't load the team.")}</p>
    );

  function downloadExcel() {
    if (!data) return;
    const rows = teamExcelRows(data);
    downloadXlsx(
      buildXlsx(rows, {
        sheetName: "Team AI cost",
        widths: [12, 12, 26, 30, 10, 10, 14, 14, 14],
        boldRows: [0, rows.length - 1],
      }),
      `orbit-team-accounting-${data.from}_${data.to}.xlsx`,
    );
  }

  return (
    <div className="space-y-4">
      <StatStrip
        items={[
          {
            label: "Team total",
            value: data ? bdt(data.total.cost_bdt) : "…",
            icon: Wallet,
            tone: "primary",
          },
          {
            label: "AI replies",
            value: data ? int.format(data.total.calls) : "…",
            icon: MessageSquare,
            tone: "sky",
          },
          {
            label: "Members",
            value: data ? int.format(data.members.length) : "…",
            icon: Users,
            tone: "emerald",
          },
        ]}
      />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <span className="text-sm font-semibold">Members</span>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email"
              className="h-9 pl-8"
              aria-label="Search members"
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={downloadExcel}
            disabled={!data}
          >
            <Download className="h-4 w-4" /> Download Excel
          </Button>
        </div>
        {isLoading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : shown.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            {query ? `No member matches “${query}”.` : "No members."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Replies</TableHead>
                  <TableHead className="text-right">Input tokens</TableHead>
                  <TableHead className="text-right">Output tokens</TableHead>
                  <TableHead className="pr-4 text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((m) => {
                  const label = m.name ?? m.email ?? m.user_id;
                  return (
                    <TableRow
                      key={m.user_id}
                      className="cursor-pointer"
                      onClick={() => onOpen(m.user_id, label)}
                    >
                      <TableCell className="pl-4">
                        <p className="font-medium">{label}</p>
                        {m.name && m.email && (
                          <p className="text-xs text-muted-foreground">{m.email}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm capitalize text-muted-foreground">
                        {m.role ?? "Left"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {int.format(m.calls)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {int.format(m.input_tokens)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {int.format(m.output_tokens)}
                      </TableCell>
                      <TableCell className="pr-4 text-right font-semibold tabular-nums">
                        {bdt(m.cost_bdt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {filtered.length > 0 && (
          <Pager
            page={current}
            pageCount={pageCount}
            onPage={setPage}
            total={filtered.length}
            pageSize={teamSize}
            onPageSize={setTeamSize}
            sizes={TEAM_PAGE_SIZES}
          />
        )}
      </Card>
    </div>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ key: string; label: string; sub?: string; calls: number; cost: number }>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.cost));
  return (
    <Card className="p-3">
      <p className="mb-2 text-sm font-semibold">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No AI use in these dates.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="min-w-0 truncate">
                  {r.label}
                  {r.sub && (
                    <span className="ml-1.5 text-xs capitalize text-muted-foreground">{r.sub}</span>
                  )}
                </span>
                <span className="shrink-0 tabular-nums">
                  {bdt(r.cost)}
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    {int.format(r.calls)} replies
                  </span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted">
                <div
                  className="h-1.5 rounded-full bg-primary"
                  style={{ width: `${Math.max(2, (r.cost / max) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Pager({
  page,
  pageCount,
  onPage,
  total,
  pageSize,
  onPageSize,
  sizes,
}: {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  total: number;
  pageSize: number;
  onPageSize?: (size: number) => void;
  sizes?: readonly number[];
}) {
  const size = pageSize === 0 ? Math.max(total, 1) : pageSize;
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  return (
    <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
      <span className="tabular-nums">
        {int.format(from)}–{int.format(to)} of {int.format(total)}
      </span>
      {onPageSize && sizes && (
        <label className="flex items-center gap-2">
          Rows
          <select
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
            className="h-8 rounded-md border bg-background px-2 text-xs"
            aria-label="Rows per page"
          >
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "All" : n}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="ml-auto flex items-center gap-1">
        <Button
          size="icon"
          variant="outline"
          className="h-8 w-8"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="px-2 tabular-nums">
          Page {page} of {pageCount}
        </span>
        <Button
          size="icon"
          variant="outline"
          className="h-8 w-8"
          onClick={() => onPage(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** [BYOK · Ahasanul] This month's plan tokens (Orbit AI + free model). */
function PlanMeter({ tokens }: { tokens: { used: number; limit: number; enforced: boolean } }) {
  const unlimited = tokens.limit === -1;
  const pct = unlimited
    ? 0
    : tokens.limit === 0
      ? 100
      : Math.min(100, (tokens.used / tokens.limit) * 100);
  return (
    <Card className="p-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">Plan AI tokens</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          {int.format(tokens.used)} / {unlimited ? "∞" : int.format(tokens.limit)}
        </p>
      </div>
      <div className="h-2 rounded-full bg-muted">
        <div
          className={`h-2 rounded-full ${pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-warning" : "bg-primary"}`}
          style={{ width: `${unlimited ? 0 : Math.max(2, pct)}%` }}
        />
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        This month, Orbit AI and the free model. Your own API keys don't count.
        {tokens.enforced && pct >= 100 && " AI replies are off until you upgrade."}
      </p>
    </Card>
  );
}

/** [BYOK · Ahasanul] Orbit AI, free model and own key, apart. */
function SourceCard({ sources }: { sources: MyUsage["by_source"] }) {
  if (sources.length === 0) return null;
  return (
    <Card className="p-3">
      <p className="mb-2 text-sm font-semibold">By AI source</p>
      <div className="space-y-1.5">
        {sources.map((src) => (
          <div key={src.source} className="flex items-baseline justify-between gap-3 text-xs">
            <span>
              {SOURCE_LABELS[src.source]}
              <span className="ml-1.5 text-muted-foreground">{int.format(src.tokens)} tokens</span>
            </span>
            <span className="text-right tabular-nums">
              {bdt(src.cost_bdt)}
              {src.source === "own_key" && src.provider_estimate_bdt > 0 && (
                <span className="block text-[10px] text-muted-foreground">
                  your provider ≈ {bdt(src.provider_estimate_bdt)}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

const TONES = {
  primary: "border-primary/20 bg-primary/10 text-primary",
  sky: "border-sky-500/20 bg-sky-500/10 text-sky-600 dark:text-sky-400",
  emerald: "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  amber: "border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400",
} as const;

type StatItem = {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: keyof typeof TONES;
};

/** Totals as small coloured tiles in one row, so they catch the eye without
 *  pushing the table down. */
function StatStrip({ items, note }: { items: StatItem[]; note?: string }) {
  return (
    <div className="space-y-1">
      <div
        className={`grid grid-cols-2 gap-3 ${items.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
      >
        {items.map((i) => (
          <div
            key={i.label}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${TONES[i.tone]}`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background/70">
              <i.icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium opacity-80">{i.label}</p>
              <p className="truncate text-xl font-semibold tabular-nums text-foreground">
                {i.value}
              </p>
            </div>
          </div>
        ))}
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
