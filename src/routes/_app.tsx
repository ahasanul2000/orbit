import { useState, useEffect } from "react";
import { Outlet, createFileRoute, Navigate, useRouterState } from "@tanstack/react-router";
import { Building2, ShieldAlert, RefreshCw, Loader2 } from "lucide-react";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/orbit/app-sidebar";
import { AdminSidebar } from "@/components/orbit/admin-sidebar";
import { AppTopbar } from "@/components/orbit/app-topbar";
import { AdminTopbar } from "@/components/orbit/admin-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOrbit } from "@/lib/orbit-context";
import { usePlatformRole } from "@/hooks/use-admin";
import { useInboxRealtime } from "@/hooks/use-inbox-realtime";
import { AnnouncementBanner } from "@/components/orbit/announcement-banner";
import { canAccessPath, getDefaultRouteForUser } from "@/features/users/permissions"; // [ROLE-FIX · Ahasanul]
// [ADMIN-WORKSPACE · Ahasanul]
import {
  AdminViewBanner,
  AdminWorkspaceView,
  useAdminView,
} from "@/features/admin-workspace/components/admin-workspace-view";

export const Route = createFileRoute("/_app")({
  ssr: false,
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside a customer's account
  component: () => (
    <AdminWorkspaceView>
      <AppLayout />
    </AdminWorkspaceView>
  ),
});

