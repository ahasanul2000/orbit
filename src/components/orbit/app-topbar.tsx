import { canAccessNavItem } from "@/features/users/permissions";
import { Bell, BellOff, Check, ChevronsUpDown, LogOut, Plus, Search, Settings2, User as UserIcon } from "lucide-react";
import { useRouterState, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { NAV_ITEMS } from "@/lib/navigation";
import { useOrbit } from "@/lib/orbit-context";
import { useNotifications } from "@/hooks/use-notifications";
import { timeAgo } from "@/lib/demo";
import { useI18n } from "@/lib/i18n";
import { BalanceAlertIcon } from "@/features/accounting/components/balance-alert"; // [AI-BALANCE-ALERT · Ahasanul]
import { AdminViewBadge } from "@/features/admin-workspace/components/admin-workspace-view"; // [ADMIN-WORKSPACE · Ahasanul]
import { CreateWorkspaceDialog } from "./create-workspace-dialog";

export function AppTopbar() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const { workspace, workspaces, setWorkspace, profile, user, roleTitle, isOwner, canAccess, signOut, primaryWorkspace, isPrimaryWorkspace } = useOrbit();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { t } = useI18n();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [createWsOpen, setCreateWsOpen] = useState(false);

  const current = NAV_ITEMS.find(
    (i) => pathname === i.to || pathname.startsWith(i.to + "/"),
  );
  const title = current ? t("nav." + current.title, current.title) : "Orbit";
  const displayName = profile?.full_name ?? user?.email ?? "";
  const initials = (displayName || "U")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/80 px-3 backdrop-blur-md sm:px-5">
        <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
        <Separator orientation="vertical" className="h-5" />

        {/* Workspace display / switcher */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-secondary/60 transition-colors">
              <div className="grid h-6 w-6 place-items-center rounded-md bg-primary text-[10px] font-semibold text-primary-foreground overflow-hidden">
                {workspace?.logo_url ? (
                  <img src={workspace.logo_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  workspace?.name?.[0]?.toUpperCase() ?? "W"
                )}
              </div>
              <span className="max-w-[160px] truncate text-[13px] font-medium">{workspace?.name}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64 p-1.5">
            <div className="flex items-center justify-between px-2 py-1.5 text-xs font-semibold text-muted-foreground">
              <span>{t("top.workspaces", "Workspaces")} ({workspaces.length})</span>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-0.5">
              {workspaces.map((w) => {
                const isSelected = w.id === workspace?.id;
                const isPrimary = primaryWorkspace ? w.id === primaryWorkspace.id : false;
                return (
                  <DropdownMenuItem
                    key={w.id}
                    onSelect={() => setWorkspace(w.id)}
                    onClick={() => setWorkspace(w.id)}
                    className="flex items-center gap-2.5 px-2 py-2 cursor-pointer rounded-md"
                  >
                    <div className="grid h-6 w-6 shrink-0 place-items-center rounded bg-primary/10 text-[10px] font-semibold text-primary overflow-hidden">
                      {w.logo_url ? (
                        <img src={w.logo_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        w.name[0]?.toUpperCase()
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium text-foreground">{w.name}</span>
                        {isPrimary && (
                          <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-primary/30 text-primary">
                            Primary
                          </Badge>
                        )}
                      </div>
                      <div className="text-[10px] uppercase text-muted-foreground font-mono">
                        {w.plan || "Free"}
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-primary shrink-0" />}
                  </DropdownMenuItem>
                );
              })}
            </div>
            <DropdownMenuSeparator className="my-1" />
            <DropdownMenuItem
              onClick={() => setCreateWsOpen(true)}
              className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-primary hover:text-primary cursor-pointer rounded-md"
            >
              <div className="grid h-5 w-5 place-items-center rounded bg-primary/10 text-primary">
                <Plus className="h-3.5 w-3.5" />
              </div>
              <span>Create New Workspace</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <AdminViewBadge /> {/* [ADMIN-WORKSPACE · Ahasanul] */}

        <Separator orientation="vertical" className="hidden h-5 md:block" />
        <span className="hidden truncate text-[13px] text-muted-foreground md:inline">{title}</span>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden h-9 items-center gap-2 rounded-lg border border-border bg-secondary/60 px-2.5 text-[13px] text-muted-foreground transition hover:bg-secondary md:flex md:min-w-[280px]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">{t("top.search")}</span>
            <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
          </button>
          <Button size="icon" variant="ghost" onClick={() => setCmdOpen(true)} className="md:hidden" aria-label="Search">
            <Search className="h-4 w-4" />
          </Button>



          <Button size="sm" className="h-9 gap-1.5 rounded-lg shadow-soft" onClick={() => navigate({ to: "/contacts" })}>
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">{t("top.create")}</span>
          </Button>

          {/* [AI-BALANCE-ALERT · Ahasanul] AI balance alert icon, red when low */}
          <BalanceAlertIcon workspaceId={workspace?.id ?? null} />

          <Popover>
            <PopoverTrigger asChild>
              <Button size="icon" variant="ghost" className="relative h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground animate-pulse">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0 shadow-lg">
              <div className="flex items-center justify-between border-b px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{t("top.notifications")}</span>
                  {unreadCount > 0 && (
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-medium">
                      {unreadCount} new
                    </Badge>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={() => markAllAsRead()}
                    className="text-xs text-primary transition hover:underline"
                  >
                    {t("top.markAllRead")}
                  </button>
                )}
              </div>
              <div className="max-h-96 divide-y overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                    <BellOff className="h-8 w-8 stroke-[1.5] text-muted-foreground/40" />
                    <p className="mt-2 text-xs font-medium text-foreground">No notifications</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">You are all caught up!</p>
                  </div>
                ) : (
                  notifications.map((n) => {
                    const isUnread = !n.read_at;
                    return (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (isUnread) markAsRead(n.id);
                          if (n.link) navigate({ to: n.link as any });
                        }}
                        className={`flex cursor-pointer items-start gap-3 p-3 text-left transition hover:bg-muted/50 ${
                          isUnread ? "bg-primary/5" : ""
                        }`}
                      >
                        <div
                          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary transition-opacity"
                          style={{ opacity: isUnread ? 1 : 0 }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className={`text-sm leading-snug ${isUnread ? "font-semibold text-foreground" : "font-normal text-muted-foreground"}`}>
                            {n.title}
                          </div>
                          {n.body && (
                            <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                              {n.body}
                            </div>
                          )}
                          <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground/70">
                            {timeAgo(new Date(n.created_at))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="ml-1 rounded-full cursor-pointer focus:outline-hidden">
                <Avatar className="h-8 w-8 ring-1 ring-border">
                  {workspace?.logo_url ? (
                    <AvatarImage
                      src={workspace.logo_url}
                      alt={workspace.name || displayName}
                      className="object-cover"
                    />
                  ) : profile?.avatar_url ? (
                    <AvatarImage
                      src={profile.avatar_url}
                      alt={displayName}
                      className="object-cover"
                    />
                  ) : null}
                  <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="flex items-center gap-2.5 px-2 py-2">
                <Avatar className="h-8 w-8 ring-1 ring-border shrink-0">
                  {workspace?.logo_url ? (
                    <AvatarImage
                      src={workspace.logo_url}
                      alt={workspace.name || displayName}
                      className="object-cover"
                    />
                  ) : profile?.avatar_url ? (
                    <AvatarImage
                      src={profile.avatar_url}
                      alt={displayName}
                      className="object-cover"
                    />
                  ) : null}
                  <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{displayName}</div>
                  <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
                <UserIcon className="mr-2 h-4 w-4" /> {t("top.profile")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ to: "/settings" })}>
                <Settings2 className="mr-2 h-4 w-4" /> {t("top.settings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" /> {t("top.signout")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder={t("top.searchPlaceholder")} />
        <CommandList>
          <CommandEmpty>{t("top.noResults")}</CommandEmpty>
          <CommandGroup heading={t("top.jumpTo")}>
            {NAV_ITEMS.filter((n) => {
              if (n.to === "/billing" && !isPrimaryWorkspace) return false;
              return canAccessNavItem(n, isOwner, canAccess);
            }).map((n) => (
              <CommandItem key={n.to} onSelect={() => { setCmdOpen(false); navigate({ to: n.to }); }}>
                <n.icon className="mr-2 h-4 w-4" /> {t("nav." + n.title, n.title)}
                <Badge variant="secondary" className="ml-auto text-[10px]">Page</Badge>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      {/* Keyboard shortcut */}
      <CmdKListener onOpen={() => setCmdOpen(true)} />
      {/* Create Workspace Dialog */}
      <CreateWorkspaceDialog open={createWsOpen} onOpenChange={setCreateWsOpen} />
      {/* SEO breadcrumb link (a11y for current section) */}
      <Link to={current?.to ?? "/dashboard"} className="sr-only">{title}</Link>
    </>
  );
}

function CmdKListener({ onOpen }: { onOpen: () => void }) {
  useKey("k", (e) => (e.metaKey || e.ctrlKey), onOpen);
  return null;
}

function useKey(key: string, when: (e: KeyboardEvent) => boolean, cb: () => void) {
  if (typeof window === "undefined") return;
  window.onkeydown = (e) => {
    if (e.key.toLowerCase() === key && when(e)) {
      e.preventDefault();
      cb();
    }
  };
}
