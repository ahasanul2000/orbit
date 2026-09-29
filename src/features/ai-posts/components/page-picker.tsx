import { Link } from "@tanstack/react-router";
import { AlertTriangle, Facebook, Instagram, Plug } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { targetProblem, type PostTarget } from "../types";

function TargetLabel({ target }: { target: PostTarget }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate">{target.page_name ?? target.ig_username ?? target.page_id}</span>
      <span className="flex shrink-0 items-center gap-1">
        {target.facebook && <Facebook className="h-3.5 w-3.5 text-[#1877F2]" />}
        {target.instagram && <Instagram className="h-3.5 w-3.5 text-[#E1306C]" />}
      </span>
      {targetProblem(target) && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />}
    </span>
  );
}

/** Chooses which Page — as connected in Settings → Integrations — new posts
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
  value: string | null;
  onChange: (pageId: string) => void;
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

  return (
    <Select value={value ?? undefined} onValueChange={onChange}>
      <SelectTrigger className={cn("h-9 w-64", className)} aria-label="Facebook Page to post to">
        <SelectValue placeholder="Choose a Page" />
      </SelectTrigger>
      <SelectContent align="end">
        {targets.map((t) => (
          <SelectItem key={t.page_id} value={t.page_id}>
            <TargetLabel target={t} />
          </SelectItem>
        ))}
        <div className="border-t px-2 pb-1 pt-2 text-xs text-muted-foreground">
          Pages come from{" "}
          <Link
            to="/settings"
            search={{ tab: "integrations" }}
            className="font-medium text-primary hover:underline"
          >
            Settings → Integrations
          </Link>
        </div>
      </SelectContent>
    </Select>
  );
}
