import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normalizes media URLs so images stored under /uploads/ load correctly
 * regardless of whether the app is running on localhost, a local IP, or production.
 */
export function normalizeMediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (/^https?:\/\/(?:www\.)?orbitchatbot\.com\/uploads\//i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\/(?:www\.)?orbitchatbot\.com/i, "");
  }
  return trimmed;
}
