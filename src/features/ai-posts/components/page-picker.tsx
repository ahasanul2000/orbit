import { Link } from "@tanstack/react-router";
import { AlertTriangle, Check, ChevronDown, Facebook, Instagram, Plug } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { pageName, selectionLabel, targetProblem, type PostTarget } from "../types";

function TargetLabel({ target }: { target: PostTarget }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate">{pageName(target)}</span>
      <span className="flex shrink-0 items-center gap-1">
        {target.facebook && <Facebook className="h-3.5 w-3.5 text-[#1877F2]" />}
        {target.instagram && <Instagram className="h-3.5 w-3.5 text-[#E1306C]" />}
      </span>
      {targetProblem(target) && (
        <AlertTriangle className="ml-auto h-3.5 w-3.5 shrink-0 text-warning" />
      )}
    </span>
  );
}

/** Toggles one Page in a selection, never leaving it empty. */
function toggle(value: string[], pageId: string): string[] {
  if (!value.includes(pageId)) return [...value, pageId];
  return value.length > 1 ? value.filter((id) => id !== pageId) : value;
}

/** Chooses which Pages — as connected in Settings → Integrations — new posts
 *  go to. Pages are never connected from here. */
export function PagePicker({
  targets,
  loading,
  value,
  onChange,
  className,
}: {
  targets: PostTarget[];
  loading: boolean;
  value: string[];
  onChange: (pageIds: string[]) => void;
  className?: string;
}) {
  if (loading)
    return <div className={cn("h-9 w-56 animate-pulse rounded-md bg-muted", className)} />;

  if (targets.length === 0) {
    return (
      <Button size="sm" variant="outline" className={cn("gap-1.5", className)} asChild>
        <Link to="/settings" search={{ tab: "integrations" }}>
          <Plug className="h-4 w-4" /> Connect a Page in Settings
        </Link>
      </Button>
    );
  }

  const all = value.length === targets.length;
  const anyProblem = targets.some((t) => value.includes(t.page_id) && targetProblem(t));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={cn("h-9 w-64 justify-between gap-2 font-normal", className)}
          aria-label="Facebook Pages to post to"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Facebook className="h-4 w-4 shrink-0 text-[#1877F2]" />
            <span className="truncate">{selectionLabel(targets, value)}</span>
            {anyProblem && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          New posts go to
        </DropdownMenuLabel>
        {targets.length > 1 && (
          <>
            <DropdownMenuCheckboxItem
              checked={all}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() =>
                onChange(all ? [targets[0].page_id] : targets.map((t) => t.page_id))
              }
            >
              All Pages
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
          </>
        )}
        <div className="max-h-72 overflow-y-auto">
          {targets.map((t) => (
            <DropdownMenuCheckboxItem
              key={t.page_id}
              checked={value.includes(t.page_id)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => onChange(toggle(value, t.page_id))}
            >
              <TargetLabel target={t} />
            </DropdownMenuCheckboxItem>
          ))}
        </div>
        <DropdownMenuSeparator />
        <div className="px-2 pb-1 pt-1 text-xs text-muted-foreground">
          Pages come from{" "}
          <Link
            to="/settings"
            search={{ tab: "integrations" }}
            className="font-medium text-primary hover:underline"
          >
            Settings → Integrations
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The same choice as a list of cards, for the edit dialog. */
export function PageChoiceList({
  targets,
  value,
  onChange,
}: {
  targets: PostTarget[];
  value: string[];
  onChange: (pageIds: string[]) => void;
}) {
  return (
    <div>
      <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
        {targets.map((t) => {
          const on = value.includes(t.page_id);
          return (
            <button
              key={t.page_id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(toggle(value, t.page_id))}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                on ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50",
              )}
            >
              <span
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                  on && "border-primary bg-primary text-primary-foreground",
                )}
              >
                {on && <Check className="h-3 w-3" />}
              </span>
              <TargetLabel target={t} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
