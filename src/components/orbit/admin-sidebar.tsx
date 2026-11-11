import { Link, useRouterState, useSearch, useNavigate } from "@tanstack/react-router";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  Bot,
  Activity, Building2, Globe, LayoutDashboard, MessageCircle, Mail, Megaphone, Percent, Plug,
  Calculator, Receipt, RefreshCw, Shield, ShieldCheck, Tag, TrendingUp, Users, Radio,
  FileText, LogOut, Search, X, type LucideIcon,
} from "lucide-react";
import { BookOpen } from "lucide-react"; // [ADMIN-KNOWLEDGE · Ahasanul]
import { LogIn } from "lucide-react"; // [ADMIN-WORKSPACE · Ahasanul]

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { usePlatformRole } from "@/hooks/use-admin";
import { useOrbit } from "@/lib/orbit-context";
import type { AdminSectionValue } from "@/lib/admin-sections";

type AdminNavItem = {
  value: AdminSectionValue;
  label: string;
  icon: LucideIcon;
  group: string;
};

const ADMIN_NAV: AdminNavItem[] = [
  { value: "overview", label: "Overview", icon: LayoutDashboard, group: "Insights" },
  { value: "revenue", label: "Revenue", icon: TrendingUp, group: "Insights" },
  // { value: "health", label: "System health", icon: Activity, group: "Insights" }, // Temporarily hidden

  { value: "users", label: "Users", icon: Users, group: "Customers" },
  { value: "connected-channels", label: "Connected Channels", icon: Radio, group: "Customers" },
  { value: "subscriptions", label: "Subscriptions", icon: RefreshCw, group: "Customers" },

  { value: "plans", label: "Plans", icon: Tag, group: "Billing" },
  { value: "billing", label: "Invoices", icon: Receipt, group: "Billing" },
  // { value: "coupons", label: "Coupons", icon: Percent, group: "Billing" }, // Temporarily hidden
  { value: "accounting", label: "Accounting", icon: Calculator, group: "Billing" }, // [ACCOUNTING · Ahasanul]

  { value: "announcements", label: "Announcements", icon: Megaphone, group: "Platform" },
  { value: "audit", label: "Audit log", icon: Shield, group: "Platform" },
  { value: "admins", label: "Platform owners", icon: ShieldCheck, group: "Platform" },

  { value: "auth-google", label: "Google sign-in", icon: ShieldCheck, group: "Auth" },

  { value: "ai-providers", label: "Model API keys", icon: Bot, group: "AI" },
  { value: "agent-defaults", label: "Agent defaults", icon: Bot, group: "AI" }, // [AGENT-DEFAULTS · Ahasanul]
  { value: "knowledge", label: "Knowledge base", icon: BookOpen, group: "AI" }, // [ADMIN-KNOWLEDGE · Ahasanul]
  { value: "workspace-access", label: "Workspace access", icon: LogIn, group: "AI" }, // [ADMIN-WORKSPACE · Ahasanul]

  { value: "social", label: "Overview", icon: MessageCircle, group: "Social" },
  { value: "social-meta", label: "Meta app config", icon: Plug, group: "Social" },
  { value: "social-accounts", label: "Connected accounts", icon: ShieldCheck, group: "Social" },

  { value: "webchat", label: "Websites & Overview", icon: Globe, group: "Web chat" },
  { value: "webchat-config", label: "Global Settings", icon: ShieldCheck, group: "Web chat" },

  { value: "email", label: "Overview", icon: Mail, group: "Email" },
  { value: "email-broadcasts", label: "Broadcast Emails", icon: Megaphone, group: "Email" },
  { value: "email-logs", label: "Delivery logs", icon: FileText, group: "Email" },
  { value: "email-provider", label: "Provider config", icon: Plug, group: "Email" },
  { value: "email-senders", label: "Verified senders", icon: ShieldCheck, group: "Email" },
  { value: "email-suppressions", label: "Suppressions", icon: Shield, group: "Email" },
];

const GROUPS = ["Insights", "Customers", "Billing", "Platform", "Auth", "AI", "Social", "Web chat", "Email"];

