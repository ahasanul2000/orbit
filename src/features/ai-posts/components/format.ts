import { format, formatDistanceToNowStrict, isToday, isTomorrow } from "date-fns";

export function formatWhen(iso: string | null): string {
  if (!iso) return "No time set";
  const d = new Date(iso);
  if (isToday(d)) return `Today, ${format(d, "h:mm a")}`;
  if (isTomorrow(d)) return `Tomorrow, ${format(d, "h:mm a")}`;
  return format(d, "d MMM yyyy, h:mm a");
}

export function relativeWhen(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const words = formatDistanceToNowStrict(d, { addSuffix: true });
  return words;
}

export function downloadName(url: string): string {
  const ext = url.split(".").pop() ?? "png";
  return `orbit-post-${format(new Date(), "yyyyMMdd-HHmm")}.${ext}`;
}
