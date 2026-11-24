import { canAccessNavItem } from "@/features/users/permissions";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown, Lock, Plus, Search, X } from "lucide-react";
import { useState, useRef, useEffect, useMemo } from "react";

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
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const SECTION_KEYS: NavItem["section"][] = ["workspace", "growth", "system"];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const { workspace, profile, user, roleTitle, isOwner, canAccess, primaryWorkspace, isPrimaryWorkspace } = useOrbit();

  const effectiveBillingWs = primaryWorkspace || workspace;
  const isSubMode = effectiveBillingWs?.active_billing_mode === "subscription";
  const subValidUntil = effectiveBillingWs?.sub_system_valid_until || workspace?.sub_system_valid_until;
  const subValidTime = subValidUntil ? new Date(subValidUntil).getTime() : NaN;
  const isSubOverdue = isSubMode && (isNaN(subValidTime) || subValidTime < Date.now());

  const t = useT();

  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Focus search input on ⌘K / Ctrl+K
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
    return NAV_ITEMS.filter((item) => {
      if (item.to === "/billing" && !isPrimaryWorkspace) return false;
      if (!canAccessNavItem(item, isOwner, canAccess)) return false;
      const title = item.title.toLowerCase();
      const translated = t("nav." + item.title, item.title).toLowerCase();
      const section = t("section." + item.section).toLowerCase();
      return title.includes(q) || translated.includes(q) || section.includes(q);
    });
  }, [q, isSearching, t, isPrimaryWorkspace, isOwner, canAccess]);

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "User";
  const displayEmail = user?.email || profile?.email || "";
  const initials = (displayName || "U")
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
      <SidebarHeader className="gap-2.5 px-3 pt-3.5 pb-1">
        <div className="flex items-center justify-between text-sidebar-foreground">
          <a href="/" className="cursor-pointer transition-opacity hover:opacity-90" title="Orbit Chatbot Home">
            {!collapsed ? (
              <OrbitLogo />
            ) : (
              <OrbitLogo iconOnly className="mx-auto" />
            )}
          </a>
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
                  navigate({ to: first.to });
                }
              }}
              placeholder="Search menu…"
              aria-label="Search drawer items"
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
                <span>Matching Items ({filteredItems.length})</span>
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
                  <p>No drawer items match &ldquo;{searchQuery}&rdquo;</p>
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
                    const active = pathname === item.to || pathname.startsWith(item.to + "/");
                    const isItemLocked = isSubOverdue && (item.to === "/inbox" || item.to === "/posts" || item.to === "/comments" || item.to === "/youtube");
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
                            isItemLocked && "opacity-75",
                          )}
                        >
                          <Link to={item.to} className="flex items-center gap-2.5">
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="truncate text-[13px]">{t("nav." + item.title, item.title)}</span>
                            {isItemLocked ? (
                              <Lock className="ml-auto h-3 w-3 text-destructive/80" />
                            ) : (
                              <span className="ml-auto text-[9px] uppercase tracking-wider text-sidebar-foreground/40 font-mono">
                                {t("section." + item.section)}
                              </span>
                            )}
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
          SECTION_KEYS.map((sectionKey) => {
            const items = NAV_ITEMS.filter((i) => {
              if (i.to === "/billing" && !isPrimaryWorkspace) return false;
              return i.section === sectionKey && canAccessNavItem(i, isOwner, canAccess);
            });
            if (items.length === 0) return null;
            return (
              <SidebarGroup key={sectionKey} className="py-0.5 first:pt-0">
                {!collapsed && (
                  <SidebarGroupLabel className="px-2 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/50">
                    {t("section." + sectionKey)}
                  </SidebarGroupLabel>
                )}
                <SidebarGroupContent>
                  <SidebarMenu>
                    {items.map((item) => {
                      const active = pathname === item.to || pathname.startsWith(item.to + "/");
                      const isItemLocked = isSubOverdue && (item.to === "/inbox" || item.to === "/posts" || item.to === "/comments" || item.to === "/youtube");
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
                              isItemLocked && "opacity-75",
                            )}
                          >
                            <Link to={item.to} className="flex items-center gap-2.5">
                              <item.icon className="h-4 w-4 shrink-0" />
                              <span className="truncate text-[13px]">{t("nav." + item.title, item.title)}</span>
                              {isItemLocked && <Lock className="ml-auto h-3 w-3 text-destructive/80" />}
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


      <SidebarFooter className="border-t border-sidebar-border px-3 py-3">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            {(workspace?.logo_url || profile?.avatar_url) && (
              <AvatarImage
                src={workspace?.logo_url || profile?.avatar_url || ""}
                alt={workspace?.name || displayName}
                className="object-cover"
              />
            )}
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
