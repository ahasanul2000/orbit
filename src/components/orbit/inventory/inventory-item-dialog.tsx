import { useEffect, useState, useRef } from "react";
import { Plus, Trash2, Loader2, Package, Sparkles, Wrench, X, UploadCloud, Image as ImageIcon } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCatalogCategories,
  useCreateCatalogItem,
  useUpdateCatalogItem,
  useUploadCatalogMedia,
} from "@/hooks/use-inventory";
import { useWorkspaceChannels } from "@/features/users/hooks";
import type { CatalogItem, CatalogItemInput, CatalogVariant } from "@/lib/inventory.types";
import { cn, normalizeMediaUrl } from "@/lib/utils";

const EMPTY_ITEM: CatalogItemInput = {
  type: "product",
  name: "",
  sku: "",
  description: "",
  specification: "",
  warranty: "",
  category_id: null,
  status: "active",
  price: 0,
  compare_at_price: null,
  cost_price: null,
  currency: "BDT",
  pricing_type: "fixed",
  track_stock: true,
  stock_quantity: 0,
  low_stock_alert: 5,
  unit: "pcs",
  duration_minutes: 60,
  service_type: "on_site",
  deliverables: [],
  attributes: {},
  variants: [],
  media: [],
  tags: [],
  action_url: "",
  assigned_channels: [],
};

