import { cn } from "@/lib/utils";

export function OrbitLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="relative grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-primary to-indigo-400 shadow-soft">
        <div className="h-2 w-2 rounded-full bg-white" />
        <div className="absolute inset-0 rounded-lg ring-1 ring-inset ring-white/20" />
      </div>
      <span className="font-semibold tracking-tight text-[15px]">Orbit AI</span>
    </div>
  );
}
