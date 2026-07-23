/** Minimal RFC-4180-ish CSV parser: handles quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let i = 0;
  let inQuotes = false;
  const s = text.replace(/^\uFEFF/, "");

  while (i < s.length) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      if (ch === "\r" && s[i] === "\n") i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export type CsvColumnMap = {
  full_name: number | null;
  email: number | null;
  phone: number | null;
  tags: number | null;
  lead_score: number | null;
  notes: number | null;
};

export function autoMap(headers: string[]): CsvColumnMap {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
  const idx = (candidates: string[]) =>
    headers.findIndex((h) => candidates.includes(norm(h)));
  const m = {
    full_name: idx(["fullname", "name", "contactname", "customer"]),
    email: idx(["email", "emailaddress", "mail"]),
    phone: idx(["phone", "phonenumber", "mobile", "cell"]),
    tags: idx(["tags", "labels", "groups"]),
    lead_score: idx(["leadscore", "score"]),
    notes: idx(["notes", "note", "comment"]),
  };
  return Object.fromEntries(
    Object.entries(m).map(([k, v]) => [k, v >= 0 ? v : null]),
  ) as CsvColumnMap;
}
