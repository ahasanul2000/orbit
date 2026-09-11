import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronsUpDown, Plus, Search, ShieldAlert } from "lucide-react";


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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { OrbitLogo } from "./logo";
import { NAV_ITEMS, type NavItem } from "@/lib/navigation";
import { useOrbit } from "@/lib/orbit-context";
import { usePlatformRole } from "@/hooks/use-admin";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const SECTION_KEYS: NavItem["section"][] = ["workspace", "growth", "system"];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const { workspace, profile, user, session } = useOrbit();
  const platformRole = usePlatformRole(!!session);
  const isPlatformAdmin = !!platformRole.data;

  const t = useT();

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "User";
  const displayEmail = user?.email || profile?.email || "";
  const initials = (displayName || "U")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const wsName = workspace?.name || "Workspace";
  const wsPlan = workspace?.plan ? `${workspace.plan.toUpperCase()} workspace` : "Workspace";
  const wsInitials = (wsName || "W")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <SidebarHeader className="gap-3 px-3 pt-4">
        <div className="flex items-center justify-between text-sidebar-foreground">
          {!collapsed ? (
            <OrbitLogo />
          ) : (
            <OrbitLogo iconOnly className="mx-auto" />
          )}
        </div>

        {!collapsed && (
          <div
            className="flex w-full items-center gap-2 rounded-lg border border-sidebar-border bg-white/5 px-2.5 py-2 text-left"
          >
            <Avatar className="h-6 w-6 rounded-md">
              <AvatarFallback className="rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
                {wsInitials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">{wsName}</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">{wsPlan}</p>
            </div>
          </div>
        )}

        {!collapsed && (
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-lg border border-sidebar-border bg-transparent px-2.5 py-1.5 text-[13px] text-sidebar-foreground/70 transition hover:bg-white/5 hover:text-white"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">Search…</span>
            <kbd className="rounded border border-sidebar-border px-1.5 py-0.5 font-mono text-[10px] text-sidebar-foreground/60">
              ⌘K
            </kbd>
          </button>
        )}
      </SidebarHeader>

      <SidebarContent className="px-2 pt-2">
        {SECTION_KEYS.map((sectionKey) => {
          const items = NAV_ITEMS.filter((i) => i.section === sectionKey && !i.hidden);
          if (items.length === 0) return null;
          return (
            <SidebarGroup key={sectionKey} className="py-1">
              {!collapsed && (
                <SidebarGroupLabel className="px-2 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/50">
                  {t("section." + sectionKey)}
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map((item) => {
                    const active = pathname === item.to || pathname.startsWith(item.to + "/");
                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={t("nav." + item.title, item.title)}
                          className={cn(
                            "h-8 rounded-md text-sidebar-foreground/80 transition-colors",
                            "hover:bg-white/5 hover:text-white",
                            "data-[active=true]:bg-white/10 data-[active=true]:text-white",
                            "data-[active=true]:shadow-[inset_2px_0_0_theme(colors.primary.DEFAULT)]",
                          )}
                        >
                          <Link to={item.to} className="flex items-center gap-2.5">
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="truncate text-[13px]">{t("nav." + item.title, item.title)}</span>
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

        {isPlatformAdmin && (
          <SidebarGroup className="py-1">
            {!collapsed && (
              <SidebarGroupLabel className="px-2 text-[11px] font-semibold uppercase tracking-wider text-amber-400/90">
                Platform Owner
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    tooltip="Command Center"
                    className={cn(
                      "h-8 rounded-md text-amber-400 transition-colors",
                      "hover:bg-amber-400/10 hover:text-amber-300",
                    )}
                  >
                    <Link
                      to="/admin"
                      search={{ section: "overview" } as any}
                      className="flex items-center gap-2.5"
                    >
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                      <span className="truncate text-[13px] font-medium">Command Center</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>


      <SidebarFooter className="border-t border-sidebar-border px-3 py-3">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt={displayName} />}
            <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">{displayName}</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">{displayEmail}</p>
            </div>
          )}
          {!collapsed && isPlatformAdmin && (
            <Link
              to="/admin"
              search={{ section: "overview" } as any}
              className="grid h-7 w-7 place-items-center rounded-md text-amber-400 hover:bg-amber-400/10 hover:text-amber-300 transition-colors"
              title="Command Center"
            >
              <ShieldAlert className="h-4 w-4" />
            </Link>
          )}
          {!collapsed && !isPlatformAdmin && (
            <button
              type="button"
              className="grid h-7 w-7 place-items-center rounded-md text-sidebar-foreground/70 hover:bg-white/5 hover:text-white"
              aria-label="Quick create"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
