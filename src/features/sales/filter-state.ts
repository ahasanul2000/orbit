// [SALES · Ahasanul] The Sales page's filter state, shared by Overview,
// Products and Customers: the days, one Page (shop), and where the orders came
// from. The bar that edits it is components/sales-filters.tsx.
import { useMemo, useState } from "react";

import { useOrderChannels } from "@/features/orders/hooks";

import { SOURCE_LABEL, type OrderSource, type SalesFilter } from "./types";

export const ALL_PAGES = "all";

export const PRESETS = {
  today: "Today",
  week: "Last 7 days",
  month30: "Last 30 days",
  thisMonth: "This month",
  custom: "Pick dates",
} as const;
export type Preset = keyof typeof PRESETS;

/** A date as YYYY-MM-DD on this computer's calendar. */
function localDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function presetRange(p: Exclude<Preset, "custom">): { from: string; to: string } {
  const today = new Date();
  const to = localDay(today);
  const back = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - days);
    return localDay(d);
  };
  if (p === "today") return { from: to, to };
  if (p === "week") return { from: back(6), to };
  if (p === "month30") return { from: back(29), to };
  return { from: localDay(new Date(today.getFullYear(), today.getMonth(), 1)), to };
}

export type SalesFilterState = {
  filter: SalesFilter;
  preset: Preset;
  setPreset: (p: Preset) => void;
  custom: { from: string; to: string };
  setCustom: (c: { from: string; to: string }) => void;
  page: string;
  setPage: (id: string) => void;
  source: OrderSource;
  setSource: (s: OrderSource) => void;
};

export function useSalesFilter(): SalesFilterState {
  const [preset, setPreset] = useState<Preset>("month30");
  const [custom, setCustom] = useState(() => presetRange("month30"));
  const [page, setPage] = useState(ALL_PAGES);
  const [source, setSource] = useState<OrderSource>("all");
  const range = preset === "custom" ? custom : presetRange(preset);
  const filter = useMemo(
    (): SalesFilter => ({
      from: range.from,
      to: range.to,
      integrationId: page === ALL_PAGES ? undefined : page,
      source,
    }),
    [range.from, range.to, page, source],
  );
  return { filter, preset, setPreset, custom, setCustom, page, setPage, source, setSource };
}

/** What the filter picked, in words: "Page A · Shop link". */
export function useFilterLabel(state: SalesFilterState): string {
  const { data: channels } = useOrderChannels();
  const page =
    state.page === ALL_PAGES
      ? "All pages"
      : (channels?.find((c) => c.id === state.page)?.name ?? "One page");
  return state.source === "all" ? page : `${page} · ${SOURCE_LABEL[state.source]}`;
}
