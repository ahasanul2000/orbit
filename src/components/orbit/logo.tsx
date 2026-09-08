import { cn } from "@/lib/utils";

interface OrbitLogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: "sm" | "md" | "lg";
}

export function OrbitLogo({ className, iconOnly = false, size = "md" }: OrbitLogoProps) {
  const iconSizes = {
    sm: "h-6 w-6",
    md: "h-7 w-7",
    lg: "h-9 w-9",
  };

  const textSizes = {
    sm: "text-sm",
    md: "text-[15px]",
    lg: "text-lg",
  };

  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <div className={cn("relative shrink-0 overflow-hidden rounded-lg shadow-sm transition-transform hover:scale-105", iconSizes[size])}>
        <img
          src="/orbit-icon.png"
          alt="Orbit Chatbot"
          className="h-full w-full object-cover rounded-lg"
        />
        <div className="absolute inset-0 rounded-lg ring-1 ring-inset ring-white/10" />
      </div>
      {!iconOnly && (
        <span className={cn("font-bold tracking-tight text-sidebar-foreground dark:text-white flex items-center gap-1.5", textSizes[size])}>
          Orbit <span className="bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-400 bg-clip-text text-transparent font-extrabold">Chatbot</span>
        </span>
      )}
    </div>
  );
}

