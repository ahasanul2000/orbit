import { useState } from "react";
import {
  addDays,
  addHours,
  format,
  isBefore,
  nextSaturday,
  setHours,
  setMinutes,
  startOfDay,
} from "date-fns";
import { CalendarClock, ChevronDown, Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { relativeWhen } from "./format";

// Times that tend to do well on social media.
const TIME_SLOTS = [
  { label: "9:00 AM", h: 9 },
  { label: "11:00 AM", h: 11 },
  { label: "1:00 PM", h: 13 },
  { label: "5:00 PM", h: 17 },
  { label: "7:00 PM", h: 19 },
  { label: "9:00 PM", h: 21 },
];

function at(day: Date, hours: number, minutes = 0) {
  return setMinutes(setHours(startOfDay(day), hours), minutes);
}

/** Picks a date and time for a post: quick choices first, then a calendar and
 *  time slots for anything else. Value is an ISO string. */
export function DateTimePicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (iso: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? new Date(value) : null;
  const now = new Date();
  const inPast = selected ? isBefore(selected, now) : false;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const quick = [
    { label: "In 1 hour", date: setMinutes(addHours(now, 1), 0) },
    { label: "Tomorrow, 11 AM", date: at(addDays(now, 1), 11) },
    { label: "Tomorrow, 7 PM", date: at(addDays(now, 1), 19) },
    { label: "Saturday, 11 AM", date: at(nextSaturday(now), 11) },
  ];

  function pickDay(day: Date | undefined) {
    if (!day) return;
    // Keep the chosen time when moving to another day; default to 11 AM.
    const h = selected ? selected.getHours() : 11;
    const m = selected ? selected.getMinutes() : 0;
    onChange(at(day, h, m).toISOString());
  }

  function pickTime(h: number, m = 0) {
    const base = selected ?? addDays(now, 1);
    onChange(at(base, h, m).toISOString());
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full items-center gap-3 rounded-lg border bg-background px-3 py-2.5 text-left shadow-soft transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            inPast && "border-warning",
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <CalendarClock className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            {selected ? (
              <>
                <span className="block truncate text-sm font-medium">
                  {format(selected, "EEE, d MMM yyyy")} · {format(selected, "h:mm a")}
                </span>
                <span
                  className={cn("block text-xs", inPast ? "text-warning" : "text-muted-foreground")}
                >
                  {inPast ? "This time has passed — pick a new one" : relativeWhen(value)}
                </span>
              </>
            ) : (
              <>
                <span className="block text-sm font-medium">Pick a date & time</span>
                <span className="block text-xs text-muted-foreground">
                  Needed before you can approve
                </span>
              </>
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-auto p-0">
        <div className="flex flex-col sm:flex-row">
          <div className="border-b p-3 sm:border-b-0 sm:border-r">
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Quick pick</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-1">
              {quick.map((q) => (
                <Button
                  key={q.label}
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 justify-start text-xs"
                  onClick={() => {
                    onChange(q.date.toISOString());
                    setOpen(false);
                  }}
                >
                  {q.label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Calendar
              mode="single"
              selected={selected ?? undefined}
              onSelect={pickDay}
              disabled={{ before: startOfDay(now) }}
              defaultMonth={selected ?? now}
            />
            <div className="space-y-2 border-t p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Clock className="h-3.5 w-3.5" /> Time
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {TIME_SLOTS.map((slot) => {
                  const active = selected?.getHours() === slot.h && selected.getMinutes() === 0;
                  return (
                    <Button
                      key={slot.h}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      className="h-8 text-xs"
                      onClick={() => pickTime(slot.h)}
                    >
                      {slot.label}
                    </Button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Other:</span>
                <Input
                  type="time"
                  className="h-8 w-32 text-xs"
                  value={selected ? format(selected, "HH:mm") : ""}
                  onChange={(e) => {
                    const [h, m] = e.target.value.split(":").map(Number);
                    if (!Number.isNaN(h)) pickTime(h, m || 0);
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  className="ml-auto h-8 text-xs"
                  onClick={() => setOpen(false)}
                >
                  Done
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">Times are in {zone}.</p>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