export function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { section?: string };
  const active = pathname.startsWith("/admin") ? (search.section ?? "overview") : "";
  const { data: role } = usePlatformRole();
  const { signOut } = useOrbit();

  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const q = searchQuery.trim().toLowerCase();
  const isSearching = q.length > 0;

  const filteredItems = useMemo(() => {
    if (!isSearching) return [];
    return ADMIN_NAV.filter((item) => {
      return item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q);
    });
  }, [q, isSearching]);

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <SidebarHeader className="gap-2.5 px-3 pt-3.5 pb-1">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-primary via-indigo-500 to-fuchsia-500 shadow-lg shadow-primary/30 ring-1 ring-white/10">
            <ShieldCheck className="h-4 w-4 text-white" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-white">Command Center</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">Platform Owner</p>
            </div>
          )}
        </div>

        {!collapsed && (
          <div className="relative flex w-full items-center gap-2 rounded-lg border border-sidebar-border bg-white/[0.04] px-2.5 py-1 text-[13px] text-sidebar-foreground transition-all focus-within:border-sidebar-ring focus-within:bg-white/[0.07] focus-within:ring-1 focus-within:ring-sidebar-ring">
            <Search className="h-3.5 w-3.5 shrink-0 text-sidebar-foreground/60" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setSearchQuery("");
                  searchInputRef.current?.blur();
                } else if (e.key === "Enter" && filteredItems.length > 0) {
                  const first = filteredItems[0];
                  navigate({ to: "/admin", search: { section: first.value } });
                }
              }}
              placeholder="Search admin menu…"
              aria-label="Search admin navigation"
              className="w-full min-w-0 bg-transparent py-0.5 text-[13px] text-white placeholder:text-sidebar-foreground/50 focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                className="shrink-0 rounded p-0.5 text-sidebar-foreground/50 hover:bg-white/10 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="shrink-0 rounded border border-sidebar-border bg-white/5 px-1 py-0.5 font-mono text-[9px] text-sidebar-foreground/60">
                ⌘K
              </kbd>
            )}
          </div>
        )}
      </SidebarHeader>

      <SidebarContent className="px-2 pt-0.5">
        {isSearching ? (
          <SidebarGroup className="py-0.5">
            {!collapsed && (
              <SidebarGroupLabel className="px-2 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/50 flex items-center justify-between">
                <span>Matching Sections ({filteredItems.length})</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-[10px] lowercase text-primary hover:underline font-normal"
                >
                  Clear
                </button>
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              {filteredItems.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-sidebar-foreground/60 space-y-1.5">
                  <p>No admin sections match &ldquo;{searchQuery}&rdquo;</p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Reset search
                  </button>
                </div>
              ) : (
                <SidebarMenu>
                  {filteredItems.map((item) => {
                    const isActive = active === item.value || (item.value === "users" && active === "workspaces");
                    return (
                      <SidebarMenuItem key={item.value}>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          tooltip={item.label}
                          className={cn(
                            "h-8 rounded-md text-sidebar-foreground/80 transition-colors",
                            "hover:bg-white/5 hover:text-white",
                            "data-[active=true]:bg-white/10 data-[active=true]:text-white",
                            "data-[active=true]:shadow-[inset_2px_0_0_theme(colors.primary.DEFAULT)]",
                          )}
                        >
                          <Link
                            to="/admin"
                            search={{ section: item.value }}
                            className="flex items-center gap-2.5"
                          >
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="truncate text-[13px]">{item.label}</span>
                            <span className="ml-auto text-[9px] uppercase tracking-wider text-sidebar-foreground/40 font-mono">
                              {item.group}
                            </span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              )}
            </SidebarGroupContent>
          </SidebarGroup>
        ) : (
          GROUPS.map((group) => {
            const items = ADMIN_NAV.filter((i) => i.group === group);
            return (
              <SidebarGroup key={group} className="py-1">
                {!collapsed && (
                  <SidebarGroupLabel className="px-2 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/50">
                    {group}
                  </SidebarGroupLabel>
                )}
                <SidebarGroupContent>
                  <SidebarMenu>
                    {items.map((item) => {
                      const isActive = active === item.value || (item.value === "users" && active === "workspaces");
                      return (
                        <SidebarMenuItem key={item.value}>
                          <SidebarMenuButton
                            asChild
                            isActive={isActive}
                            tooltip={item.label}
                            className={cn(
                              "h-8 rounded-md text-sidebar-foreground/80 transition-colors",
                              "hover:bg-white/5 hover:text-white",
                              "data-[active=true]:bg-white/10 data-[active=true]:text-white",
                              "data-[active=true]:shadow-[inset_2px_0_0_theme(colors.primary.DEFAULT)]",
                            )}
                          >
                            <Link
                              to="/admin"
                              search={{ section: item.value }}
                              className="flex items-center gap-2.5"
                            >
                              <item.icon className="h-4 w-4 shrink-0" />
                              <span className="truncate text-[13px]">{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            );
          })
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border px-2 py-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => signOut()}
              tooltip="Sign out"
              className="h-8 rounded-md text-sidebar-foreground/70 hover:bg-destructive/15 hover:text-destructive transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="truncate text-[13px]">Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
