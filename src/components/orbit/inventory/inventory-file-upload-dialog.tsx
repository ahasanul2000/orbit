import { useState, useRef, useCallback } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  EyeOff,
  XCircle,
  Sparkles,
  Radio,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCatalogCategories,
  useUploadAndParseCatalogFile,
  useBulkCreateCatalogItems,
  useRollbackCatalogImportBatch,
} from "@/hooks/use-inventory";
import { useWorkspaceChannels } from "@/features/users/hooks";
import { useWorkspaceId } from "@/lib/orbit-context";
import { useQueryClient } from "@tanstack/react-query";
import type { ParsedCatalogItem } from "@/lib/inventory.types";
import { cn, normalizeMediaUrl } from "@/lib/utils";

export interface InventoryImportTask {
  status: "idle" | "parsing" | "saving" | "completed" | "cancelled" | "error";
  progress: number;
  statusText: string;
  fileName: string;
  fileSize: number;
  channelId: string;
  channelName: string;
  categoryId: string;
  totalProducts: number;
  savedProducts: number;
  parsedItems: ParsedCatalogItem[];
  isMinimized: boolean;
  startImport: (args: {
    file: File;
    channelId: string;
    channelName: string;
    categoryId: string;
  }) => Promise<void>;
  cancelImport: () => Promise<void>;
  setIsMinimized: (val: boolean) => void;
  resetTask: () => void;
}

