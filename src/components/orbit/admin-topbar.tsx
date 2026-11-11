import { ShieldCheck, LogOut } from "lucide-react";
import { useSearch } from "@tanstack/react-router";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useOrbit } from "@/lib/orbit-context";
import { BalanceAlertIcon } from "@/features/accounting/components/balance-alert"; // [AI-BALANCE-ALERT · Ahasanul]

const SECTION_LABELS: Record<string, string> = {
  overview: "Overview",
  revenue: "Revenue & Finance",
  health: "System Health",
  workspaces: "Users",
  users: "Users",
  subscriptions: "Subscriptions",
  plans: "Plans & Pricing",
  billing: "Invoices",
  coupons: "Coupons",
  announcements: "Announcements",
  audit: "Audit Logs",
  admins: "Platform Owners",
  "auth-google": "Google Sign-in",
  "ai-providers": "Model API Keys",
  "workspace-access": "Workspace access", // [ADMIN-WORKSPACE · Ahasanul]
  social: "Social Overview",
  "social-meta": "Meta App Config",
  "social-accounts": "Connected Accounts",
  webchat: "Websites & Overview",
  "webchat-config": "Global Chat Settings",
  email: "Email Overview",
  "email-provider": "Provider Config",
  "email-senders": "Verified Senders",
  "email-suppressions": "Suppressions",
};

export function AdminTopbar() {
  const { profile, user, signOut } = useOrbit();
  const search = useSearch({ strict: false }) as { section?: string };
  const currentSection = search.section ?? "overview";
  const sectionTitle = SECTION_LABELS[currentSection] || currentSection;

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "Super Admin";
  const initials = (displayName || "SA")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/80 px-3 backdrop-blur-md sm:px-5">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="h-5" />

      {/* Breadcrumb Title */}
      <div className="flex items-center gap-2">
        <div className="grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br from-primary via-indigo-500 to-fuchsia-500 shadow-xs">
          <ShieldCheck className="h-3.5 w-3.5 text-white" />
        </div>
        <span className="text-[13px] font-semibold text-foreground">Super Admin Panel</span>
        <span className="text-muted-foreground/60 text-xs">/</span>
        <span className="text-xs font-medium text-muted-foreground capitalize">
          {sectionTitle}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2.5">
        {/* [AI-BALANCE-ALERT · Ahasanul] platform AI balance alert icon, red when low */}
        <BalanceAlertIcon workspaceId={null} />
        <Badge
          variant="default"
          className="gap-1 text-xs font-semibold"
        >
          <ShieldCheck className="h-3.5 w-3.5" /> Owner
        </Badge>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="rounded-full ring-1 ring-border p-0.5 hover:ring-primary transition-all">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="px-2.5 py-2">
              <div className="truncate text-sm font-semibold">{displayName}</div>
              <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
              <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-500">
                <ShieldCheck className="h-3 w-3" /> Super Admin
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => signOut()}
              className="text-destructive focus:text-destructive cursor-pointer"
            >
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export default AdminTopbar;
