import { useState, useEffect } from "react";
import { Megaphone, AlertTriangle, AlertCircle, CheckCircle2, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getActiveAnnouncements } from "@/lib/admin.functions";

type Announcement = {
  id: string;
  title: string;
  body: string;
  level: "info" | "warning" | "critical" | "success";
  dismissible: boolean;
  ends_at: string | null;
  created_at: string;
};

export function AnnouncementBanner() {
  const fn = useServerFn(getActiveAnnouncements);
  const { data = [] } = useQuery({
    queryKey: ["active-announcements"],
    queryFn: () => fn(),
    refetchInterval: 60_000,
  });

  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("orbit:dismissed_announcements");
      if (stored) {
        setDismissed(JSON.parse(stored));
      }
    } catch {}
  }, []);

  const handleDismiss = (id: string) => {
    const updated = [...dismissed, id];
    setDismissed(updated);
    try {
      localStorage.setItem("orbit:dismissed_announcements", JSON.stringify(updated));
    } catch {}
  };

  const visibleAnnouncements = (data as Announcement[]).filter(
    (a) => !dismissed.includes(a.id)
  );

  if (visibleAnnouncements.length === 0) return null;

  return (
    <div className="w-full space-y-2 px-4 pt-3">
      {visibleAnnouncements.map((a) => {
        const levelConfig = {
          critical: {
            bg: "bg-destructive/10 border-destructive/30 text-destructive",
            icon: AlertCircle,
          },
          warning: {
            bg: "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400",
            icon: AlertTriangle,
          },
          success: {
            bg: "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400",
            icon: CheckCircle2,
          },
          info: {
            bg: "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-400",
            icon: Megaphone,
          },
        }[a.level] || {
          bg: "bg-primary/10 border-primary/30 text-primary",
          icon: Megaphone,
        };

        const Icon = levelConfig.icon;

        return (
          <div
            key={a.id}
            className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-xs shadow-sm transition-all ${levelConfig.bg}`}
          >
            <div className="flex items-start gap-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold text-sm leading-tight">{a.title}</div>
                <div className="mt-1 whitespace-pre-wrap opacity-90 leading-relaxed">{a.body}</div>
              </div>
            </div>
            {a.dismissible && (
              <button
                type="button"
                onClick={() => handleDismiss(a.id)}
                className="rounded p-1 opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                title="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
