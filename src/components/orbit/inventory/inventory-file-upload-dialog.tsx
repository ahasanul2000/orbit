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
  Download,
  Sparkles,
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

  async function downloadSampleTemplate() {
    const headers = [
      "Product Code",
      "Product Name",
      "Price (MRP) TAKA",
      "Stock Quantity",
      "Specification",
      "Warranty",
    ];
    const sampleRows = [
      [
        "PRD-001",
        "Yamaha R15 V4 Racing Blue",
        450000,
        15,
        "Engine: 155cc; Color: Racing Blue; ABS: Dual Channel; Fuel: Petrol",
        "2 Years Official Warranty",
      ],
      [
        "PRD-002",
        "Sony WH-1000XM5 Wireless Headphones",
        38500,
        25,
        "Color: Black; Battery Life: 30 Hours; Connectivity: Bluetooth 5.2; Noise Cancelling: Yes",
        "1 Year Brand Warranty",
      ],
      [
        "PRD-003",
        "Logitech MX Master 3S Ergonomic Mouse",
        12500,
        0,
        "Sensor: 8000 DPI Darkfield; Charging: USB-C Fast Charge; Connectivity: Bluetooth / Bolt",
        "1 Year Replacement",
      ],
    ];

    try {
      const XLSX = await import("xlsx");
      const wsData = [headers, ...sampleRows];
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Set clean column widths for Excel and Google Sheets
      ws["!cols"] = [
        { wch: 16 }, // Product Code
        { wch: 38 }, // Product Name
        { wch: 18 }, // Price (MRP) TAKA
        { wch: 16 }, // Stock Quantity
        { wch: 60 }, // Specification
        { wch: 28 }, // Warranty
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Inventory Products");
      XLSX.writeFile(wb, "orbit_inventory_sample_template.xlsx");
      toast.success("Excel template (.xlsx) downloaded! Compatible with Excel and Google Sheets.");
    } catch {
      // Fallback CSV download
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

              {/* Format Suggestion & Column Guide (in English) */}
              <div className="mt-4 rounded-xl border border-border/80 bg-secondary/15 p-4 sm:p-5 text-xs space-y-4">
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
                      <strong className="text-foreground">Supported File Types:</strong> Excel (.xlsx, .xls, .csv) gives the fastest parsing. Clean Word (.docx) and PDF tables are also supported.
                    </div>
                  </div>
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
                      <th className="p-2 min-w-[240px]">Product Name</th>
                      <th className="p-2 w-32">Price (MRP)</th>
                      <th className="p-2 w-24">Stock</th>
                      <th className="p-2 min-w-[300px]">Specification</th>
                      <th className="p-2 w-32">Warranty</th>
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
                          <Input
                            type="number"
                            min="0"
                            value={item.stock_quantity ?? 0}
                            onChange={(e) =>
                              handleUpdateItem(idx, {
                                stock_quantity: Math.max(0, parseInt(e.target.value, 10) || 0),
                              })
                            }
                            placeholder="0"
                            className="h-8 text-xs font-mono"
                          />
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
