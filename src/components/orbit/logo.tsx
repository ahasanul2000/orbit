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
      <defs>
        <linearGradient id="purpleMonogramGrad" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="50%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id="arcAccentGrad" x1="60" y1="4" x2="4" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F472B6" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>

      {/* Minimalist Monogram O Ring */}
      <circle cx="32" cy="32" r="20" stroke="url(#purpleMonogramGrad)" strokeWidth="6.5" fill="none" />
      
      {/* Sleek Orbital Arc Loop */}
      <path
        d="M 12 32 C 12 18, 22 10, 36 11 C 48 12, 54 22, 52 34 C 50 46, 38 53, 24 51 C 15 50, 12 42, 12 32"
        stroke="url(#arcAccentGrad)"
        strokeWidth="4.5"
        strokeLinecap="round"
        fill="none"
      />

      {/* Central Core Dot */}
      <circle cx="32" cy="32" r="5.5" fill="url(#purpleMonogramGrad)" />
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
        <span className={cn("font-bold tracking-tight text-sidebar-foreground dark:text-white flex items-center gap-1.5", textSizes[size])}>
          Orbit <span className="bg-gradient-to-r from-purple-400 via-violet-400 to-indigo-400 bg-clip-text text-transparent font-extrabold">Chatbot</span>
        </span>
      )}
    </div>
  );
}

