import { useState, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Package,
  Wrench,
  Plus,
  Search,
  FolderTree,
  Boxes,
  AlertTriangle,
  CheckCircle,
  Filter,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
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
  useCatalogItems,
} from "@/hooks/use-inventory";
import { usePlanSnapshot } from "@/hooks/use-billing";
import { useOrbit } from "@/lib/orbit-context";
import { useWorkspaceChannels } from "@/features/users/hooks";
import type { CatalogItem } from "@/lib/inventory.types";
import { InventoryItemCard } from "@/components/orbit/inventory/inventory-item-card";
import { InventoryItemDialog } from "@/components/orbit/inventory/inventory-item-dialog";
import { InventoryCategoryDialog } from "@/components/orbit/inventory/inventory-category-dialog";
import {
  InventoryFileUploadDialog,
  InventoryBackgroundImportBar,
  useInventoryImportTask,
} from "@/components/orbit/inventory/inventory-file-upload-dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/inventory")({
  head: () => ({ meta: [{ title: "Inventory & Services — Orbit Chatbot" }] }),
  component: InventoryPage,
});

function InventoryPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "product" | "service">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);

  const importTask = useInventoryImportTask();

  const { isOwner, assignedChannels } = useOrbit();
  const { data: allChannels = [] } = useWorkspaceChannels();

  const availableChannels = useMemo(() => {
    const list = isOwner
      ? allChannels
      : !assignedChannels || assignedChannels.length === 0
        ? []
        : allChannels.filter((c) => assignedChannels.includes(c.id));
    const seen = new Set<string>();
    return list.filter((c) => {
      if (!c.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [isOwner, assignedChannels, allChannels]);

  const { data: categories = [] } = useCatalogCategories();
  const { data: snapshot } = usePlanSnapshot();

  const catalogFilters = useMemo(
    () => ({
      type: typeFilter,
      status: statusFilter === "all" ? undefined : statusFilter,
      categoryId: categoryFilter === "all" ? undefined : categoryFilter,
      channelId: channelFilter === "all" ? undefined : channelFilter,
      search: search.trim() || undefined,
    }),
    [typeFilter, statusFilter, categoryFilter, channelFilter, search],
  );

  const { data: items = [], isLoading } = useCatalogItems(catalogFilters);

  const inventoryLimit = (snapshot?.limits as any)?.inventory_items ?? -1;
  const isLimitReached = inventoryLimit > 0 && items.length >= inventoryLimit;

  // Calculate Metrics
  const metrics = useMemo(() => {
    const total = items.length;
    const products = items.filter((i) => i.type === "product");
    const services = items.filter((i) => i.type === "service");
    const lowStock = products.filter(
      (p) => p.track_stock && p.stock_quantity <= (p.low_stock_alert ?? 5),
    ).length;

    return { total, products: products.length, services: services.length, lowStock };
  }, [items]);

  function handleOpenCreate() {
    if (isLimitReached) {
      toast.error(`Inventory limit reached (${items.length}/${inventoryLimit} items). Please upgrade your plan.`);
      return;
    }
    setEditingItem(null);
    setDialogOpen(true);
  }

  function handleEditItem(item: CatalogItem) {
    setEditingItem(item);
    setDialogOpen(true);
  }

  return (
    <PageShell
      title="Inventory & Services"
      description="Manage products, custom specifications, service packages, and live stock for your business and AI Assistant."
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 h-8 text-xs"
            onClick={() => setCategoryDialogOpen(true)}
          >
            <FolderTree className="h-3.5 w-3.5" /> Categories
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 h-8 text-xs border-primary/30 text-primary hover:bg-primary/5 hover:text-primary font-medium"
            onClick={() => {
              importTask.setIsMinimized(false);
              setUploadDialogOpen(true);
            }}
          >
            <UploadCloud className="h-3.5 w-3.5" /> Upload File (XLS/PDF/DOC)
          </Button>
          <Button size="sm" className="gap-1.5 h-8 text-xs shadow-sm" onClick={handleOpenCreate}>
            <Plus className="h-3.5 w-3.5" /> Add Product / Service
          </Button>
        </div>
      }
    >
      {/* Plan Inventory Limit Banner */}
      {isLimitReached && (
        <div className="mb-6 flex flex-col gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3.5 text-sm text-amber-800 dark:text-amber-300 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              You have reached your plan limit of <strong>{inventoryLimit}</strong> inventory items ({metrics.total}/{inventoryLimit}). Upgrade your plan to add more products or services.
            </span>
          </div>
          <Button size="sm" variant="outline" asChild className="h-7 text-xs border-amber-500/30 bg-background/50 hover:bg-background">
            <Link to="/billing" search={{ sslcz: undefined, tran: undefined, overdue: undefined }}>Upgrade Plan</Link>
          </Button>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <Card className="p-4 flex items-center justify-between border-border/60">
          <div>
            <div className="text-xs font-medium text-muted-foreground">Total Catalog Items</div>
            <div className="text-2xl font-bold mt-1 tracking-tight">
              {metrics.total}
              {inventoryLimit > 0 && (
                <span className="text-sm font-normal text-muted-foreground"> / {inventoryLimit}</span>
              )}
            </div>
          </div>
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
            <Boxes className="h-5 w-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between border-border/60">
          <div>
            <div className="text-xs font-medium text-muted-foreground">Products</div>
            <div className="text-2xl font-bold mt-1 tracking-tight">{metrics.products}</div>
          </div>
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600">
            <Package className="h-5 w-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between border-border/60">
          <div>
            <div className="text-xs font-medium text-muted-foreground">Services & Packages</div>
            <div className="text-2xl font-bold mt-1 tracking-tight">{metrics.services}</div>
          </div>
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-purple-500/10 text-purple-600">
            <Wrench className="h-5 w-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between border-border/60">
          <div>
            <div className="text-xs font-medium text-muted-foreground">Low / Out of Stock</div>
            <div className="text-2xl font-bold mt-1 tracking-tight text-amber-600">{metrics.lowStock}</div>
          </div>
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-500/10 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, SKU, or specs..."
            className="pl-8 h-9 text-xs"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Type Toggle Tabs */}
          <div className="flex rounded-lg border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition",
                typeFilter === "all" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter("product")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition flex items-center gap-1",
                typeFilter === "product" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Package className="h-3 w-3" /> Products
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter("service")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition flex items-center gap-1",
                typeFilter === "service" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Wrench className="h-3 w-3" /> Services
            </button>
          </div>

          {/* Category Dropdown */}
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Channel Filter Dropdown */}
          <Select value={channelFilter} onValueChange={setChannelFilter}>
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue placeholder="Channel" />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="all">All Channels</SelectItem>
              <SelectItem value="common">Common (All Pages)</SelectItem>
              {availableChannels.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.display_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Status Dropdown */}
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-32 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Grid of Items */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="h-44 animate-pulse p-5 bg-muted/30" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary mb-3">
            <Package className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold">No products or services found</h3>
          <p className="mt-1 text-xs text-muted-foreground max-w-sm">
            {search || typeFilter !== "all" || categoryFilter !== "all"
              ? "Try adjusting your search query or filter selections."
              : "Start by adding your first product, machinery, service package, or consultation."}
          </p>
          <div className="flex items-center gap-2 mt-4 flex-wrap justify-center">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 h-8 text-xs border-primary/30 text-primary hover:bg-primary/5"
              onClick={() => {
                importTask.setIsMinimized(false);
                setUploadDialogOpen(true);
              }}
            >
              <UploadCloud className="h-3.5 w-3.5" /> Upload File (XLS/PDF/DOC)
            </Button>
            <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={handleOpenCreate}>
              <Plus className="h-3.5 w-3.5" /> Add Product or Service
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <InventoryItemCard key={item.id} item={item} onEdit={handleEditItem} />
          ))}
        </div>
      )}

      {/* Dialogs */}
      <InventoryItemDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialItem={editingItem}
      />

      <InventoryCategoryDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
      />

      <InventoryFileUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        task={importTask}
        channels={availableChannels}
      />

      {/* Floating Background Progress Bar */}
      <InventoryBackgroundImportBar
        task={importTask}
        onOpenDialog={() => {
          importTask.setIsMinimized(false);
          setUploadDialogOpen(true);
        }}
      />
    </PageShell>
  );
}
