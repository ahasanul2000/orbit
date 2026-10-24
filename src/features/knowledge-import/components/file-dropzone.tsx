// [KNOWLEDGE-UPLOAD · Ahasanul] The knowledge base form's upload area: drop a
// file on it or click to choose one. Reads an Excel, CSV, PDF, Word or text
// file and puts its text in the form's Content box.
// [KNOWLEDGE-ORGANIZE · Ahasanul] The text arrives organized by the AI; what a
// person should check is listed under the box.
import { useRef, useState, type DragEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, CloudUpload, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useWorkspaceId } from "@/lib/orbit-context";
import { cn } from "@/lib/utils";

import { extractKnowledgeFile, type ExtractedFile } from "../knowledge-import.functions";

const ACCEPT = ".xlsx,.xls,.csv,.pdf,.docx,.txt,.md";
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["Excel", "CSV", "PDF", "Word"];

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read the file."));
    reader.readAsDataURL(file);
  });

export function FileDropzone({ onLoaded }: { onLoaded: (file: ExtractedFile) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const workspaceId = useWorkspaceId();
  const extract = useServerFn(extractKnowledgeFile);
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState<{
    name: string;
    chars: number;
    organized: boolean;
    warnings: string[];
  } | null>(null);

  const run = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_BYTES) throw new Error("File is larger than 10 MB.");
      const dataUrl = await readAsDataUrl(file);
      const result = await extract({
        data: { workspaceId: workspaceId!, fileName: file.name, dataUrl },
      });
      return { result, name: file.name };
    },
    onSuccess: ({ result, name }) => {
      onLoaded(result);
      setLoaded({
        name,
        chars: result.text.length,
        organized: result.organized,
        warnings: result.warnings,
      });
      if (result.truncated)
        toast.warning("The file was long, so only the first ~200 KB of text was kept.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't read the file."),
  });

  const pending = run.isPending;
  const pick = () => !pending && input.current?.click();
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !pending) run.mutate(file);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload a file"
        onClick={pick}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick())}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          // Moving over the icon or text inside isn't leaving.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition",
          dragging
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/40",
          pending && "cursor-wait opacity-80",
          !workspaceId && "pointer-events-none opacity-50",
        )}
      >
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) run.mutate(file);
          }}
        />
        <div
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-full",
            loaded && !pending
              ? "bg-emerald-500/10 text-emerald-600"
              : "bg-primary/10 text-primary",
          )}
        >
          {pending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : loaded ? (
            <CheckCircle2 className="h-5 w-5" />
          ) : (
            <CloudUpload className="h-5 w-5" />
          )}
        </div>
        {pending ? (
          <>
            <div className="text-sm font-medium">Reading and organizing the file…</div>
            <div className="text-xs text-muted-foreground">
              A long file can take a minute or two.
            </div>
          </>
        ) : loaded ? (
          <>
            <div className="max-w-full truncate text-sm font-medium">{loaded.name}</div>
            <div className="text-xs text-muted-foreground">
              {loaded.chars.toLocaleString()} characters
              {loaded.organized ? ", organized by AI," : ""} added below. Drop another file to
              replace it.
            </div>
          </>
        ) : (
          <>
            <div className="text-sm font-medium">
              {dragging ? "Drop the file here" : "Drag & drop a file here, or click to choose"}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {TYPES.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                >
                  {t}
                </span>
              ))}
              <span className="text-[11px] text-muted-foreground">· up to 10 MB</span>
            </div>
          </>
        )}
      </div>
      {loaded && !pending && loaded.warnings.length > 0 && (
        <div className="max-h-40 overflow-y-auto rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
          <div className="mb-1 flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            Worth checking
          </div>
          <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
            {loaded.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
