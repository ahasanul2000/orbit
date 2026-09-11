import { cn } from "@/lib/utils";

interface OrbitLogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: "sm" | "md" | "lg";
  variant?: "default" | "light";
  textClassName?: string;
}

export function OrbitIconSymbol({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("w-full h-full", className)}
    >
      {/* Planet Disc with Ring Cutout and Central Core */}
      <path
        fill="#2563EB"
        fillRule="evenodd"
        d="M 256 96 A 160 160 0 1 1 255.99 96 Z M 256 148 A 108 108 0 1 0 256.01 148 Z M 256 208 A 48 48 0 1 1 255.99 208 Z"
      />

      {/* Sleek Orbital Cradle Ring */}
      <path
        fill="#3B82F6"
        d="M 83 182 A 210 130 0 1 0 429 182 L 405 206 A 175 95 0 1 1 107 206 Z"
      />
    </svg>
  );
}

export function OrbitLogo({ className, iconOnly = false, size = "md", variant = "default", textClassName }: OrbitLogoProps) {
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

  const isLight = variant === "light";

  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <div className={cn("shrink-0 flex items-center justify-center transition-transform hover:scale-105", iconSizes[size])}>
        <OrbitIconSymbol />
      </div>
      {!iconOnly && (
        <span className={cn("font-extrabold tracking-tight flex items-center gap-1.5", textSizes[size])}>
          <span className={cn(isLight ? "text-white" : "text-slate-900 dark:text-white [aside_&]:text-white [div.bg-sidebar_&]:text-white", textClassName)}>
            Orbit
          </span>
          <span className="text-blue-500 dark:text-blue-400 font-extrabold">Chatbot</span>
        </span>
      )}
    </div>
  );
}
