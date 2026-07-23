import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Upload, FileText, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useWorkspaceId } from "@/lib/orbit-context";
import { importContactsCsv } from "@/lib/segments.functions";
import { parseCsv, autoMap, type CsvColumnMap } from "@/lib/csv";

type Props = { open: boolean; onOpenChange: (o: boolean) => void };

export function ImportContactsCsvDialog({ open, onOpenChange }: Props) {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const importFn = useServerFn(importContactsCsv);

  const [rows, setRows] = useState<string[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [map, setMap] = useState<CsvColumnMap | null>(null);
  const [importTag, setImportTag] = useState("");
  const [segmentName, setSegmentName] = useState("");
  const [result, setResult] = useState<{ created: number; updated: number; failed: number; skipped: number; segment_id: string | null } | null>(null);

  const reset = () => {
    setRows([]); setHeaders([]); setMap(null); setImportTag(""); setSegmentName(""); setResult(null);
  };

  const onFile = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File too large (max 5 MB)");
      return;
    }
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.length < 2) {
      toast.error("CSV must have a header row plus at least one data row");
      return;
    }
    const hdrs = parsed[0].map((h) => h.trim());
    setHeaders(hdrs);
    setRows(parsed.slice(1));
    setMap(autoMap(hdrs));
    const base = file.name.replace(/\.csv$/i, "").slice(0, 40).replace(/[^\w-]+/g, "-").toLowerCase();
    setImportTag(`import-${base}`);
    setSegmentName(`${file.name.replace(/\.csv$/i, "")} import`);
  };

  const preview = useMemo(() => {
    if (!map) return [];
    return rows.slice(0, 5).map((r) => ({
      full_name: map.full_name != null ? r[map.full_name] : "",
      email: map.email != null ? r[map.email] : "",
      phone: map.phone != null ? r[map.phone] : "",
    }));
  }, [rows, map]);

  const validRows = useMemo(() => {
    if (!map || map.full_name == null) return [];
    return rows
      .map((r) => {
        const name = (r[map.full_name!] ?? "").trim();
        if (!name) return null;
        const email = map.email != null ? (r[map.email] ?? "").trim() : "";
        const phone = map.phone != null ? (r[map.phone] ?? "").trim() : "";
        const tagsRaw = map.tags != null ? (r[map.tags] ?? "") : "";
        const scoreRaw = map.lead_score != null ? (r[map.lead_score] ?? "") : "";
        const notes = map.notes != null ? (r[map.notes] ?? "").trim() : "";
        const emailValid = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        return {
          full_name: name.slice(0, 200),
          email: emailValid ? email : undefined,
          phone: phone || undefined,
          tags: tagsRaw
            ? tagsRaw.split(/[,;|]/).map((t: string) => t.trim()).filter(Boolean).slice(0, 20)
            : [],
          lead_score: scoreRaw ? Math.max(0, Math.min(100, parseInt(scoreRaw) || 0)) : undefined,
          notes: notes || undefined,
        };
      })
      .filter(Boolean) as Array<{ full_name: string; email?: string; phone?: string; tags: string[]; lead_score?: number; notes?: string }>;
  }, [rows, map]);

  const runImport = useMutation({
    mutationFn: () => importFn({
      data: {
        workspaceId: workspaceId!,
        rows: validRows.slice(0, 5000) as never,
        extra_tags: importTag ? [importTag] : undefined,
        create_segment: importTag && segmentName ? { name: segmentName, tag: importTag } : undefined,
      },
    }),
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries({ queryKey: ["contacts"] });
      qc.invalidateQueries({ queryKey: ["segments", workspaceId] });
      toast.success(`${r.created} created · ${r.updated} updated${r.failed ? ` · ${r.failed} failed` : ""}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import contacts from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV with headers. Duplicates by email are merged. Optionally tag all imported
            rows and create a segment for follow-up.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" /> <span className="font-semibold">Import complete</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-3 rounded bg-emerald-500/10">
                <div className="text-2xl font-bold text-emerald-600">{result.created}</div>
                <div className="text-xs text-muted-foreground">Created</div>
              </div>
              <div className="p-3 rounded bg-blue-500/10">
                <div className="text-2xl font-bold text-blue-600">{result.updated}</div>
                <div className="text-xs text-muted-foreground">Updated</div>
              </div>
              <div className="p-3 rounded bg-amber-500/10">
                <div className="text-2xl font-bold text-amber-600">{result.skipped}</div>
                <div className="text-xs text-muted-foreground">Skipped</div>
              </div>
              <div className="p-3 rounded bg-red-500/10">
                <div className="text-2xl font-bold text-red-600">{result.failed}</div>
                <div className="text-xs text-muted-foreground">Failed</div>
              </div>
            </div>
            {result.segment_id && (
              <p className="text-sm text-muted-foreground text-center">
                A new segment "{segmentName}" was created and can be used as a journey trigger.
              </p>
            )}
          </div>
        ) : rows.length === 0 ? (
          <label className="block cursor-pointer">
            <div className="border-2 border-dashed rounded-lg p-10 text-center hover:bg-muted/30 transition">
              <Upload className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
              <p className="font-medium">Click to upload a CSV file</p>
              <p className="text-xs text-muted-foreground mt-1">
                Expected columns: full_name (required), email, phone, tags, lead_score, notes
              </p>
            </div>
            <input type="file" accept=".csv,text/csv" className="hidden"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          </label>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm">
              <FileText className="h-4 w-4" />
              <span className="font-medium">{rows.length} rows detected</span>
              <Badge variant="secondary">{validRows.length} valid</Badge>
            </div>

            <div>
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">Column mapping</Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {(["full_name", "email", "phone", "tags", "lead_score", "notes"] as const).map((field) => (
                  <div key={field}>
                    <Label className="text-xs capitalize">{field.replace("_", " ")}{field === "full_name" && " *"}</Label>
                    <Select
                      value={map?.[field] != null ? String(map![field]) : "none"}
                      onValueChange={(v) => setMap((m) => ({ ...(m ?? autoMap(headers)), [field]: v === "none" ? null : parseInt(v) }))}>
                      <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">— none —</SelectItem>
                        {headers.map((h, i) => (
                          <SelectItem key={i} value={String(i)}>{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded border overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="p-2 text-left">Name</th>
                    <th className="p-2 text-left">Email</th>
                    <th className="p-2 text-left">Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((p, i) => (
                    <tr key={i} className="border-t">
                      <td className="p-2">{p.full_name || <span className="text-red-500">—</span>}</td>
                      <td className="p-2">{p.email}</td>
                      <td className="p-2">{p.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Tag all imported (optional)</Label>
                <Input value={importTag} onChange={(e) => setImportTag(e.target.value)}
                  placeholder="import-jan-2026" />
              </div>
              <div>
                <Label>Create segment from tag (optional)</Label>
                <Input value={segmentName} onChange={(e) => setSegmentName(e.target.value)}
                  placeholder="January 2026 leads" />
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          {result ? (
            <Button onClick={() => { reset(); onOpenChange(false); }}>Done</Button>
          ) : rows.length > 0 && (
            <>
              <Button variant="outline" onClick={reset}>Choose different file</Button>
              <Button
                disabled={validRows.length === 0 || runImport.isPending || map?.full_name == null}
                onClick={() => runImport.mutate()}>
                {runImport.isPending ? "Importing…" : `Import ${validRows.length} contacts`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
