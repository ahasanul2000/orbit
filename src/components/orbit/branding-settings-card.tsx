import { useState, useRef, useEffect } from "react";
import { Upload, Trash2, Check, Loader2, Globe, Palette, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useOrbit } from "@/lib/orbit-context";
import {
  updateWorkspaceBranding,
  uploadWorkspaceLogo,
  removeWorkspaceLogo,
} from "@/lib/workspace-branding.functions";

const PRESET_COLORS = [
  { name: "Indigo", hex: "#4F46E5" },
  { name: "Violet", hex: "#7C3AED" },
  { name: "Sky", hex: "#0EA5E9" },
  { name: "Emerald", hex: "#059669" },
  { name: "Rose", hex: "#EF4444" },
  { name: "Amber", hex: "#F59E0B" },
];

export function BrandingSettingsCard() {
  const { workspace, refresh } = useOrbit();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadLogoFn = useServerFn(uploadWorkspaceLogo);
  const removeLogoFn = useServerFn(removeWorkspaceLogo);
  const updateBrandingFn = useServerFn(updateWorkspaceBranding);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);

  const [brandColor, setBrandColor] = useState(workspace?.brand_color || "#4F46E5");
  const [savingColor, setSavingColor] = useState(false);

  const [customDomain, setCustomDomain] = useState(workspace?.custom_domain || "");
  const [savingDomain, setSavingDomain] = useState(false);

  useEffect(() => {
    if (workspace?.brand_color) {
      setBrandColor(workspace.brand_color);
    }
    if (workspace?.custom_domain !== undefined) {
      setCustomDomain(workspace.custom_domain || "");
    }
  }, [workspace?.brand_color, workspace?.custom_domain]);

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

  async function handleSaveColor(color: string) {
    if (!workspace) return;
    setBrandColor(color);
    setSavingColor(true);
    try {
      await updateBrandingFn({
        data: {
          workspaceId: workspace.id,
          brand_color: color,
        },
      });
      toast.success("Brand color saved!");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save brand color.");
    } finally {
      setSavingColor(false);
    }
  }

  async function handleSaveDomain(e: React.FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    setSavingDomain(true);
    try {
      const clean = customDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      await updateBrandingFn({
        data: {
          workspaceId: workspace.id,
          custom_domain: clean || "",
        },
      });
      setCustomDomain(clean);
      toast.success(clean ? "Custom domain updated!" : "Custom domain cleared.");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save custom domain.");
    } finally {
      setSavingDomain(false);
    }
  }

  return (
    <Card className="p-6 max-w-2xl space-y-6">
      {/* 1. Logo Section */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">Workspace Logo</Label>
        </div>
        <p className="text-xs text-muted-foreground">
          Upload your company logo. It will appear on your top navigation bar, webchat widget, and customer-facing pages.
        </p>

        <div className="mt-3 flex items-center gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={handleFileSelect}
          />

          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-muted shadow-sm flex items-center justify-center">
            {workspace.logo_url ? (
              <img
                src={workspace.logo_url}
                alt={workspace.name}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <div className="grid h-full w-full place-items-center bg-gradient-to-br from-primary to-primary/70 text-xl font-bold text-primary-foreground">
                {workspace.name?.[0]?.toUpperCase() ?? "W"}
              </div>
            )}
            {uploadingLogo && (
              <div className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-xs">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadingLogo}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingLogo ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Uploading…
                </>
              ) : (
                <>
                  <Upload className="mr-1.5 h-3.5 w-3.5" /> Upload Logo
                </>
              )}
            </Button>

            {workspace.logo_url && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={removingLogo}
                onClick={handleRemoveLogo}
              >
                {removingLogo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Supported: PNG, JPG, WebP, SVG (Max 5 MB). Transparent backgrounds look best.
        </p>
      </div>

      <Separator />

      {/* 2. Brand Color Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            <Label className="text-sm font-semibold">Brand Color</Label>
          </div>
          {savingColor && (
            <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" /> Saving…
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Choose a primary color that matches your brand identity for buttons, badges, and the chat widget.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {PRESET_COLORS.map((c) => {
            const isSelected = brandColor.toLowerCase() === c.hex.toLowerCase();
            return (
              <button
                key={c.hex}
                type="button"
                style={{ backgroundColor: c.hex }}
                onClick={() => handleSaveColor(c.hex)}
                disabled={savingColor}
                title={c.name}
                className={`relative h-9 w-9 rounded-full transition-transform hover:scale-105 cursor-pointer flex items-center justify-center shadow-xs ${
                  isSelected ? "ring-2 ring-offset-2 ring-primary scale-110" : "ring-1 ring-border/50"
                }`}
              >
                {isSelected && <Check className="h-4 w-4 text-white drop-shadow-sm" />}
              </button>
            );
          })}

          <div className="flex items-center gap-2 border rounded-md px-2 py-1 bg-background text-xs">
            <input
              type="color"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              onBlur={() => handleSaveColor(brandColor)}
              className="h-6 w-6 rounded border-0 bg-transparent cursor-pointer p-0"
              title="Custom hex color"
            />
            <span className="font-mono text-[11px] text-muted-foreground uppercase">{brandColor}</span>
          </div>
        </div>
      </div>

      <Separator />

      {/* 3. Custom Domain Section */}
      <form onSubmit={handleSaveDomain} className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" />
            <Label className="text-sm font-semibold">Custom Domain</Label>
          </div>
          {customDomain && (
            <Badge variant="secondary" className="text-[10px]">
              Configured
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Connect your custom domain (e.g. <code>app.yourcompany.com</code>) to access Orbit with your own brand.
        </p>

        <div className="flex gap-2">
          <Input
            value={customDomain}
            onChange={(e) => setCustomDomain(e.target.value)}
            placeholder="app.yourcompany.com"
            className="text-xs font-mono"
          />
          <Button type="submit" size="sm" disabled={savingDomain}>
            {savingDomain ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Saving…
              </>
            ) : (
              "Save"
            )}
          </Button>
        </div>

        <div className="rounded-md border bg-secondary/30 p-3 text-xs text-muted-foreground space-y-1">
          <div className="font-medium text-foreground">DNS Setup Instructions:</div>
          <div>Create a <strong>CNAME</strong> record at your DNS provider pointing your sub-domain to:</div>
          <code className="inline-block rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground">
            orbitchatbot.com
          </code>
        </div>
      </form>
    </Card>
  );
}
