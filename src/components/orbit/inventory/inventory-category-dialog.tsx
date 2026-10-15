import { useState } from "react";
import { Plus, Trash2, FolderPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useCatalogCategories,
  useCreateCatalogCategory,
  useDeleteCatalogCategory,
} from "@/hooks/use-inventory";

export function InventoryCategoryDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: categories = [], isLoading } = useCatalogCategories();
  const createMut = useCreateCatalogCategory();
  const deleteMut = useDeleteCatalogCategory();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      await createMut.mutateAsync({
        name: name.trim(),
        description: description.trim() || null,
      });
      toast.success("Category created");
      setName("");
      setDescription("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create category");
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteMut.mutateAsync(id);
      toast.success("Category deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete category");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="h-5 w-5 text-primary" /> Manage Categories
          </DialogTitle>
          <DialogDescription>
            Organize products and services into hierarchical categories.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div>
            <Label className="text-xs">Category Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Heavy Equipment, Maintenance, Fashion..."
              className="mt-1 h-8 text-xs"
              required
            />
          </div>
          <div>
            <Label className="text-xs">Description (Optional)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short category description for AI and team..."
              className="mt-1 min-h-14 text-xs"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim() || createMut.isPending}
            className="w-full gap-1.5 h-8 text-xs"
          >
            {createMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Add Category
          </Button>
        </form>

        <div className="space-y-2 mt-2">
          <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Existing Categories ({categories.length})
          </Label>
          {isLoading ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : categories.length === 0 ? (
            <div className="text-center py-4 text-xs text-muted-foreground border border-dashed rounded-md">
              No categories created yet.
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-md border p-2 text-xs hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{c.name}</div>
                    {c.description && (
                      <div className="text-[11px] text-muted-foreground truncate">{c.description}</div>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                    onClick={() => handleDelete(c.id)}
                    disabled={deleteMut.isPending}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
