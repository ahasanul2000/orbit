import { format, formatDistanceToNowStrict, isToday, isTomorrow } from "date-fns";

/** ISO timestamp → the value a <input type="datetime-local"> expects. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

/** The input's local wall-clock value → ISO with the browser's offset. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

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
