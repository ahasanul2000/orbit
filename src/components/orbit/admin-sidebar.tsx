import { Link, useRouterState, useSearch } from "@tanstack/react-router";
import {
  Bot,
  Activity, Building2, Globe, LayoutDashboard, MessageCircle, Mail, Megaphone, Percent, Plug,
  Receipt, RefreshCw, Shield, ShieldCheck, Tag, TrendingUp, Users,
  FileText, LogOut, type LucideIcon,
} from "lucide-react";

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
  { value: "health", label: "System health", icon: Activity, group: "Insights" },

  { value: "users", label: "Users", icon: Users, group: "Customers" },
  { value: "subscriptions", label: "Subscriptions", icon: RefreshCw, group: "Customers" },

  { value: "plans", label: "Plans", icon: Tag, group: "Billing" },
  { value: "billing", label: "Invoices", icon: Receipt, group: "Billing" },
  { value: "coupons", label: "Coupons", icon: Percent, group: "Billing" },

  { value: "announcements", label: "Announcements", icon: Megaphone, group: "Platform" },
  { value: "audit", label: "Audit log", icon: Shield, group: "Platform" },
  { value: "admins", label: "Platform owners", icon: ShieldCheck, group: "Platform" },

  { value: "auth-google", label: "Google sign-in", icon: ShieldCheck, group: "Auth" },

  { value: "ai-providers", label: "Model API keys", icon: Bot, group: "AI" },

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
  const search = useSearch({ strict: false }) as { section?: string };
  const active = pathname.startsWith("/admin") ? (search.section ?? "overview") : "";
  const { data: role } = usePlatformRole();
  const { signOut } = useOrbit();

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <SidebarHeader className="gap-3 px-3 pt-4">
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
      </SidebarHeader>

      <SidebarContent className="px-2 pt-2">
        {GROUPS.map((group) => {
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
        })}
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
