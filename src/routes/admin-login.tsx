import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

import { orbit } from "@/integrations/orbit/client";
import { useOrbit } from "@/lib/orbit-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlatformRole } from "@/hooks/use-admin";

export const Route = createFileRoute("/admin-login")({
  head: () => ({
    meta: [
      { title: "Owner sign in — Orbit Chatbot" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const { session, loading, workspacesLoaded } = useOrbit();
  const platformRole = usePlatformRole(!!session);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading || (!!session && (!workspacesLoaded || platformRole.isLoading))) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  if (session && platformRole.data) {
    return <Navigate to="/admin" search={{ section: "overview" }} replace />;
  }
  if (session) return <Navigate to="/dashboard" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await orbit.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-12 text-slate-100">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-primary via-indigo-500 to-fuchsia-500 shadow-lg shadow-primary/30 ring-1 ring-white/10">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Owner sign in</h1>
            <p className="mt-1 text-sm text-slate-400">
              Restricted access — platform operators only.
            </p>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-6 backdrop-blur"
        >
          <div>
            <Label htmlFor="ao-email" className="text-slate-200">Email</Label>
            <Input
              id="ao-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="bg-slate-900/60 border-white/10 text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div>
            <Label htmlFor="ao-password" className="text-slate-200">Password</Label>
            <Input
              id="ao-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="bg-slate-900/60 border-white/10 text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Signing in…" : "Continue to Command Center"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          This page is not for regular users.
        </p>
      </div>
    </div>
  );
}