export function InventoryItemDialog({
  open,
  onOpenChange,
  initialItem,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialItem?: CatalogItem | null;
}) {
  const { data: categories = [] } = useCatalogCategories();
  const { data: channels = [] } = useWorkspaceChannels();
  const createMut = useCreateCatalogItem();
  const updateMut = useUpdateCatalogItem();
  const uploadMediaMut = useUploadCatalogMedia();

  const [form, setForm] = useState<CatalogItemInput>(EMPTY_ITEM);
  const [attributeList, setAttributeList] = useState<Array<{ key: string; value: string }>>([]);
  const [deliverableInput, setDeliverableInput] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [mediaInput, setMediaInput] = useState("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  const isEditing = !!initialItem;
  const isProduct = form.type === "product";

  useEffect(() => {
    if (open) {
      if (initialItem) {
        setForm({
          type: initialItem.type,
          name: initialItem.name,
          sku: initialItem.sku || "",
          description: initialItem.description || "",
          specification: initialItem.specification || "",
          warranty: initialItem.warranty || "",
          category_id: initialItem.category_id || null,
          status: initialItem.status,
          price: Number(initialItem.price) || 0,
          compare_at_price: initialItem.compare_at_price ? Number(initialItem.compare_at_price) : null,
          cost_price: initialItem.cost_price ? Number(initialItem.cost_price) : null,
          currency: initialItem.currency || "BDT",
          pricing_type: initialItem.pricing_type,
          track_stock: initialItem.track_stock ?? true,
          stock_quantity: Number(initialItem.stock_quantity) || 0,
          low_stock_alert: initialItem.low_stock_alert ?? 5,
          unit: initialItem.unit || "pcs",
          duration_minutes: initialItem.duration_minutes ?? 60,
          service_type: initialItem.service_type || "on_site",
          deliverables: Array.isArray(initialItem.deliverables) ? initialItem.deliverables : [],
          attributes:
            initialItem.attributes && typeof initialItem.attributes === "object" && !Array.isArray(initialItem.attributes)
              ? initialItem.attributes
              : {},
          variants: Array.isArray(initialItem.variants) ? initialItem.variants : [],
          media: Array.isArray(initialItem.media) ? initialItem.media : [],
          tags: Array.isArray(initialItem.tags) ? initialItem.tags : [],
          action_url: initialItem.action_url || "",
          assigned_channels: Array.isArray(initialItem.assigned_channels) ? initialItem.assigned_channels : [],
        });

        // Parse attributes to array for easy UI editing
        const rawAttrs =
          initialItem.attributes && typeof initialItem.attributes === "object" && !Array.isArray(initialItem.attributes)
            ? initialItem.attributes
            : {};
        const attrs = Object.entries(rawAttrs).map(([k, v]) => ({
          key: k,
          value: String(v),
        }));
        setAttributeList(attrs);
      } else {
        setForm(EMPTY_ITEM);
        setAttributeList([]);
      }
    }
  }, [open, initialItem]);

  function addAttribute() {
    setAttributeList((prev) => [...prev, { key: "", value: "" }]);
  }

  function updateAttribute(index: number, key: string, value: string) {
    setAttributeList((prev) => {
      const copy = [...prev];
      copy[index] = { key, value };
      return copy;
    });
  }

  function removeAttribute(index: number) {
    setAttributeList((prev) => prev.filter((_, i) => i !== index));
  }

  function addDeliverable() {
    if (!deliverableInput.trim()) return;
    setForm((f) => ({
      ...f,
      deliverables: [...f.deliverables, deliverableInput.trim()],
    }));
    setDeliverableInput("");
  }

  function removeDeliverable(index: number) {
    setForm((f) => ({
      ...f,
      deliverables: f.deliverables.filter((_, i) => i !== index),
    }));
  }

  function addTag() {
    if (!tagInput.trim()) return;
    if (!form.tags.includes(tagInput.trim())) {
      setForm((f) => ({ ...f, tags: [...f.tags, tagInput.trim()] }));
    }
    setTagInput("");
  }

  function removeTag(tag: string) {
    setForm((f) => ({ ...f, tags: f.tags.filter((t) => t !== tag) }));
  }

  function addMedia() {
    if (!mediaInput.trim()) return;
    setForm((f) => ({ ...f, media: [...f.media, mediaInput.trim()] }));
    setMediaInput("");
  }

  function removeMedia(idx: number) {
    setForm((f) => ({ ...f, media: f.media.filter((_, i) => i !== idx) }));
  }

  async function handleImageFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingImage(true);
    let uploadedCount = 0;
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          toast.error(`${file.name} is not a valid image`);
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`${file.name} exceeds 10MB limit`);
          continue;
        }

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        const res = await uploadMediaMut.mutateAsync({
          fileName: file.name,
          fileBase64: dataUrl,
        });

        if (res && res.url) {
          const finalUrl = normalizeMediaUrl(res.url);
          setForm((f) => ({
            ...f,
            media: [...(f.media || []), finalUrl],
          }));
          uploadedCount++;
        }
      }
      if (uploadedCount > 0) {
        toast.success(`Uploaded ${uploadedCount} image${uploadedCount > 1 ? "s" : ""} successfully!`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload image.");
    } finally {
      setIsUploadingImage(false);
      if (imageFileInputRef.current) {
        imageFileInputRef.current.value = "";
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Please enter a name");
      return;
    }

    // Convert attributeList back to object
    const attributesObj: Record<string, string> = {};
    for (const item of attributeList) {
      if (item.key.trim()) {
        attributesObj[item.key.trim()] = item.value.trim();
      }
    }

    // If warranty is set, also store in attributesObj for AI
    if (form.warranty?.trim() && !attributesObj["Warranty"]) {
      attributesObj["Warranty"] = form.warranty.trim();
    }

    const payload: CatalogItemInput = {
      ...form,
      name: form.name.trim(),
      sku: form.sku?.trim() || null,
      price: Number(form.price) || 0,
      stock_quantity: Number(form.stock_quantity) || 0,
      compare_at_price: form.compare_at_price ? Number(form.compare_at_price) : null,
      cost_price: form.cost_price ? Number(form.cost_price) : null,
      specification: form.specification?.trim() || null,
      warranty: form.warranty?.trim() || null,
      description: form.description?.trim() || form.specification?.trim() || null,
      attributes: attributesObj,
      deliverables: Array.isArray(form.deliverables) ? form.deliverables : [],
      variants: Array.isArray(form.variants) ? form.variants : [],
      media: Array.isArray(form.media) ? form.media : [],
      tags: Array.isArray(form.tags) ? form.tags : [],
      action_url: form.action_url?.trim() || null,
      assigned_channels: Array.isArray(form.assigned_channels) ? form.assigned_channels : [],
    };

    try {
      if (isEditing && initialItem) {
        await updateMut.mutateAsync({ id: initialItem.id, item: payload });
        toast.success(`${form.name} updated successfully`);
      } else {
        await createMut.mutateAsync(payload);
        toast.success(`${form.name} added to catalog`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save item");
    }
  }

  const isBusy = createMut.isPending || updateMut.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
              {isProduct ? <Package className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">
                {isEditing ? `Edit ${isProduct ? "Product" : "Service"}` : `Add New ${isProduct ? "Product" : "Service"}`}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Configure details, pricing, warranty, and specifications for AI & customers.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Type Selector (Product vs Service) */}
          <div className="flex rounded-lg border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, type: "product" }))}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-medium transition",
                isProduct ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Package className="h-3.5 w-3.5" /> Physical / Digital Product
            </button>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, type: "service" }))}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-medium transition",
                !isProduct ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Wrench className="h-3.5 w-3.5" /> Service / Package / Consultation
            </button>
          </div>

          {/* Basic Info */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs">
                {isProduct ? "Product Code" : "Service Code / SKU"}
              </Label>
              <Input
                value={form.sku || ""}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                placeholder={isProduct ? "e.g. J284" : "e.g. SRV-AC-01"}
                className="mt-1 text-xs font-mono"
              />
            </div>

            <div>
              <Label className="text-xs">
                {isProduct ? "Product Name" : "Service Name"} <span className="text-destructive">*</span>
              </Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={isProduct ? "e.g. ACI Kitchen Scale Flat (0-5 KG)" : "e.g. AC Master Servicing..."}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div>
              <Label className="text-xs">Category</Label>
              <Select
                value={form.category_id || "none"}
                onValueChange={(v) => setForm((f) => ({ ...f, category_id: v === "none" ? null : v }))}
              >
                <SelectTrigger className="mt-1 text-xs">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Uncategorized</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs">Warranty</Label>
              <Input
                value={form.warranty || ""}
                onChange={(e) => setForm((f) => ({ ...f, warranty: e.target.value }))}
                placeholder="e.g. 2 Years, 6 Months, No Warranty"
                className="mt-1 text-xs"
              />
            </div>

            <div>
              <Label className="text-xs">Status</Label>
              <Select
                value={form.status}
                onValueChange={(v: any) => setForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger className="mt-1 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active (Available for AI & Orders)</SelectItem>
                  <SelectItem value="inactive">Inactive (Hidden)</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs">Direct Link / Checkout / Booking URL</Label>
              <Input
                value={form.action_url || ""}
                onChange={(e) => setForm((f) => ({ ...f, action_url: e.target.value }))}
                placeholder="https://..."
                className="mt-1 text-xs"
              />
            </div>
          </div>

          {/* Pricing Section */}
          <div className="rounded-lg border p-3 bg-muted/20 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center justify-between">
              <span>Pricing & Rates</span>
              <span className="text-[10px] text-muted-foreground uppercase">{form.currency}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label className="text-xs">
                  {isProduct ? "Price (MRP) TAKA" : form.pricing_type === "starting_from" ? "Starting Price (TAKA)" : "Price (TAKA)"} <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: parseFloat(e.target.value) || 0 }))}
                  className="mt-1 text-xs font-semibold"
                  placeholder="e.g. 865"
                  required
                />
              </div>

              <div>
                <Label className="text-xs">Original / Compare Price (Optional)</Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={form.compare_at_price ?? ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      compare_at_price: e.target.value ? parseFloat(e.target.value) : null,
                    }))
                  }
                  placeholder="Before discount"
                  className="mt-1 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs">Pricing Type</Label>
                <Select
                  value={form.pricing_type}
                  onValueChange={(v: any) => setForm((f) => ({ ...f, pricing_type: v }))}
                >
                  <SelectTrigger className="mt-1 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">Fixed Price</SelectItem>
                    <SelectItem value="starting_from">Starting From</SelectItem>
                    <SelectItem value="hourly">Hourly Rate</SelectItem>
                    <SelectItem value="custom">Custom / Quote Based</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Product Specific: Stock & Inventory */}
          {isProduct && (
            <div className="rounded-lg border p-3 bg-muted/20 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">Stock & Inventory Tracking</div>
                  <div className="text-[11px] text-muted-foreground">Manage real-time available quantity for this product.</div>
                </div>
                <Switch
                  checked={form.track_stock}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, track_stock: checked }))}
                />
              </div>

              {form.track_stock && (
                <div className="grid gap-3 sm:grid-cols-3 pt-1">
                  <div>
                    <Label className="text-xs">Current Stock Quantity</Label>
                    <Input
                      type="number"
                      min="0"
                      value={form.stock_quantity}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, stock_quantity: parseInt(e.target.value, 10) || 0 }))
                      }
                      className="mt-1 text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Unit</Label>
                    <Input
                      value={form.unit}
                      onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                      placeholder="pcs, kg, set, box..."
                      className="mt-1 text-xs"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Low Stock Alert Threshold</Label>
                    <Input
                      type="number"
                      min="0"
                      value={form.low_stock_alert ?? 5}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          low_stock_alert: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      className="mt-1 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Service Specific: Duration & Deliverables */}
          {!isProduct && (
            <div className="rounded-lg border p-3 bg-muted/20 space-y-3">
              <div className="text-xs font-semibold">Service Details & Deliverables</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Estimated Duration (Minutes)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="5"
                    value={form.duration_minutes ?? 60}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        duration_minutes: parseInt(e.target.value, 10) || null,
                      }))
                    }
                    placeholder="e.g. 60, 120..."
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Service Location / Type</Label>
                  <Select
                    value={form.service_type}
                    onValueChange={(v: any) => setForm((f) => ({ ...f, service_type: v }))}
                  >
                    <SelectTrigger className="mt-1 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="on_site">On-site (At customer location)</SelectItem>
                      <SelectItem value="workshop">At Service Center / Workshop</SelectItem>
                      <SelectItem value="online">Online / Video Consultation</SelectItem>
                      <SelectItem value="remote">Remote Support</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Deliverables checklist */}
              <div>
                <Label className="text-xs">Included Deliverables / Scope of Work</Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    value={deliverableInput}
                    onChange={(e) => setDeliverableInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDeliverable();
                      }
                    }}
                    placeholder="e.g. Oil change, 25-point inspection, Washing..."
                    className="h-8 text-xs flex-1"
                  />
                  <Button type="button" size="sm" onClick={addDeliverable} className="h-8 text-xs gap-1">
                    <Plus className="h-3 w-3" /> Add
                  </Button>
                </div>

                {form.deliverables.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {form.deliverables.map((item, idx) => (
                      <Badge key={idx} variant="secondary" className="gap-1 text-[11px] font-normal py-0.5">
                        ✓ {item}
                        <button
                          type="button"
                          onClick={() => removeDeliverable(idx)}
                          className="hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Channel Availability (Multi-Channel Isolation) */}
          <div className="rounded-lg border p-3 bg-muted/20 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold flex items-center gap-2">
                  <span>Channel Availability</span>
                  <Badge variant="outline" className="text-[10px] font-normal">
                    {!Array.isArray(form.assigned_channels) || form.assigned_channels.length === 0
                      ? "All Channels (Common)"
                      : `${form.assigned_channels.length} Channel(s) Selected`}
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Assign this item to specific channels or pages. When empty, it is available across all channels.
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  setForm((f) => ({ ...f, assigned_channels: [] }));
                }}
                className={cn(
                  "flex items-center space-x-2.5 rounded-md border p-2 text-xs transition cursor-pointer select-none",
                  !Array.isArray(form.assigned_channels) || form.assigned_channels.length === 0
                    ? "border-primary/50 bg-primary/5"
                    : "bg-background hover:bg-muted/40",
                )}
              >
                <Checkbox
                  checked={!Array.isArray(form.assigned_channels) || form.assigned_channels.length === 0}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setForm((f) => ({ ...f, assigned_channels: [] }));
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
                <div className="font-medium flex-1">
                  All Channels (Common Product)
                  <span className="block text-[10px] text-muted-foreground font-normal">
                    Available to all connected pages, auto-replies, and team members
                  </span>
                </div>
              </div>

              {channels && channels.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {channels.map((ch) => {
                    const isChecked =
                      Array.isArray(form.assigned_channels) &&
                      form.assigned_channels.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setForm((f) => {
                            const cur = Array.isArray(f.assigned_channels)
                              ? f.assigned_channels
                              : [];
                            const next = isChecked
                              ? cur.filter((id) => id !== ch.id)
                              : [...cur.filter((id) => id !== ch.id), ch.id];
                            return { ...f, assigned_channels: next };
                          });
                        }}
                        className={cn(
                          "flex items-center space-x-2.5 rounded-md border p-2 text-xs transition cursor-pointer select-none",
                          isChecked ? "border-primary/50 bg-primary/5" : "bg-background hover:bg-muted/40",
                        )}
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            setForm((f) => {
                              const cur = Array.isArray(f.assigned_channels)
                                ? f.assigned_channels
                                : [];
                              const next = checked
                                ? [...cur.filter((id) => id !== ch.id), ch.id]
                                : cur.filter((id) => id !== ch.id);
                              return { ...f, assigned_channels: next };
                            });
                          }}
                          onClick={(e) => e.stopPropagation()}
                        />
                        <div className="flex-1 min-w-0">
                          <span className="truncate font-medium block">
                            {ch.display_name}
                          </span>
                          <span className="text-[10px] text-muted-foreground capitalize">
                            {ch.provider}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Specification (All Product Info) */}
          <div className="rounded-lg border p-3 bg-muted/10 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold">Specification (All Product Info)</Label>
                <div className="text-[11px] text-muted-foreground">
                  Enter all technical specs (Capacity, Body, Material, Speed, etc.). Separate with semicolons (;).
                </div>
              </div>
              {form.specification && (
                <button
                  type="button"
                  onClick={() => {
                    const parts = (form.specification || "").split(/[;\n]/).map((p) => p.trim()).filter(Boolean);
                    const newAttrs: Array<{ key: string; value: string }> = [];
                    for (const p of parts) {
                      const cIdx = p.indexOf(":");
                      if (cIdx > 0) {
                        newAttrs.push({ key: p.slice(0, cIdx).trim(), value: p.slice(cIdx + 1).trim() });
                      }
                    }
                    if (newAttrs.length > 0) {
                      setAttributeList(newAttrs);
                      toast.success(`Extracted ${newAttrs.length} dynamic attributes!`);
                    }
                  }}
                  className="text-[11px] text-primary font-medium hover:underline flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3" /> Auto-parse to attributes
                </button>
              )}
            </div>
            <Textarea
              value={form.specification || ""}
              onChange={(e) => setForm((f) => ({ ...f, specification: e.target.value }))}
              placeholder="e.g. Capacity: 0-5 KG; Body: ABS; Key Pad: Plastic; Display Type: LED Single; Tray Type: Flat; Machine Type: DC"
              className="mt-1 min-h-20 text-xs font-mono"
            />
          </div>

          {/* Dynamic Specifications & Attributes Engine (Universal) */}
          <div className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Dynamic Specifications & Attributes
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Add custom specifications for any industry (e.g. Engine, Color, Material, Doctor, Warranty, etc.).
                </div>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addAttribute} className="h-7 text-xs gap-1">
                <Plus className="h-3 w-3" /> Add Spec
              </Button>
            </div>

            {attributeList.length === 0 ? (
              <div className="text-center py-3 text-xs text-muted-foreground border border-dashed rounded-md">
                No custom specifications added yet. Click &ldquo;Add Spec&rdquo; to add key-value details for AI.
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                {attributeList.map((attr, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      value={attr.key}
                      onChange={(e) => updateAttribute(idx, e.target.value, attr.value)}
                      placeholder="e.g. Horsepower, Fabric, Doctor..."
                      className="h-8 text-xs flex-1"
                    />
                    <Input
                      value={attr.value}
                      onChange={(e) => updateAttribute(idx, attr.key, e.target.value)}
                      placeholder="e.g. 60 HP, 100% Cotton, Dr. Rahman..."
                      className="h-8 text-xs flex-1"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => removeAttribute(idx)}
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <Label className="text-xs">Detailed Description (Used by AI & customers)</Label>
            <Textarea
              value={form.description || ""}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Describe the product/service features, warranty details, instructions..."
              className="mt-1 min-h-20 text-xs"
            />
          </div>

          {/* Media / Images */}
          <div className="space-y-2 rounded-lg border p-3 bg-muted/10">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-primary" /> Product Images / Media
                </Label>
                <div className="text-[11px] text-muted-foreground">
                  Upload images from your device or paste image URLs. The first image is used as the primary thumbnail.
                </div>
              </div>
              <div>
                <input
                  type="file"
                  ref={imageFileInputRef}
                  onChange={handleImageFileUpload}
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => imageFileInputRef.current?.click()}
                  disabled={isUploadingImage}
                  className="h-8 text-xs gap-1.5 border-primary/40 text-primary hover:bg-primary/10"
                >
                  {isUploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5" />
                  )}
                  Upload Image
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <Input
                value={mediaInput}
                onChange={(e) => setMediaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addMedia();
                  }
                }}
                placeholder="Or paste image URL (https://example.com/photo.jpg)..."
                className="h-8 text-xs flex-1"
              />
              <Button type="button" size="sm" variant="secondary" onClick={addMedia} className="h-8 text-xs gap-1">
                <Plus className="h-3 w-3" /> Add URL
              </Button>
            </div>

            {form.media.length > 0 && (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {form.media.map((url, idx) => (
                  <div key={idx} className="relative group rounded-md border overflow-hidden h-16 w-16 bg-muted shadow-xs">
                    <img
                      src={normalizeMediaUrl(url)}
                      alt={`Media ${idx + 1}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-0 inset-x-0 bg-primary/90 text-primary-foreground text-[9px] text-center font-medium py-0.5 leading-none">
                        Primary
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeMedia(idx)}
                      title="Remove image"
                      className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
              Cancel
            </Button>
            <Button type="submit" disabled={isBusy}>
              {isBusy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {isEditing ? "Save Changes" : isProduct ? "Add Product" : "Add Service"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