export function useInventoryImportTask({
  onSuccess,
}: {
  onSuccess?: () => void;
} = {}): InventoryImportTask {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const parseMut = useUploadAndParseCatalogFile();
  const bulkCreateMut = useBulkCreateCatalogItems();
  const rollbackMut = useRollbackCatalogImportBatch();

  const [status, setStatus] = useState<
    "idle" | "parsing" | "saving" | "completed" | "cancelled" | "error"
  >("idle");
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [channelId, setChannelId] = useState("");
  const [channelName, setChannelName] = useState("");
  const [categoryId, setCategoryId] = useState("none");
  const [totalProducts, setTotalProducts] = useState(0);
  const [savedProducts, setSavedProducts] = useState(0);
  const [parsedItems, setParsedItems] = useState<ParsedCatalogItem[]>([]);
  const [isMinimized, setIsMinimized] = useState(false);

  const isCancelledRef = useRef(false);
  const insertedIdsRef = useRef<string[]>([]);

  const resetTask = useCallback(() => {
    setStatus("idle");
    setProgress(0);
    setStatusText("");
    setFileName("");
    setFileSize(0);
    setChannelId("");
    setChannelName("");
    setCategoryId("none");
    setTotalProducts(0);
    setSavedProducts(0);
    setParsedItems([]);
    setIsMinimized(false);
    isCancelledRef.current = false;
    insertedIdsRef.current = [];
  }, []);

  const cancelImport = useCallback(async () => {
    isCancelledRef.current = true;
    setStatus("cancelled");
    setStatusText("Cancelling upload and deleting added products...");

    if (insertedIdsRef.current.length > 0) {
      try {
        await rollbackMut.mutateAsync({ itemIds: insertedIdsRef.current });
        toast.info("Upload cancelled. All added products have been deleted.");
      } catch (err: any) {
        toast.error("Failed to delete partially added products: " + err?.message);
      }
    } else {
      toast.info("Upload cancelled.");
    }

    resetTask();
  }, [rollbackMut, resetTask]);

  const startImport = useCallback(
    async ({
      file,
      channelId: targetChannelId,
      channelName: targetChannelName,
      categoryId: targetCategoryId,
    }: {
      file: File;
      channelId: string;
      channelName: string;
      categoryId: string;
    }) => {
      isCancelledRef.current = false;
      insertedIdsRef.current = [];
      setFileName(file.name);
      setFileSize(file.size);
      setChannelId(targetChannelId);
      setChannelName(targetChannelName);
      setCategoryId(targetCategoryId);
      setStatus("parsing");
      setProgress(15);
      setStatusText(`Reading ${file.name} and analyzing content...`);

      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        if (isCancelledRef.current) return;

        setProgress(30);
        setStatusText("AI analyzing entire document text & extracting products...");

        const parseRes = await parseMut.mutateAsync({
          fileName: file.name,
          fileBase64: base64,
        });

        if (isCancelledRef.current) return;

        const items = parseRes.items || [];
        if (items.length === 0) {
          toast.warning("No products could be extracted from this file. Please verify the format.");
          setStatus("idle");
          setProgress(0);
          setParsedItems([]);
          return;
        }

        setStatus("saving");
        setParsedItems(items);
        setTotalProducts(items.length);
        setSavedProducts(0);
        setProgress(40);
        setStatusText(`Found ${items.length} products. Saving to inventory...`);

        const defaultAssignedChannels =
          targetChannelId === "all" ? [] : [targetChannelId];

        // Process in batches of 25 items for stability and responsive rollback
        const BATCH_SIZE = 25;
        let savedCount = 0;

        for (let i = 0; i < items.length; i += BATCH_SIZE) {
          if (isCancelledRef.current) break;

          const batch = items.slice(i, i + BATCH_SIZE).map((item) => ({
            ...item,
            category_id: targetCategoryId === "none" ? null : targetCategoryId,
            assigned_channels: defaultAssignedChannels,
          }));

          const res = await bulkCreateMut.mutateAsync({
            items: batch,
            defaultAssignedChannels,
          });

          if (res && Array.isArray(res.insertedIds)) {
            insertedIdsRef.current.push(...res.insertedIds);
          }

          savedCount += batch.length;
          setSavedProducts(savedCount);

          const pct = Math.min(
            96,
            40 + Math.round((savedCount / items.length) * 56),
          );
          setProgress(pct);
          setStatusText(`Saving products: ${savedCount} of ${items.length} completed...`);

          if (isCancelledRef.current) break;
        }

        if (isCancelledRef.current) {
          setStatus("cancelled");
          setStatusText("Cancelling upload and deleting added products...");
          if (insertedIdsRef.current.length > 0) {
            await rollbackMut.mutateAsync({ itemIds: insertedIdsRef.current });
          }
          toast.info("Upload cancelled. All added products have been deleted.");
          resetTask();
          return;
        }

        setProgress(100);
        setStatus("completed");
        setStatusText(`Successfully imported ${items.length} products!`);
        toast.success(`Successfully imported ${items.length} products into your inventory!`);

        qc.invalidateQueries({ queryKey: ["catalog-items"] });
        qc.invalidateQueries({ queryKey: ["plan-snapshot"] });
        onSuccess?.();

        setTimeout(() => {
          resetTask();
        }, 1200);
      } catch (err: any) {
        if (isCancelledRef.current) return;
        setStatus("error");
        setStatusText(err?.message || "Failed to process file.");
        toast.error(err?.message || "Failed to import products.");

        if (insertedIdsRef.current.length > 0) {
          try {
            await rollbackMut.mutateAsync({ itemIds: insertedIdsRef.current });
            toast.info("Rolled back partially added products.");
          } catch {
            // ignore rollback error
          }
        }
      }
    },
    [parseMut, bulkCreateMut, rollbackMut, qc, onSuccess, resetTask],
  );

  return {
    status,
    progress,
    statusText,
    fileName,
    fileSize,
    channelId,
    channelName,
    categoryId,
    totalProducts,
    savedProducts,
    parsedItems,
    isMinimized,
    startImport,
    cancelImport,
    setIsMinimized,
    resetTask,
  };
}

