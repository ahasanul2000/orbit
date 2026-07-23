import { Outlet, createFileRoute, Navigate, useRouterState } from "@tanstack/react-router";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/orbit/app-sidebar";
import { AdminSidebar } from "@/components/orbit/admin-sidebar";
import { AppTopbar } from "@/components/orbit/app-topbar";
import { useOrbit } from "@/lib/orbit-context";
import { useInboxRealtime } from "@/hooks/use-inbox-realtime";

export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const { loading, session, workspace } = useOrbit();
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const isAdmin = pathname.startsWith("/admin");
  useInboxRealtime();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  if (!session) return <Navigate to="/auth" replace />;
  if (!workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-sm rounded-xl border bg-card p-6 text-center">
          <h2 className="font-semibold">Setting up your workspace…</h2>
          <p className="mt-1 text-sm text-muted-foreground">Give us a moment while we finish provisioning.</p>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        {isAdmin ? <AdminSidebar /> : <AppSidebar />}
        <SidebarInset className="flex min-w-0 flex-1 flex-col">
          <AppTopbar />
          <main className="flex-1">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
