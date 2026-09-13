import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertCircle, Loader2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { OrbitLogo } from "@/components/orbit/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Reset password — Orbit Chatbot" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    // 1. Check if the URL hash or query contains error information from GoTrue
    if (typeof window !== "undefined") {
      const hash = window.location.hash.substring(1);
      const search = window.location.search.substring(1);
      const hashParams = new URLSearchParams(hash);
      const searchParams = new URLSearchParams(search);

      const errorDescription =
        hashParams.get("error_description") ||
        searchParams.get("error_description");

      if (errorDescription) {
        setErrorNotice(decodeURIComponent(errorDescription.replace(/\+/g, " ")));
        setChecking(false);
        return;
      }
    }

    // 2. Listen to auth state changes (e.g. PASSWORD_RECOVERY or SIGNED_IN)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        event === "PASSWORD_RECOVERY" ||
        (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION"))
      ) {
        setErrorNotice(null);
        setChecking(false);
      }
    });

    // 3. Check existing session with a short timer to allow client hash parser to finish
    const timer = setTimeout(async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        setErrorNotice(null);
      } else {
        const hash = typeof window !== "undefined" ? window.location.hash : "";
        if (!hash.includes("access_token") && !hash.includes("type=recovery")) {
          setErrorNotice("No active password reset session found. Please request a new link.");
        }
      }
      setChecking(false);
    }, 1000);

    return () => {
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      return toast.error("Password must be at least 8 characters long");
    }
    if (password !== confirm) {
      return toast.error("Passwords do not match");
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully!");
      navigate({ to: "/dashboard" });
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Verifying reset authorization…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center gap-2">
          <OrbitLogo size="md" />
        </div>

        {errorNotice ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Reset Link Expired or Invalid</p>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{errorNotice}</p>
              </div>
            </div>
            <Button asChild className="w-full">
              <Link to="/auth">Request a new reset link</Link>
            </Button>
            <div className="text-center">
              <Link to="/auth" className="text-xs text-muted-foreground hover:text-foreground">
                &larr; Back to sign in
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Set a new password</h2>
              <p className="mt-1 text-sm text-muted-foreground">Enter and confirm your new secure password.</p>
            </div>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <Label htmlFor="pw">New password</Label>
                <Input
                  id="pw"
                  type="password"
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <div>
                <Label htmlFor="pw2">Confirm password</Label>
                <Input
                  id="pw2"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Re-enter password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Updating password…" : "Update password"}
              </Button>
            </form>
            <div className="text-center">
              <Link to="/auth" className="text-xs text-muted-foreground hover:text-foreground">
                &larr; Back to sign in
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
