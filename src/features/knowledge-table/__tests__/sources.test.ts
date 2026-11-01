// [KNOWLEDGE-TABLE · Ahasanul] Searching and paging the knowledge base table.
import { describe, expect, it } from "vitest";

import { filterSources, pageOf } from "../sources";

const row = (title: string, content: string | null = null, url: string | null = null) => ({
  title,
  content,
  url,
});

describe("filterSources", () => {
  const rows = [
    row("Price list", "Supro 8 lakh"),
    row("Company", "ACI Motors"),
    row("Sheet", null, "https://docs.google.com/x"),
  ];

  it("finds the query in the name, text or link, in any case", () => {
    expect(filterSources(rows, "PRICE").map((r) => r.title)).toEqual(["Price list"]);
    expect(filterSources(rows, "supro").map((r) => r.title)).toEqual(["Price list"]);
    expect(filterSources(rows, "google").map((r) => r.title)).toEqual(["Sheet"]);
  });

  it("returns everything for an empty search, nothing for no match", () => {
    expect(filterSources(rows, "  ")).toHaveLength(3);
    expect(filterSources(rows, "nope")).toEqual([]);
  });
});

describe("pageOf", () => {
  const rows = Array.from({ length: 13 }, (_, i) => i);

  it("cuts the rows into pages", () => {
    expect(pageOf(rows, 1, 10)).toMatchObject({ page: 1, pageCount: 2, start: 0 });
    expect(pageOf(rows, 2, 10).rows).toEqual([10, 11, 12]);
  });

  it("falls back to the last page when the rows shrink", () => {
    expect(pageOf(rows, 5, 10).page).toBe(2);
    expect(pageOf([], 3, 10)).toMatchObject({ rows: [], page: 1, pageCount: 1 });
  });
});
