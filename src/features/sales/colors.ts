// [SALES · Ahasanul] The Shop page's chart colours. A colour follows the thing
// it stands for (a status, a source, a Page), never its rank, so a filter
// never repaints what stays on screen.
import type { OrderSource } from "./types";

/** Eight distinct hues, in a fixed order (checked for colour blindness). */
export const SERIES = [
  "#2a78d6", // blue
  "#eb6834", // orange
  "#1baf7a", // aqua
  "#eda100", // yellow
  "#e87ba4", // magenta
  "#008300", // green
  "#6250d6", // violet
  "#e34948", // red
] as const;

/** For "Other" and anything without its own colour. */
export const OTHER_COLOR = "#9ca3af";

export const STATUS_COLOR: Record<string, string> = {
  pending: "#eda100",
  confirmed: "#2a78d6",
  paid: "#6250d6",
  shipped: "#1baf7a",
  delivered: "#008300",
  returned: "#e87ba4",
  cancelled: "#e34948",
};

export const SOURCE_COLOR: Record<Exclude<OrderSource, "all">, string> = {
  team: "#2a78d6",
  button: "#6250d6",
  shop: "#1baf7a",
};

/** A Page's colour from its place in the workspace's Page list (stable). */
export function pageColor(id: string | null, pageIds: string[]): string {
  const i = id ? pageIds.indexOf(id) : -1;
  return i >= 0 && i < SERIES.length ? SERIES[i] : OTHER_COLOR;
}
