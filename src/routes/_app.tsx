import { useState } from "react";
import { Outlet, createFileRoute, Navigate, useRouterState } from "@tanstack/react-router";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/orbit/app-sidebar";
import { AdminSidebar } from "@/components/orbit/admin-sidebar";
import { AppTopbar } from "@/components/orbit/app-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOrbit } from "@/lib/orbit-context";
import { useInboxRealtime } from "@/hooks/use-inbox-realtime";

export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppLayout,
});

function WorkspaceOnboarding() {
  const { createWorkspace, profile } = useOrbit();
  const [name, setName] = useState(profile?.full_name ? `${profile.full_name}'s Workspace` : "My Workspace");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
            Start with a fresh workspace. No previous workspace ID or imported workspace data will be used.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="workspace-name">Workspace name</Label>
          <Input
            id="workspace-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ACI Motors"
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
      </form>
    </div>
  );
}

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
  if (!workspace) return <WorkspaceOnboarding />;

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
