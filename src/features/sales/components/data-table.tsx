// [SALES · Ahasanul] The Sales page's data table: a click on a column heading
// sorts by it (ascending, descending, back to the list's own order), and the
// rows come in pages (10, 25, 50 or 100 a page) with page numbers below.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";

import {
  DEFAULT_PAGE_SIZE,
  nextSort,
  PAGE_SIZES,
  pageCount,
  pageWindow,
  sortRows,
  type SortDir,
  type SortState,
} from "../table";

export type Column<T> = {
  key: string;
  header: string;
  /** `index`: the row's place in the whole sorted list (0-based). */
  cell: (row: T, index: number) => ReactNode;
  /** What the column sorts by; no sort for this column without it. */
  sort?: (row: T) => string | number | null | undefined;
  /** The first click's direction: numbers and dates read best biggest first. */
  firstDir?: SortDir;
  align?: "right";
  className?: string;
};

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  rowTitle,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  rowTitle?: string;
}) {
  const [sort, setSort] = useState<SortState>(null);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);

  // A new list (another filter or search) starts on its first page.
  useEffect(() => setPage(1), [rows]);

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    return col?.sort ? sortRows(rows, col.sort, sort!.dir) : rows;
  }, [rows, columns, sort]);
  const pages = pageCount(sorted.length, size);
  const current = Math.min(page, pages);
  const start = (current - 1) * size;
  const shown = sorted.slice(start, start + size);

  return (
    <div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => {
                const active = sort?.key === c.key ? sort.dir : null;
                const Icon =
                  active === "asc" ? ArrowUp : active === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <TableHead
                    key={c.key}
                    className={cn(c.align === "right" && "text-right", c.className)}
                    aria-sort={
                      active === "asc" ? "ascending" : active === "desc" ? "descending" : undefined
                    }
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        className={cn(
                          "inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground",
                          active && "text-foreground",
                          c.align === "right" && "flex-row-reverse",
                        )}
                        onClick={() => {
                          setSort((s) => nextSort(s, c.key, c.firstDir ?? "asc"));
                          setPage(1);
                        }}
                      >
                        {c.header}
                        <Icon className={cn("h-3.5 w-3.5", !active && "opacity-40")} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row, i) => (
              <TableRow
                key={rowKey(row)}
                className={onRowClick && "cursor-pointer"}
                tabIndex={onRowClick ? 0 : undefined}
                title={rowTitle}
                onClick={onRowClick && (() => onRowClick(row))}
                onKeyDown={onRowClick && ((e) => e.key === "Enter" && onRowClick(row))}
              >
                {columns.map((c) => (
                  <TableCell
                    key={c.key}
                    className={cn(c.align === "right" && "text-right tabular-nums", c.className)}
                  >
                    {c.cell(row, start + i)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span>
            {sorted.length ? `${start + 1}–${start + shown.length}` : "0"} of {sorted.length}
          </span>
          <Select
            value={String(size)}
            onValueChange={(v) => {
              setSize(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[7.5rem]" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} per page
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {pages > 1 && (
          <nav className="flex items-center gap-1" aria-label="Pages">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Previous page"
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {pageWindow(current, pages).map((n, i) =>
              n === "…" ? (
                <span key={`gap-${i}`} className="px-1.5">
                  …
                </span>
              ) : (
                <Button
                  key={n}
                  variant={n === current ? "default" : "ghost"}
                  size="icon"
                  className="h-8 min-w-8 px-2 tabular-nums"
                  aria-current={n === current ? "page" : undefined}
                  onClick={() => setPage(n)}
                >
                  {n}
                </Button>
              ),
            )}
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Next page"
              disabled={current >= pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </nav>
        )}
      </div>
    </div>
  );
}
