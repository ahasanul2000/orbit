// [KNOWLEDGE-TABLE · Ahasanul] Searching and paging the knowledge base table.
export const SOURCE_PAGE_SIZES = [10, 25, 50] as const;

type Searchable = {
  title: string;
  url: string | null;
  content: string | null;
};

/** Sources whose name, link or text has the query in it. */
export function filterSources<T extends Searchable>(sources: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return sources;
  return sources.filter((s) =>
    [s.title, s.url, s.content].some((field) => field?.toLowerCase().includes(q)),
  );
}

/** One page of the rows. A page past the end (after deleting or searching) shows the last one. */
export function pageOf<T>(rows: T[], page: number, size: number) {
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * size;
  return { rows: rows.slice(start, start + size), page: current, pageCount, start };
}
