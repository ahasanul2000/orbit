import { cn } from "@/lib/utils";

interface OrbitLogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: "sm" | "md" | "lg";
}

export function OrbitIconSymbol({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("w-full h-full", className)}
    >
      {/* Minimalist Monogram O Ring */}
      <circle cx="32" cy="32" r="20" stroke="#2563EB" strokeWidth="6.5" fill="none" />
      
      {/* Sleek Orbital Arc Loop */}
      <path
        d="M 12 32 C 12 18, 22 10, 36 11 C 48 12, 54 22, 52 34 C 50 46, 38 53, 24 51 C 15 50, 12 42, 12 32"
        stroke="#3B82F6"
        strokeWidth="4.5"
        strokeLinecap="round"
        fill="none"
      />

      {/* Central Core Dot */}
      <circle cx="32" cy="32" r="5.5" fill="#2563EB" />
    </svg>
  );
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
      <div className={cn("shrink-0 flex items-center justify-center transition-transform hover:scale-105", iconSizes[size])}>
        <OrbitIconSymbol />
      </div>
      {!iconOnly && (
        <span className={cn("font-extrabold tracking-tight flex items-center gap-1.5", textSizes[size])}>
          <span className="text-slate-900 dark:text-white">Orbit</span>
          <span className="text-blue-600 dark:text-blue-400 font-extrabold">Chatbot</span>
        </span>
      )}
    </div>
  );
}

