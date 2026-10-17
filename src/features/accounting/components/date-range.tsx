// [ACCOUNTING · Ahasanul] Picking the dates for an Accounting page: preset
// buttons, then From and To. Extra controls (rate, download) go beside the
// dates as children. Shared by the platform and workspace pages.
import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { PRESET_LABELS, RANGE_PRESETS, dayOf, presetRange } from "../types";

export type DateRange = { from: string; to: string };

export function isValidRange(range: DateRange): boolean {
  return Boolean(range.from && range.to && range.from <= range.to);
}

export function DateRangeControls({
  range,
  onChange,
  children,
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
  children?: ReactNode;
}) {
  const today = dayOf(new Date());
  const activePreset = RANGE_PRESETS.find((p) => {
    const r = presetRange(p, new Date());
    return r.from === range.from && r.to === range.to;
  });
  return (
    <>
      <div className="flex flex-wrap gap-1">
        {RANGE_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onChange(presetRange(p, new Date()))}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              activePreset === p
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            {PRESET_LABELS[p]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          From
          <Input
            type="date"
            value={range.from}
            max={range.to || today}
            onChange={(e) => onChange({ ...range, from: e.target.value })}
            className="h-9 w-40"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          To
          <Input
            type="date"
            value={range.to}
            min={range.from}
            max={today}
            onChange={(e) => onChange({ ...range, to: e.target.value })}
            className="h-9 w-40"
          />
        </label>
        {children}
      </div>
    </>
  );
}
