import { useState, useRef, useEffect } from "react";
import {
  Package,
  Wrench,
  MoreHorizontal,
  Edit2,
  Trash2,
  ExternalLink,
  Clock,
  Boxes,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Minus,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CatalogItem } from "@/lib/inventory.types";
import { useAdjustStock, useDeleteCatalogItem } from "@/hooks/use-inventory";
import { cn, normalizeMediaUrl } from "@/lib/utils";

export function InventoryItemCard({
  item,
  onEdit,
}: {
  item: CatalogItem;
  onEdit: (item: CatalogItem) => void;
}) {
  const deleteMut = useDeleteCatalogItem();
  const adjustStockMut = useAdjustStock();
  const [localStock, setLocalStock] = useState(Number(item.stock_quantity) || 0);
  const [isEditingInline, setIsEditingInline] = useState(false);
  const [inlineValue, setInlineValue] = useState(String(item.stock_quantity ?? 0));
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const pendingStockRef = useRef<number | null>(null);

  // Sync with item.stock_quantity if updated from outside and not locally pending
  useEffect(() => {
    if (pendingStockRef.current === null) {
      const q = Number(item.stock_quantity) || 0;
      setLocalStock(q);
      setInlineValue(String(q));
    }
  }, [item.stock_quantity]);

  const isProduct = item.type === "product";
  const hasImage = item.media && item.media.length > 0;
  const isOutOfStock = isProduct && item.track_stock && localStock <= 0;
  const isLowStock =
    isProduct &&
    item.track_stock &&
    localStock > 0 &&
    localStock <= (item.low_stock_alert ?? 5);

  const attrEntries = Object.entries(item.attributes || {}).slice(0, 4);

  async function handleDelete() {
    if (!confirm(`Are you sure you want to delete ${item.name}?`)) return;
    try {
      await deleteMut.mutateAsync(item.id);
      toast.success(`${item.name} deleted`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete item");
    }
  }

  function handleQuickStock(delta: number) {
    const current = pendingStockRef.current !== null ? pendingStockRef.current : localStock;
    const nextStock = Math.max(0, current + delta);
    pendingStockRef.current = nextStock;
    setLocalStock(nextStock);
    setInlineValue(String(nextStock));

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(async () => {
      const target = pendingStockRef.current !== null ? pendingStockRef.current : nextStock;
      pendingStockRef.current = null;
      try {
        await adjustStockMut.mutateAsync({ id: item.id, quantity: target });
      } catch {
        setLocalStock(item.stock_quantity);
        setInlineValue(String(item.stock_quantity));
      }
    }, 350);
  }

  function handleInlineSubmit() {
    setIsEditingInline(false);
    const parsed = parseInt(inlineValue, 10);
    const valid = isNaN(parsed) ? localStock : Math.max(0, parsed);
    if (valid !== localStock) {
      setLocalStock(valid);
      setInlineValue(String(valid));
      adjustStockMut.mutateAsync({ id: item.id, quantity: valid }).catch(() => {
        setLocalStock(item.stock_quantity);
        setInlineValue(String(item.stock_quantity));
      });
    }
  }

  return (
    <Card className="flex flex-col overflow-hidden transition-all duration-200 hover:shadow-elevated border-border/60">
      {/* Top Header & Thumbnail */}
      <div className="p-4 pb-3 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge
                variant={isProduct ? "default" : "secondary"}
                className={cn(
                  "gap-1 text-[10px] font-medium tracking-wide uppercase",
                  isProduct ? "bg-primary/90" : "bg-purple-600/10 text-purple-600 border-purple-200",
                )}
              >
                {isProduct ? <Package className="h-3 w-3" /> : <Wrench className="h-3 w-3" />}
                {isProduct ? "Product" : "Service"}
              </Badge>

              {item.category_name && (
                <Badge variant="outline" className="text-[10px] font-normal text-muted-foreground">
                  {item.category_name}
                </Badge>
              )}

              {/* Status Badge */}
              {isProduct ? (
                isOutOfStock ? (
                  <Badge variant="destructive" className="text-[10px] gap-1">
                    <AlertTriangle className="h-2.5 w-2.5" /> Out of stock
                  </Badge>
                ) : isLowStock ? (
                  <Badge variant="secondary" className="text-[10px] text-amber-600 bg-amber-500/10 border-amber-200 gap-1">
                    <AlertTriangle className="h-2.5 w-2.5" /> Low stock ({item.stock_quantity})
                  </Badge>
                ) : item.track_stock ? (
                  <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-200 bg-emerald-50/50 gap-1">
                    <CheckCircle2 className="h-2.5 w-2.5" /> {localStock} {item.unit || "pcs"}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-200">
                    In Stock
                  </Badge>
                )
              ) : (
                item.duration_minutes && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground gap-1">
                    <Clock className="h-2.5 w-2.5" /> {item.duration_minutes} min
                  </Badge>
                )
              )}
              {/* Warranty Badge */}
              {item.warranty && (
                <Badge variant="secondary" className="text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200/50 gap-1 font-normal">
                  <ShieldCheck className="h-2.5 w-2.5 text-blue-600" /> {item.warranty}
                </Badge>
              )}
              {/* Channel Availability Badge */}
              {!Array.isArray(item.assigned_channels) || item.assigned_channels.length === 0 ? (
                <Badge variant="outline" className="text-[10px] text-muted-foreground border-dashed font-normal">
                  All Channels
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] text-primary border-primary/30 bg-primary/5 font-normal">
                  {item.assigned_channels.length} {item.assigned_channels.length === 1 ? "Channel" : "Channels"}
                </Badge>
              )}
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground -mr-1">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="text-xs">
                <DropdownMenuItem onClick={() => onEdit(item)} className="gap-2 cursor-pointer">
                  <Edit2 className="h-3.5 w-3.5" /> Edit details
                </DropdownMenuItem>
                {item.action_url && (
                  <DropdownMenuItem asChild className="gap-2 cursor-pointer">
                    <a href={item.action_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" /> Open direct link
                    </a>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={handleDelete} className="gap-2 text-destructive cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Title & SKU */}
          <div className="mt-2.5 flex gap-3">
            {hasImage && (
              <div className="h-14 w-14 rounded-md border overflow-hidden flex-shrink-0 bg-muted">
                <img
                  src={normalizeMediaUrl(item.media[0])}
                  alt={item.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-semibold tracking-tight line-clamp-1">{item.name}</h4>
              {item.sku && <div className="text-[11px] font-mono text-muted-foreground mt-0.5">Product Code: {item.sku}</div>}
              {item.specification && (
                <p className="text-xs text-muted-foreground line-clamp-2 mt-1 leading-relaxed">
                  {item.specification}
                </p>
              )}
              {!item.specification && item.description && (
                <p className="text-xs text-muted-foreground line-clamp-2 mt-1 leading-relaxed">
                  {item.description}
                </p>
              )}
            </div>
          </div>

          {/* Dynamic Specifications / Deliverables Pills */}
          {attrEntries.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {attrEntries.map(([k, v], idx) => (
                <span
                  key={idx}
                  className="rounded bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                >
                  <strong className="font-medium text-foreground">{k}:</strong> {String(v)}
                </span>
              ))}
            </div>
          )}

          {!isProduct && item.deliverables && item.deliverables.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.deliverables.slice(0, 3).map((d, idx) => (
                <span key={idx} className="rounded bg-purple-50 text-[10px] text-purple-700 px-1.5 py-0.5">
                  ✓ {d}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Pricing and Quick Stock Controls Footer */}
        <div className="mt-4 pt-3 border-t flex items-center justify-between">
          <div>
            <div className="text-sm font-bold tracking-tight text-foreground">
              {item.pricing_type === "starting_from" && <span className="text-[11px] font-normal text-muted-foreground mr-1">Starts at</span>}
              {item.price.toLocaleString("en-US")} <span className="text-xs font-normal text-muted-foreground">{item.currency || "BDT"}</span>
              {item.pricing_type === "hourly" && <span className="text-xs font-normal text-muted-foreground"> / hr</span>}
            </div>
            {item.compare_at_price && item.compare_at_price > item.price && (
              <div className="text-[10px] text-muted-foreground line-through">
                {item.compare_at_price.toLocaleString("en-US")} {item.currency}
              </div>
            )}
          </div>

          {/* Quick Stock adjustments for Products */}
          {isProduct && item.track_stock ? (
            <div className="flex items-center gap-1 bg-secondary/50 rounded-lg border border-border/70 p-0.5">
              <Button
                size="icon"
                variant="ghost"
                type="button"
                className="h-6 w-6 text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  handleQuickStock(-1);
                }}
                disabled={localStock <= 0}
                title="Decrease stock"
              >
                <Minus className="h-3 w-3" />
              </Button>

              {isEditingInline ? (
                <input
                  type="number"
                  min="0"
                  autoFocus
                  value={inlineValue}
                  onChange={(e) => setInlineValue(e.target.value)}
                  onBlur={handleInlineSubmit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleInlineSubmit();
                    if (e.key === "Escape") {
                      setIsEditingInline(false);
                      setInlineValue(String(localStock));
                    }
                  }}
                  className="w-12 h-5 text-center text-xs font-semibold bg-background border rounded px-0.5 focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                />
              ) : (
                <span
                  onClick={() => setIsEditingInline(true)}
                  title="Click to type exact stock quantity"
                  className="text-xs font-semibold px-1.5 min-w-[24px] text-center cursor-pointer hover:bg-background/60 rounded transition-colors select-none font-mono"
                >
                  {localStock}
                </span>
              )}

              <Button
                size="icon"
                variant="ghost"
                type="button"
                className="h-6 w-6 text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  handleQuickStock(1);
                }}
                title="Increase stock"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs font-normal"
              onClick={() => onEdit(item)}
            >
              Configure
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