function WorkspaceSuspendedView({ workspace, isSuperAdmin }: { workspace: ReturnType<typeof useOrbit>["workspace"]; isSuperAdmin: boolean }) {
  const { refresh, signOut } = useOrbit();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/20 p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-destructive/25 bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive">
          <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" />
          Workspace Inactive
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{workspace?.name || "Workspace"}</h1>
        <p className="mt-2.5 text-sm text-muted-foreground">
          This workspace has been deactivated by the platform administrator. Access to the dashboard, inbox, and automated messaging has been temporarily suspended.
        </p>
        <p className="mt-2 text-xs text-muted-foreground/80">
          Please contact your administrator or platform support to reactivate this workspace.
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <Button
            variant="default"
            className="w-full"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh Status
          </Button>
          {isSuperAdmin && (
            <Button
              variant="outline"
              className="w-full border-primary/30 text-primary hover:bg-primary/5"
              asChild
            >
              <a href="/admin?section=users">Go to Super Admin Panel</a>
            </Button>
          )}
          <Button variant="ghost" className="w-full text-muted-foreground hover:text-foreground" onClick={() => signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

function NoWorkspaceView() {
  const { refresh, signOut } = useOrbit();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
          <Building2 className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">No Workspace Assigned</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account does not have access to an active workspace yet. Please contact your administrator to invite you to a workspace.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="outline" onClick={() => refresh()}>
            Refresh Status
          </Button>
          <Button variant="ghost" onClick={() => signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

function WorkspaceOnboarding() {
  const { createWorkspace, profile, signOut } = useOrbit();
  const [name, setName] = useState(profile?.full_name ? `${profile.full_name}'s Workspace` : "My Workspace");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile?.full_name && (name === "My Workspace" || !name)) {
      setName(`${profile.full_name}'s Workspace`);
    }
  }, [profile?.full_name]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await createWorkspace(name.trim());
    } catch (err: any) {
      setError(err?.message || "Unable to create workspace.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-sm">
        <div className="mb-6">
          <p className="text-sm font-medium text-primary">Welcome to Orbit Chatbot</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Create your workspace</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter a name for your business or project workspace to get started.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="workspace-name">Workspace name</Label>
          <Input
            id="workspace-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. ACI Motors or My Business"
            required
            minLength={2}
            maxLength={150}
            autoFocus
          />
        </div>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        <Button className="mt-6 w-full" type="submit" disabled={saving || name.trim().length < 2}>
          {saving ? "Creating workspace…" : "Create workspace"}
        </Button>
        <div className="mt-4 text-center">
          <Button variant="ghost" size="sm" type="button" onClick={() => signOut()}>
            Sign out
          </Button>
        </div>
      </form>
    </div>
  );
}

function AppLayout() {
  const { loading, session, workspace, workspacesLoaded, workspaces, role, isOwner, canAccess, primaryWorkspace } = useOrbit(); // [ROLE-FIX · Ahasanul] role, isOwner, canAccess
  const platformRole = usePlatformRole(!!session);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const isAdmin = pathname.startsWith("/admin");
  const adminView = useAdminView(); // [ADMIN-WORKSPACE · Ahasanul]
  useInboxRealtime();

  if (loading || !workspacesLoaded || (!!session && platformRole.isLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  if (!session) return <Navigate to="/auth" replace />;

  if (isAdmin) {
    if (!platformRole.data) return <Navigate to="/dashboard" replace />;
  } else {
    // Super admins have NO app panel — only the super admin panel
    // [ADMIN-WORKSPACE · Ahasanul] unless they entered a customer's account
    if (platformRole.data && !adminView) {
      return <Navigate to="/admin" search={{ section: "overview" }} replace />;
    }

    const activeWorkspace = workspace || (workspaces && workspaces.length > 0 ? workspaces[0] : null);

    if (!activeWorkspace) {
      // If workspaces are still loading, wait with spinner
      if (!workspacesLoaded || loading) {
        return (
          <div className="flex min-h-screen items-center justify-center bg-background">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        );
      }

      // If workspacesLoaded is true and server confirmed user has 0 workspaces:
      // Clear any stale persistent storage flags (e.g. if super admin deleted the workspace)
      if (typeof window !== 'undefined' && session?.user?.id) {
        localStorage.removeItem(`orbit:has_ws:${session.user.id}`);
        localStorage.removeItem("orbit:cached_workspaces");
        localStorage.removeItem("orbit:ws");
      }

      if (!workspaces || workspaces.length === 0) {
        return <WorkspaceOnboarding />;
      }
    }

    // Block access to inactive workspaces (Super Admins can still access /admin)
    // [ADMIN-WORKSPACE · Ahasanul] Inside an account the Super Admin sees every page.
    if (activeWorkspace && !adminView) {
      const isInactive = activeWorkspace.status === "inactive" || activeWorkspace.status === "canceled" || activeWorkspace.status === "paused";
      if (isInactive) {
        return <WorkspaceSuspendedView workspace={activeWorkspace} isSuperAdmin={!!platformRole.data} />;
      }

      // Subscription Mode access guard: If monthly bill is overdue, restrict Inbox, Posts, and Comments
      const effectiveBillingWs = primaryWorkspace || activeWorkspace;
      const isSubscriptionMode = effectiveBillingWs.active_billing_mode === "subscription";
      const subValidUntil = effectiveBillingWs.sub_system_valid_until || activeWorkspace.sub_system_valid_until;
      const subValidTime = subValidUntil ? new Date(subValidUntil).getTime() : NaN;
      const isSubOverdue = isSubscriptionMode && (isNaN(subValidTime) || subValidTime < Date.now());
      if (isSubOverdue && (pathname.startsWith("/inbox") || pathname.startsWith("/posts") || pathname.startsWith("/comments") || pathname.startsWith("/youtube"))) {
        return <Navigate to="/billing" search={{ overdue: "1", sslcz: undefined, tran: undefined } as any} replace />;
      }

      // [ROLE-FIX · Ahasanul] A helper can't open a page they have no permission for.
      // An overdue workspace was just sent to Billing, so that page stays open.
      const overdueBilling = isSubOverdue && pathname.startsWith("/billing");
      if (role && !overdueBilling && !canAccessPath(pathname, isOwner, canAccess)) {
        return <Navigate to={getDefaultRouteForUser(isOwner, canAccess) as never} replace />;
      }
    }
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        {isAdmin ? <AdminSidebar /> : <AppSidebar />}
        <SidebarInset className="flex min-w-0 flex-1 flex-col">
          {isAdmin ? <AdminTopbar /> : <AppTopbar />}
          <AdminViewBanner /> {/* [ADMIN-WORKSPACE · Ahasanul] */}
          <AnnouncementBanner />
          <main className="flex-1">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