export function InventoryFileUploadDialog({
  open,
  onOpenChange,
  task,
  channels: propChannels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: InventoryImportTask;
  channels?: Array<{ id: string; display_name: string; provider: string }>;
}) {
  const localTask = useInventoryImportTask();
  const activeTask = task || localTask;

  const [isDragging, setIsDragging] = useState(false);
  const [selectedChannelId, setSelectedChannelId] = useState<string>("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("none");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: categories = [] } = useCatalogCategories();
  const { data: fetchedChannels = [] } = useWorkspaceChannels();
  const channels = propChannels || fetchedChannels;

  const isBusy = activeTask.status === "parsing" || activeTask.status === "saving";

  function handleClose() {
    if (isBusy) {
      // If busy, closing hides the dialog to continue in background
      activeTask.setIsMinimized(true);
    }
    onOpenChange(false);
  }

  function getChannelDisplayName(id: string): string {
    if (id === "all") return "All Channels (Common Catalog)";
    const found = channels.find((c) => c.id === id);
    if (!found) return id;
    return `${found.display_name} (${found.provider.toUpperCase()})`;
  }

  async function handleFileSelect(selectedFile: File) {
    if (!selectedChannelId) {
      toast.error("Please select a target channel first. Channel selection is mandatory.");
      return;
    }

    const validExts = [".xlsx", ".xls", ".csv", ".tsv", ".pdf", ".docx", ".doc", ".txt"];
    const ext = "." + (selectedFile.name.split(".").pop() || "").toLowerCase();
    if (!validExts.includes(ext)) {
      toast.error(
        "Unsupported file type. Please upload Excel (.xlsx, .xls, .csv), PDF (.pdf), or Word (.docx, .doc) files.",
      );
      return;
    }

    if (selectedFile.size > 25 * 1024 * 1024) {
      toast.error("File size exceeds 25MB limit.");
      return;
    }

    const chName = getChannelDisplayName(selectedChannelId);
    await activeTask.startImport({
      file: selectedFile,
      channelId: selectedChannelId,
      channelName: chName,
      categoryId: selectedCategoryId,
    });
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    if (!selectedChannelId) {
      toast.error("Please select a target channel first. Channel selection is mandatory.");
      return;
    }
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      handleFileSelect(droppedFile);
    }
  }

  async function downloadSampleTemplate() {
    const headers = [
      "Product Code",
      "Product Name",
      "Price (MRP) TAKA",
      "Stock Quantity",
      "Specification",
      "Warranty",
      "Image URL",
    ];
    const sampleRows = [
      [
        "PRD-001",
        "Yamaha R15 V4 Racing Blue",
        450000,
        15,
        "Engine: 155cc; Color: Racing Blue; ABS: Dual Channel; Fuel: Petrol",
        "2 Years Official Warranty",
        "https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=400",
      ],
      [
        "PRD-002",
        "Sony WH-1000XM5 Wireless Headphones",
        38500,
        25,
        "Color: Black; Battery Life: 30 Hours; Connectivity: Bluetooth 5.2; Noise Cancelling: Yes",
        "1 Year Brand Warranty",
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400",
      ],
      [
        "PRD-003",
        "Logitech MX Master 3S Ergonomic Mouse",
        12500,
        0,
        "Sensor: 8000 DPI Darkfield; Charging: USB-C Fast Charge; Connectivity: Bluetooth / Bolt",
        "1 Year Replacement",
        "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400",
      ],
    ];

    try {
      const XLSX = await import("xlsx");
      const wsData = [headers, ...sampleRows];
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      ws["!cols"] = [
        { wch: 16 },
        { wch: 38 },
        { wch: 18 },
        { wch: 16 },
        { wch: 60 },
        { wch: 28 },
        { wch: 38 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Inventory Products");
      XLSX.writeFile(wb, "orbit_inventory_sample_template.xlsx");
      toast.success("Excel template (.xlsx) downloaded! Compatible with Excel and Google Sheets.");
    } catch {
      const csvRows = [
        headers.join(","),
        ...sampleRows.map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","),
        ),
      ];
      const blob = new Blob(["\uFEFF" + csvRows.join("\r\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", "orbit_inventory_sample_template.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Sample template downloaded (CSV).");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">
                Import Products from File
              </DialogTitle>
              <DialogDescription className="text-xs">
                Upload an Excel sheet (.xlsx, .xls, .csv), PDF, or Word document to automatically extract and add products.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* PROCESSING & LOADING STATE */}
        {isBusy ? (
          <div className="space-y-6 py-6 px-2 text-center">
            <div className="relative mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary shadow-inner">
              <Loader2 className="h-8 w-8 animate-spin" />
              <Sparkles className="h-4 w-4 text-primary absolute -top-1 -right-1 animate-pulse" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-foreground">
                {activeTask.status === "parsing"
                  ? "AI Analyzing Document..."
                  : "Adding Products to Inventory..."}
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {activeTask.statusText}
              </p>
            </div>

            <div className="max-w-md mx-auto space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-mono text-primary font-semibold">
                  {activeTask.progress}%
                </span>
              </div>
              <div className="w-full bg-secondary rounded-full h-2.5 overflow-hidden shadow-inner">
                <div
                  className="bg-primary h-2.5 rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${activeTask.progress}%` }}
                />
              </div>
              {activeTask.totalProducts > 0 && (
                <div className="text-[11px] text-muted-foreground pt-0.5">
                  Saved {activeTask.savedProducts} of {activeTask.totalProducts} products
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
              <Badge variant="outline" className="text-xs font-normal py-1 px-2.5">
                File: {activeTask.fileName}
              </Badge>
              <Badge variant="secondary" className="text-xs font-normal py-1 px-2.5">
                Channel: {activeTask.channelName}
              </Badge>
            </div>

            <div className="flex items-center justify-center gap-3 pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={() => {
                  activeTask.setIsMinimized(true);
                  onOpenChange(false);
                }}
              >
                <EyeOff className="h-3.5 w-3.5" />
                Hide (Continue in Background)
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={activeTask.cancelImport}
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel (Delete Added Products)
              </Button>
            </div>

            {/* Live Extracted Products Preview */}
            {activeTask.parsedItems && activeTask.parsedItems.length > 0 && (
              <div className="mt-4 text-left border rounded-lg overflow-hidden bg-background">
                <div className="bg-muted/50 p-2.5 border-b flex items-center justify-between text-xs font-semibold">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    <span>Detected Products ({activeTask.parsedItems.length})</span>
                  </div>
                  <Badge variant="outline" className="text-[10px] font-normal">
                    {activeTask.savedProducts} / {activeTask.parsedItems.length} saved
                  </Badge>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y text-xs">
                  {activeTask.parsedItems.map((item, idx) => {
                    const isSaved = idx < activeTask.savedProducts;
                    return (
                      <div key={idx} className="p-2.5 flex items-center justify-between gap-3 hover:bg-muted/20">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {item.media && item.media.length > 0 ? (
                            <img
                              src={normalizeMediaUrl(item.media[0])}
                              alt=""
                              className="h-8 w-8 rounded object-cover border shrink-0 bg-muted"
                              loading="lazy"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded bg-muted grid place-items-center text-muted-foreground shrink-0">
                              <UploadCloud className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-foreground truncate">{item.name}</div>
                            <div className="text-[10px] text-muted-foreground flex items-center gap-2 font-mono">
                              {item.sku && <span>Code: {item.sku}</span>}
                              <span>{item.price > 0 ? `৳${item.price.toLocaleString()}` : "Price: ৳0"}</span>
                              {item.stock_quantity !== undefined && <span>Stock: {item.stock_quantity}</span>}
                            </div>
                          </div>
                        </div>
                        <div>
                          {isSaved ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-emerald-600 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 gap-1 font-normal"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Saved
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px] text-muted-foreground gap-1 font-normal">
                              <Loader2 className="h-2.5 w-2.5 animate-spin" /> In Queue
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* IDLE / SELECTION STATE */
          <div className="space-y-4 pt-1">
            {/* Target Channel Selection (MANDATORY) */}
            <div className="rounded-xl border p-4 bg-muted/20 space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <Radio className="h-3.5 w-3.5 text-primary" />
                    <span>Target Channel <strong className="text-destructive">* (Mandatory)</strong></span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Select which channel this catalog is dedicated to, or choose &ldquo;All Channels&rdquo; for a common catalog.
                  </p>
                </div>
                {selectedChannelId && (
                  <Badge variant="outline" className="text-[10px] text-primary border-primary/40 bg-primary/5">
                    Channel Selected
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <Select
                    value={selectedChannelId}
                    onValueChange={setSelectedChannelId}
                  >
                    <SelectTrigger
                      className={cn(
                        "h-9 text-xs",
                        !selectedChannelId
                          ? "border-destructive/60 bg-destructive/5 text-muted-foreground"
                          : "border-primary/50 bg-background",
                      )}
                    >
                      <SelectValue placeholder="Select Target Channel (Mandatory) *" />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value="all">
                        All Channels (Common Catalog)
                      </SelectItem>
                      {channels.map((ch) => (
                        <SelectItem key={ch.id} value={ch.id}>
                          {ch.display_name} ({ch.provider.toUpperCase()})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!selectedChannelId && (
                    <p className="text-[10px] text-destructive mt-1 font-medium">
                      * You must select a channel before uploading a file.
                    </p>
                  )}
                </div>

                <div>
                  <Select
                    value={selectedCategoryId}
                    onValueChange={setSelectedCategoryId}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Assign Category (Optional)" />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value="none">Uncategorized (No Category)</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* File Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (selectedChannelId) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => {
                if (!selectedChannelId) {
                  toast.error("Please select a target channel first. Channel selection is mandatory.");
                  return;
                }
                fileInputRef.current?.click();
              }}
              className={cn(
                "relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors duration-150",
                !selectedChannelId
                  ? "opacity-70 cursor-not-allowed border-muted-foreground/20 bg-muted/10"
                  : isDragging
                    ? "border-primary bg-primary/5 cursor-pointer"
                    : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30 cursor-pointer",
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                disabled={!selectedChannelId}
                accept=".xlsx,.xls,.csv,.tsv,.pdf,.docx,.doc,.txt"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) handleFileSelect(chosen);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              />
              <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary mb-3">
                <UploadCloud className="h-6 w-6" />
              </div>
              <div className="text-sm font-semibold text-foreground">
                {!selectedChannelId
                  ? "Select a channel above to enable file upload"
                  : "Click to browse or drag and drop your file here"}
              </div>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                Supported formats: <strong>Excel (.xlsx, .xls, .csv)</strong>, <strong>PDF (.pdf)</strong>, <strong>Word (.docx, .doc)</strong>
              </p>

              <div className="flex items-center gap-2 mt-4 flex-wrap justify-center">
                <Badge variant="outline" className="gap-1 text-[11px] font-normal py-0.5">
                  <FileSpreadsheet className="h-3 w-3 text-emerald-600" /> Excel / CSV
                </Badge>
                <Badge variant="outline" className="gap-1 text-[11px] font-normal py-0.5">
                  <FileText className="h-3 w-3 text-red-600" /> PDF Document
                </Badge>
                <Badge variant="outline" className="gap-1 text-[11px] font-normal py-0.5">
                  <FileText className="h-3 w-3 text-blue-600" /> Word / DOCX
                </Badge>
              </div>
            </div>

            {/* Format Suggestion & Column Guide */}
            <div className="rounded-xl border border-border/80 bg-secondary/15 p-4 sm:p-5 text-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border/60">
                <div className="space-y-0.5">
                  <div className="font-semibold text-foreground flex items-center gap-2 text-sm">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <span>Recommended File Format &amp; Column Structure</span>
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Follow this standard table format for clean, seamless, and 100% accurate product imports.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={downloadSampleTemplate}
                  className="h-8 gap-1.5 shrink-0 text-xs font-medium border-emerald-500/30 hover:border-emerald-500 hover:bg-emerald-500/5 text-foreground"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  Download Template (Excel / Sheets)
                </Button>
              </div>

              {/* Column Table Overview */}
              <div className="overflow-x-auto rounded-lg border border-border/70 bg-background/80 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/40 text-[11px] font-semibold text-muted-foreground">
                      <th className="py-2 px-3">Column Header</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Example Value</th>
                      <th className="py-2 px-3">Format Recommendation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 text-[12px]">
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Product Code
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px] font-normal py-0">Recommended</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        PRD-101 / YMH-R15
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Unique SKU or model code. Re-uploading with matching code automatically updates existing items.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Product Name
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="default" className="text-[10px] font-normal py-0 bg-primary/90 text-primary-foreground">Required</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground text-[11px]">
                        Yamaha R15 V4 Racing Blue
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Full descriptive title of the item. Clear names improve AI Agent answers and search accuracy.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Price (MRP) TAKA
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="default" className="text-[10px] font-normal py-0 bg-primary/90 text-primary-foreground">Required</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        450000 <span className="text-[10px] text-muted-foreground/60">(or 1,250.00)</span>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Standard numeric price. Currency symbols like ৳ or BDT are stripped and normalized automatically.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Stock Quantity
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="secondary" className="text-[10px] font-normal py-0">Optional (Default: 0)</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        15 <span className="text-[10px] text-muted-foreground/60">(or leave empty)</span>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Available units in stock. If omitted or left blank, the item is automatically saved with 0 stock.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Specification
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px] font-normal py-0">Recommended</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground text-[11px]">
                        Engine: 155cc; Color: Blue; ABS: Yes
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Separate attribute pairs with semicolon (<code className="font-mono text-[10px] bg-muted px-1 py-0.5 rounded">;</code>) or line breaks for AI attributes extraction.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Warranty
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="secondary" className="text-[10px] font-normal py-0">Optional</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground text-[11px] whitespace-nowrap">
                        2 Years Official Warranty
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Plain text duration or warranty policy quoted directly to customer questions.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                        Image URL
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge variant="secondary" className="text-[10px] font-normal py-0">Optional</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        https://example.com/item.jpg
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        Direct image link or photo URL. Automatically attached as product media. (You can also upload images directly in the product dialog).
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Best Practice Tips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                <div className="flex items-start gap-2 rounded-lg bg-background/60 p-2.5 border border-border/50">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-foreground">First Row as Headers:</strong> Place your column titles in Row 1. Avoid merged header cells or blank columns before data.
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg bg-background/60 p-2.5 border border-border/50">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-foreground">Universal AI Processing:</strong> Orbit extracts products from any text, table, PDF, Word, or Excel format seamlessly.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Floating bar that appears in the bottom-right corner when an upload task is hidden/minimized
 */
export function InventoryBackgroundImportBar({
  task,
  onOpenDialog,
}: {
  task: InventoryImportTask;
  onOpenDialog: () => void;
}) {
  const isBusy = task.status === "parsing" || task.status === "saving";
  if (!task.isMinimized || !isBusy) {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-primary/30 bg-background/95 p-3.5 shadow-2xl backdrop-blur-md max-w-md w-full animate-in slide-in-from-bottom-5">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary shadow-inner">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="truncate">{task.fileName || "Processing Catalog"}</span>
          <span className="text-primary font-mono ml-2">{task.progress}%</span>
        </div>
        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
          {task.statusText}
        </p>
        <div className="w-full bg-secondary rounded-full h-1.5 mt-2 overflow-hidden">
          <div
            className="bg-primary h-1.5 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${task.progress}%` }}
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 pl-1 border-l">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          onClick={onOpenDialog}
          title="Open Dialog"
        >
          View
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="h-7 px-2 text-xs"
          onClick={task.cancelImport}
          title="Cancel and rollback"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
