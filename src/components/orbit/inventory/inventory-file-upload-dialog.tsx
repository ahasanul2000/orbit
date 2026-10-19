import { useState, useRef } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Plus,
  ShieldCheck,
  Package,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea"; // [INVENTORY-FIX · Ahasanul]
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
} from "@/hooks/use-inventory";
import { usePlanSnapshot } from "@/hooks/use-billing";
import type { ParsedCatalogItem } from "@/lib/inventory.types";
import { cn } from "@/lib/utils";

export function InventoryFileUploadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsedItems, setParsedItems] = useState<ParsedCatalogItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("none");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: categories = [] } = useCatalogCategories();
  const { data: snapshot } = usePlanSnapshot();

  const parseMut = useUploadAndParseCatalogFile();
  const bulkCreateMut = useBulkCreateCatalogItems();

  const inventoryLimit = (snapshot?.limits as any)?.inventory_items ?? -1;

  function resetState() {
    setFile(null);
    setParsedItems([]);
    setSelectedCategoryId("none");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleClose() {
    if (parseMut.isPending || bulkCreateMut.isPending) return;
    resetState();
    onOpenChange(false);
  }

  async function processFile(selectedFile: File) {
    const validExts = [".xlsx", ".xls", ".csv", ".tsv", ".pdf", ".docx", ".doc", ".txt"];
    const ext = "." + (selectedFile.name.split(".").pop() || "").toLowerCase();
    if (!validExts.includes(ext)) {
      toast.error("Unsupported file type. Please upload Excel (.xlsx, .xls, .csv), PDF (.pdf), or Word (.docx, .doc) files.");
      return;
    }

    if (selectedFile.size > 20 * 1024 * 1024) {
      toast.error("File size exceeds 20MB limit.");
      return;
    }

    setFile(selectedFile);

    // Read as Base64
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        const res = await parseMut.mutateAsync({
          fileName: selectedFile.name,
          fileBase64: base64,
        });

        if (!res.items || res.items.length === 0) {
          toast.warning("No products could be extracted from this file. Please verify the format.");
          setParsedItems([]);
        } else {
          setParsedItems(res.items);
          toast.success(`Found ${res.items.length} products ready for import!`);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to parse file.");
        setParsedItems([]);
      }
    };
    reader.onerror = () => {
      toast.error("Failed to read file.");
    };
    reader.readAsDataURL(selectedFile);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      processFile(droppedFile);
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const chosenFile = e.target.files?.[0];
    if (chosenFile) {
      processFile(chosenFile);
    }
  }

  function handleRemoveItem(idx: number) {
    setParsedItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleUpdateItem(idx: number, patch: Partial<ParsedCatalogItem>) {
    setParsedItems((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], ...patch };
      return copy;
    });
  }

  async function handleConfirmImport() {
    if (parsedItems.length === 0) {
      toast.error("No items to import.");
      return;
    }

    const itemsToImport = parsedItems.map((item) => ({
      ...item,
      category_id: selectedCategoryId === "none" ? null : selectedCategoryId,
    }));

    try {
      // [INVENTORY-FIX · Ahasanul] The import call went missing in a5327dc; nothing was saved.
      const res = await bulkCreateMut.mutateAsync(itemsToImport);
      const updated = "updated" in res ? Number(res.updated) || 0 : 0;
      const message =
        updated > 0
          ? `Successfully processed ${res.inserted + updated} products (${res.inserted} new, ${updated} updated)!`
          : `Successfully imported ${res.inserted} products into your inventory!`;
      toast.success(message);
      handleClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    }
  }

  const isParsing = parseMut.isPending;
  const isImporting = bulkCreateMut.isPending;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-6xl" /* [INVENTORY-FIX · Ahasanul] room for full product rows */>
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

        <div className="space-y-4 pt-1">
          {/* File Upload Dropzone */}
          {parsedItems.length === 0 && !isParsing && (
            <div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors duration-150",
                  isDragging
                    ? "border-primary bg-primary/5"
                    : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30",
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".xlsx,.xls,.csv,.tsv,.pdf,.docx,.doc,.txt"
                  onChange={handleFileSelect}
                />
                <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary mb-3">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <div className="text-sm font-semibold text-foreground">
                  Click to browse or drag and drop your file here
                </div>
                <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                  Supported formats: <strong>Excel (.xlsx, .xls, .csv)</strong>, <strong>PDF (.pdf)</strong>, <strong>Word (.docx, .doc)</strong>
                </p>

                {/* Badges for supported format */}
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

              {/* Supported Google Sheet / CSV format tip */}
              <div className="mt-3 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
                <div className="font-semibold text-foreground mb-1 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Supported Columns:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] mt-1.5 font-mono">
                  <div className="rounded bg-background p-1.5 border">1. Product Code</div>
                  <div className="rounded bg-background p-1.5 border">2. Product Name</div>
                  <div className="rounded bg-background p-1.5 border">3. Price (MRP) TAKA</div>
                  <div className="rounded bg-background p-1.5 border">4. Specification</div>
                  <div className="rounded bg-background p-1.5 border">5. Warranty</div>
                </div>
              </div>
            </div>
          )}

          {/* Parsing State */}
          {isParsing && (
            <div className="flex flex-col items-center justify-center p-12 text-center rounded-xl border border-dashed">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
              <div className="text-sm font-semibold">Analyzing file and extracting products...</div>
              <div className="text-xs text-muted-foreground mt-1">
                Reading columns, specifications, MRP prices, and warranties from {file?.name}
              </div>
            </div>
          )}

          {/* Parsed Items Review Table */}
          {parsedItems.length > 0 && !isParsing && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-muted/40 p-3 border">
                <div>
                  <div className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    <span>{parsedItems.length} Products Detected</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {file?.name}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    Review and verify product details below before saving into inventory.
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setParsedItems([]);
                      setFile(null);
                    }}
                    disabled={isImporting}
                  >
                    Upload Another
                  </Button>
                </div>
              </div>

              {/* Category Assignment Option */}
              <div className="flex items-center gap-2 max-w-sm">
                <span className="text-xs font-medium whitespace-nowrap">Assign Category:</span>
                <Select
                  value={selectedCategoryId}
                  onValueChange={setSelectedCategoryId}
                  disabled={isImporting}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Select Category" />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="none">Uncategorized</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Items List Table */}
              <div className="border rounded-lg overflow-hidden max-h-[46vh] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted text-muted-foreground sticky top-0 border-b font-medium">
                    <tr>
                      {/* [INVENTORY-FIX · Ahasanul] Wider columns so every value can be read before importing. */}
                      <th className="p-2 w-28">Product Code</th>
                      <th className="p-2 min-w-[260px]">Product Name</th>
                      <th className="p-2 w-40">Price (MRP)</th>
                      <th className="p-2 min-w-[320px]">Specification</th>
                      <th className="p-2 w-36">Warranty</th>
                      <th className="p-2 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {parsedItems.map((item, idx) => (
                      <tr key={idx} className="hover:bg-muted/20 transition-colors">
                        <td className="p-2 align-top">
                          <Input
                            value={item.sku}
                            onChange={(e) => handleUpdateItem(idx, { sku: e.target.value })}
                            placeholder="Code"
                            className="h-8 text-xs font-mono"
                          />
                        </td>
                        <td className="p-2 align-top">
                          <Textarea
                            value={item.name}
                            onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                            placeholder="Product Name"
                            rows={2}
                            className="min-h-0 resize-y text-xs font-medium"
                          />
                        </td>
                        <td className="p-2 align-top">
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              min="0"
                              value={item.price}
                              onChange={(e) =>
                                handleUpdateItem(idx, { price: parseFloat(e.target.value) || 0 })
                              }
                              className="h-8 min-w-[6.5rem] text-sm"
                            />
                            <span className="text-[10px] text-muted-foreground">BDT</span>
                          </div>
                        </td>
                        <td className="p-2 align-top">
                          <Textarea
                            value={item.specification}
                            onChange={(e) => handleUpdateItem(idx, { specification: e.target.value })}
                            placeholder="Specifications..."
                            rows={3}
                            className="min-h-0 resize-y text-xs text-muted-foreground"
                          />
                        </td>
                        <td className="p-2 align-top">
                          <Input
                            value={item.warranty}
                            onChange={(e) => handleUpdateItem(idx, { warranty: e.target.value })}
                            placeholder="e.g. 2 Years"
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-2 align-top text-center">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleRemoveItem(idx)}
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            disabled={isImporting}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-2 border-t mt-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isParsing || isImporting}
            className="h-8 text-xs"
          >
            Cancel
          </Button>

          {parsedItems.length > 0 && (
            <Button
              type="button"
              onClick={handleConfirmImport}
              disabled={isImporting || parsedItems.length === 0}
              className="h-8 text-xs gap-1.5 shadow-sm"
            >
              {isImporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Importing {parsedItems.length} Products...
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  Import All {parsedItems.length} Products
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
