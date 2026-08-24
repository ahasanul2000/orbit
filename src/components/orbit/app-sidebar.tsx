import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronsUpDown, Plus, Search } from "lucide-react";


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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { OrbitLogo } from "./logo";
import { NAV_ITEMS, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const SECTION_KEYS: NavItem["section"][] = ["workspace", "growth", "system"];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });

  const t = useT();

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
            <div className="mx-auto h-7 w-7 rounded-lg bg-gradient-to-br from-primary to-indigo-400" />
          )}
        </div>

        {!collapsed && (
          <button
            type="button"
            className="group flex w-full items-center gap-2 rounded-lg border border-sidebar-border bg-white/5 px-2.5 py-2 text-left transition hover:bg-white/10"
          >
            <Avatar className="h-6 w-6 rounded-md">
              <AvatarFallback className="rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
                AC
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">Acme Corp</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">Pro workspace</p>
            </div>
            <ChevronsUpDown className="h-3.5 w-3.5 text-sidebar-foreground/60" />
          </button>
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
      </SidebarContent>


      <SidebarFooter className="border-t border-sidebar-border px-3 py-3">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
              JD
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">Jane Doe</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">jane@acme.co</p>
            </div>
          )}
          {!collapsed && (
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
