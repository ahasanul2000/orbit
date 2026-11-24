import { useState } from "react";
import { Building2, Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOrbit } from "@/lib/orbit-context";

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (newWorkspaceName: string) => void;
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateWorkspaceDialogProps) {
  const { createWorkspace, primaryWorkspace } = useOrbit();
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast.error("Workspace name must be at least 2 characters.");
      return;
    }

    setSubmitting(true);
    try {
      await createWorkspace(trimmed);
      toast.success(`Workspace "${trimmed}" created and activated!`);
      setName("");
      onOpenChange(false);
      onSuccess?.(trimmed);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create workspace. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <div className="flex items-center gap-2 text-primary">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10">
                <Building2 className="h-4 w-4" />
              </div>
              <DialogTitle className="text-base font-semibold">Create New Workspace</DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground pt-1">
              Set up a completely separate workspace for another brand, business, or shop. All conversations, inventory, orders, and channels will remain 100% isolated.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-1">
            <Label htmlFor="new-ws-name" className="text-xs font-medium">
              Workspace Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="new-ws-name"
              placeholder="e.g. ACI Marine Equipment or My Second Shop"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              maxLength={100}
              autoFocus
              className="h-9 text-xs"
            />
          </div>

          {primaryWorkspace && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>Centralized Account Billing</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                This workspace will be covered under your primary account subscription (
                <strong>{primaryWorkspace.name}</strong>). You do not need to pay a separate subscription fee.
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-end pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || name.trim().length < 2}
              className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Creating…
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  Create Workspace
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
