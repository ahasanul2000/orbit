import type { LucideIcon } from "lucide-react";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageShell } from "./page-shell";

type PlaceholderPageProps = {
  title: string;
  description: string;
  icon?: LucideIcon;
};

export function PlaceholderPage({ title, description, icon: Icon = Sparkles }: PlaceholderPageProps) {
  return (
    <PageShell title={title} description={description}>
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center shadow-soft">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <h3 className="mt-5 text-subheading text-foreground">Coming soon</h3>
        <p className="mx-auto mt-2 max-w-md text-body text-muted-foreground">
          This workspace is scaffolded and ready. Business logic will land here in upcoming
          iterations.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" className="rounded-lg shadow-soft">
            Configure
          </Button>
          <Button size="sm" variant="outline" className="rounded-lg">
            View docs
          </Button>
        </div>
      </div>
    </PageShell>
  );
}
