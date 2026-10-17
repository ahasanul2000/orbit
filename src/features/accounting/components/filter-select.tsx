// [ACCOUNTING · Ahasanul] A dropdown with a search box, for filtering the
// list of replies by feature, Page or day.
import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type FilterOption = { value: string; label: string; hint?: string };

/** `value` null means "all". */
export function FilterSelect({
  label,
  allLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  allLabel: string;
  options: FilterOption[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          className={cn(
            "h-9 w-full justify-between gap-2 font-normal sm:w-52",
            value && "border-primary/50",
          )}
        >
          <span className="truncate">
            <span className="text-muted-foreground">{label}: </span>
            {current?.label ?? allLabel}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder={`Search ${label.toLowerCase()}…`} />
          <CommandList>
            <CommandEmpty>Nothing found.</CommandEmpty>
            <CommandGroup>
              {[{ value: "", label: allLabel }, ...options].map((o) => {
                const selected = (o.value || null) === value;
                return (
                  <CommandItem
                    key={o.value || "all"}
                    value={`${o.label} ${o.value}`}
                    onSelect={() => {
                      onChange(o.value || null);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("h-4 w-4", selected ? "opacity-100" : "opacity-0")} />
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {"hint" in o && o.hint && (
                      <span className="text-xs text-muted-foreground">{o.hint}</span>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
