import { useState, useRef } from "react";
import { Upload, Trash2, Loader2, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useOrbit } from "@/lib/orbit-context";
import {
  uploadWorkspaceLogo,
  removeWorkspaceLogo,
} from "@/lib/workspace-branding.functions";

export function BrandingSettingsCard() {
  const { workspace, refresh } = useOrbit();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadLogoFn = useServerFn(uploadWorkspaceLogo);
  const removeLogoFn = useServerFn(removeWorkspaceLogo);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);

  if (!workspace) return null;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (!workspace) return;
    const currentWorkspaceId = workspace.id;
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) {
      toast.error("Please upload a PNG, JPG, WebP or SVG image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo file must be 5 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setUploadingLogo(true);
      try {
        await uploadLogoFn({
          data: {
            workspaceId: currentWorkspaceId,
            dataUrl,
          },
        });
        toast.success("Workspace logo updated successfully!");
        await refresh();
      } catch (err: any) {
        toast.error(err?.message || "Failed to upload logo.");
      } finally {
        setUploadingLogo(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    };
    reader.onerror = () => {
      toast.error("Failed to read image file.");
    };
    reader.readAsDataURL(file);
  }

  async function handleRemoveLogo() {
    if (!workspace) return;
    setRemovingLogo(true);
    try {
      await removeLogoFn({
        data: {
          workspaceId: workspace.id,
        },
      });
      toast.success("Workspace logo removed.");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove logo.");
    } finally {
      setRemovingLogo(false);
    }
  }

  return (
    <Card className="p-6 max-w-2xl space-y-6">
      {/* Workspace Logo Section */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">Workspace Logo</Label>
        </div>
        <p className="text-xs text-muted-foreground">
          Upload your company logo. It will appear on your top navigation bar, profile avatar, webchat widget, and customer-facing pages.
        </p>

        <div className="mt-3 flex items-center gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={handleFileSelect}
          />

          {workspace.logo_url ? (
            <div className="relative group h-16 w-16 rounded-xl border bg-card p-1 shadow-xs flex items-center justify-center overflow-hidden">
              <img
                src={workspace.logo_url}
                alt={workspace.name || "Workspace Logo"}
                className="h-full w-full object-contain rounded-lg"
              />
            </div>
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-xl border bg-gradient-to-br from-primary to-primary/70 text-xl font-bold text-primary-foreground shadow-xs">
              {workspace.name?.[0]?.toUpperCase() || "O"}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadingLogo || removingLogo}
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5"
            >
              {uploadingLogo ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  {workspace.logo_url ? "Change Logo" : "Upload Logo"}
                </>
              )}
            </Button>

            {workspace.logo_url && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploadingLogo || removingLogo}
                onClick={handleRemoveLogo}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive gap-1.5"
              >
                {removingLogo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Remove
              </Button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground/80">
          Supported formats: PNG, JPG, WebP, SVG. Maximum file size: 5 MB.
        </p>
      </div>
    </Card>
  );
}
