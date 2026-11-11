// [ADMIN-WORKSPACE · Ahasanul] The Super Admin inside a customer's account: the
// whole app (sidebar, every page) runs on that workspace as its owner, with a
// red strip on every page, a badge by the workspace name and the account's name
// in the browser tab, so it is never mistaken for their own.
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { LogOut, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useOrbit, WorkspaceOverride } from "@/lib/orbit-context";

import { exitAdminView, useAdminViewId } from "../admin-view";
import { getAdminViewWorkspace, type AdminViewWorkspace } from "../admin-workspace.functions";

const AdminViewContext = createContext<AdminViewWorkspace | null>(null);

/** The account the Super Admin is inside, or null for everyone else. */
export function useAdminView(): AdminViewWorkspace | null {
  return useContext(AdminViewContext);
}

/** Wraps the app: inside an account, every page sees that workspace. */
export function AdminWorkspaceView({ children }: { children: ReactNode }) {
  const id = useAdminViewId();
  const { loading, session } = useOrbit();
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const fetchWorkspace = useServerFn(getAdminViewWorkspace);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-view", id],
    queryFn: () => fetchWorkspace({ data: { workspaceId: id! } }),
    enabled: !!id && !!session,
    retry: false,
  });

  // Signing out, a workspace that's gone, or someone who isn't a platform
  // admin: back to normal.
  useEffect(() => {
    if (!id) return;
    if ((!loading && !session) || isError || (data === null && !isLoading)) exitAdminView();
  }, [id, loading, session, isError, data, isLoading]);

  // The Super Admin panel itself always stays the admin's.
  if (!id || pathname.startsWith("/admin")) return <>{children}</>;
  if (isLoading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  return (
    <AdminViewContext.Provider value={data}>
      <WorkspaceOverride workspace={data} asOwner>
        {children}
      </WorkspaceOverride>
    </AdminViewContext.Provider>
  );
}

/** The red strip under the top bar, on every page while inside. */
export function AdminViewBanner() {
  const ws = useAdminView();
  const navigate = useNavigate();

  // The account's name in front of the browser tab's title.
  useEffect(() => {
    if (!ws) return;
    const prefix = `[${ws.name}] `;
    const apply = () => {
      if (!document.title.startsWith(prefix)) document.title = prefix + document.title;
    };
    apply();
    const watcher = new MutationObserver(apply);
    watcher.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      watcher.disconnect();
      if (document.title.startsWith(prefix)) document.title = document.title.slice(prefix.length);
    };
  }, [ws]);

  if (!ws) return null;
  const owner = [ws.owner_name, ws.owner_email].filter(Boolean).join(" · ");
  const exit = () => {
    exitAdminView();
    void navigate({ to: "/admin", search: { section: "workspace-access" } });
  };

  return (
    <div
      role="status"
      className="sticky top-14 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-destructive px-4 py-2 text-sm text-destructive-foreground"
    >
      <ShieldAlert className="h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1">
        You are inside <span className="font-semibold">{ws.name}</span>'s workspace
        {owner && <span className="opacity-90"> (owner: {owner})</span>} — changes are live
      </p>
      <Button size="sm" variant="secondary" className="h-7 gap-1.5 text-xs" onClick={exit}>
        <LogOut className="h-3.5 w-3.5" /> Exit
      </Button>
    </div>
  );
}

/** The badge beside the workspace name in the top bar. */
export function AdminViewBadge() {
  if (!useAdminView()) return null;
  return (
    <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-destructive-foreground">
      Admin view
    </span>
  );
}
