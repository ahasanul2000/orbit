// [SALES · Ahasanul] The Sales page's filter bar (state in ../filter-state.ts):
// the days, one Page (shop), and where the orders came from.
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOrderChannels } from "@/features/orders/hooks";

import { ALL_PAGES, PRESETS, type Preset, type SalesFilterState } from "../filter-state";
import { ORDER_SOURCES, SOURCE_LABEL, type OrderSource } from "../types";

export function SalesFilterBar({ state }: { state: SalesFilterState }) {
  const { data: channels } = useOrderChannels();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={state.preset} onValueChange={(v) => state.setPreset(v as Preset)}>
        <SelectTrigger className="w-40" aria-label="Days">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(PRESETS) as Preset[]).map((p) => (
            <SelectItem key={p} value={p}>
              {PRESETS[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {state.preset === "custom" && (
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Input
            type="date"
            aria-label="From"
            className="w-[9.5rem]"
            value={state.custom.from}
            onChange={(e) => state.setCustom({ ...state.custom, from: e.target.value })}
          />
          –
          <Input
            type="date"
            aria-label="To"
            className="w-[9.5rem]"
            value={state.custom.to}
            onChange={(e) => state.setCustom({ ...state.custom, to: e.target.value })}
          />
        </div>
      )}
      <Select value={state.page} onValueChange={state.setPage}>
        <SelectTrigger className="w-52" aria-label="Page">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_PAGES}>All pages</SelectItem>
          {channels?.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={state.source} onValueChange={(v) => state.setSource(v as OrderSource)}>
        <SelectTrigger className="w-56" aria-label="Where the orders came from">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ORDER_SOURCES.map((s) => (
            <SelectItem key={s} value={s}>
              {SOURCE_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
