import { Facebook, Instagram } from "lucide-react";

import { cn } from "@/lib/utils";

import type { Platform } from "../types";

export function PlatformIcon({ platform, className }: { platform: Platform; className?: string }) {
  return platform === "facebook" ? (
    <Facebook className={cn("text-[#1877F2]", className)} aria-label="Facebook" />
  ) : (
    <Instagram className={cn("text-[#E1306C]", className)} aria-label="Instagram" />
  );
}
