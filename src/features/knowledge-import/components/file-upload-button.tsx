// [KNOWLEDGE-UPLOAD · Ahasanul] "Upload file" on the knowledge base form:
// reads an Excel, CSV, PDF, Word or text file and puts its text in the form.
import { useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useWorkspaceId } from "@/lib/orbit-context";

import { extractKnowledgeFile, type ExtractedFile } from "../knowledge-import.functions";

const ACCEPT = ".xlsx,.xls,.csv,.pdf,.docx,.txt,.md";
const MAX_BYTES = 10 * 1024 * 1024;

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read the file."));
    reader.readAsDataURL(file);
  });

export function FileUploadButton({ onLoaded }: { onLoaded: (file: ExtractedFile) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const workspaceId = useWorkspaceId();
  const extract = useServerFn(extractKnowledgeFile);
  const run = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_BYTES) throw new Error("File is larger than 10 MB.");
      const dataUrl = await readAsDataUrl(file);
      return extract({ data: { workspaceId: workspaceId!, fileName: file.name, dataUrl } });
    },
    onSuccess: (file) => {
      onLoaded(file);
      toast.success(
        file.truncated
          ? "File read. It was long, so only the first ~200 KB of text was kept."
          : "File read. Check the text, then Add & index.",
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't read the file."),
  });

  return (
    <>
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
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!workspaceId || run.isPending}
        onClick={() => input.current?.click()}
      >
        {run.isPending ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
        ) : (
          <FileUp className="mr-1.5 h-4 w-4" />
        )}
        Upload file
      </Button>
    </>
  );
}
