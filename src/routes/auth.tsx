import { createFileRoute, Navigate, Link } from "@tanstack/react-router";
import { useRef, useState, useEffect, type FormEvent } from "react";
import { toast } from "sonner";

import { orbit } from "@/integrations/orbit/client";
import { useOrbit } from "@/lib/orbit-context";
import { OrbitLogo } from "@/components/orbit/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePlatformRole } from "@/hooks/use-admin";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Orbit Chatbot" },
      { name: "description", content: "Sign in or create your Orbit Chatbot workspace." },
    ],
  }),
  component: AuthPage,
});

function getErrorMessage(error: any, fallback: string): string {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  if (typeof error.message === "string" && error.message.trim().length > 0) return error.message;
  if (typeof error.error_description === "string" && error.error_description.trim().length > 0)
    return error.error_description;
  if (typeof error.msg === "string" && error.msg.trim().length > 0) return error.msg;
  return fallback;
}

function isEmailRateLimitError(error: any) {
  if (!error) return false;
  return (
    error.status === 429 ||
    error.code === "over_email_send_rate_limit" ||
    (typeof error.message === "string" && /email rate limit|rate limit.*email/i.test(error.message))
  );
}

const SUPER_ADMIN_EMAILS = [
  "orbitacimotors@gmail.com",
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPER_ADMIN_EMAIL || "",
].filter(Boolean);

function isSuperAdminEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean) return false;

  return SUPER_ADMIN_EMAILS.some((adminEmail) => {
    const target = adminEmail.trim().toLowerCase();
    // When ~85-90% or more of the super admin email is typed (e.g. 20-21 characters for orbitacimotors@gmail.com)
    const threshold = Math.floor(target.length * 0.85);
    if (clean.length >= threshold && target.startsWith(clean)) {
      return true;
    }
    if (clean === target || clean.startsWith(target)) {
      return true;
    }
    return false;
  });
}

function AuthPage() {
  const { session, loading, workspacesLoaded } = useOrbit();
  const platformRole = usePlatformRole(!!session);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get("verified") === "true") {
        toast.success("Email verified successfully! You can now sign in.");
      }
      const err = searchParams.get("error");
      if (err) {
        toast.error(decodeURIComponent(err));
      }
    }
  }, []);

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

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-background lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-sidebar text-sidebar-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="flex items-center gap-2">
          <Link to="/" className="cursor-pointer transition-opacity hover:opacity-90" title="Go to Orbit Home">
            <OrbitLogo size="lg" variant="light" />
          </Link>
        </div>
        <div className="max-w-lg space-y-6">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Next-Gen AI Business Communication Platform.
          </h1>
          <p className="text-base text-sidebar-foreground/70">
            Unify inbox, contacts, AI employees, automation and analytics — one workspace, one
            brain, zero glue code.
          </p>
          <div className="grid gap-3 text-sm text-sidebar-foreground/70">
            {[
              "Omnichannel inbox with AI reply",
              "Contacts with tagging & lead scoring",
              "AI agents trained on your knowledge",
              "Visual automation & campaigns",
            ].map((f) => (
              <div key={f} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" /> {f}
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-sidebar-foreground/50">
          © {new Date().getFullYear()} Orbit Chatbot
        </p>
      </div>

      <div className="flex flex-col items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <Link to="/" className="cursor-pointer transition-opacity hover:opacity-90" title="Go to Orbit Home">
              <OrbitLogo size="lg" />
            </Link>
          </div>
          {mode === "forgot" ? (
            <ForgotForm onBack={() => setMode("signin")} />
          ) : (
            <Tabs value={mode} onValueChange={(v) => setMode(v as "signin" | "signup")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Create account</TabsTrigger>
              </TabsList>
              <TabsContent value="signin" className="mt-6">
                <SignInForm onForgot={() => setMode("forgot")} />
              </TabsContent>
              <TabsContent value="signup" className="mt-6">
                <SignUpForm />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}

function GoogleButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { error } = await orbit.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth`,
          },
        });
        if (error) {
          toast.error("Google sign-in failed: " + (error as any)?.message);
          setBusy(false);
        }
      }}
    >
      <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"
        />
      </svg>
      Continue with Google
    </Button>
  );
}

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [magicSent, setMagicSent] = useState(false);
  const [authMethod, setAuthMethod] = useState<"password" | "magic">("password");

  const isRestrictedAdmin = isSuperAdminEmail(email);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isRestrictedAdmin) return;
    setBusy(true);
    if (authMethod === "magic") {
      const { error } = await orbit.auth.signInWithOtp({ email: email.trim().toLowerCase() });
      setBusy(false);
      if (error) {
        toast.error(getErrorMessage(error, "Failed to send login link"));
      } else {
        setMagicSent(true);
        toast.success("Sign-in link sent to " + email);
      }
    } else {
      const { error } = await orbit.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      setBusy(false);
      if (error) toast.error(getErrorMessage(error, "Invalid email or password"));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
        <p className="mt-1 text-sm text-muted-foreground">Sign in to your workspace.</p>
      </div>
      <GoogleButton />
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">or</span>
        </div>
      </div>
      {magicSent ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-6 text-center space-y-2">
          <p className="font-semibold text-foreground">Check your email</p>
          <p className="text-xs text-muted-foreground">
            We sent a secure sign-in link to{" "}
            <span className="font-medium text-foreground">{email}</span> from{" "}
            <code>support@orbitchatbot.com</code>.
          </p>
          <p className="text-xs text-muted-foreground pt-2">
            Click the link in your email to sign in instantly.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2 text-xs"
            onClick={() => setMagicSent(false)}
          >
            ← Back to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="name@company.com"
            />
          </div>
          {authMethod === "password" ? (
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  onClick={onForgot}
                  className="text-xs text-primary hover:underline"
                >
                  Forgot?
                </button>
              </div>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy || isRestrictedAdmin}>
            {busy
              ? "Please wait…"
              : authMethod === "magic"
                ? "Send sign-in link to email"
                : "Sign in"}
          </Button>
          <div className="text-center">
            {authMethod === "password" ? (
              <button
                type="button"
                onClick={() => setAuthMethod("magic")}
                className="text-xs text-muted-foreground hover:text-primary transition-colors"
              >
                Sign in with email link (Magic Link) instead
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthMethod("password")}
                className="text-xs text-muted-foreground hover:text-primary transition-colors"
              >
                Sign in with password instead
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function SignUpForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const submitting = useRef(false);

  const isRestrictedAdmin = isSuperAdminEmail(email);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isRestrictedAdmin) return;
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    const { data, error } = await orbit.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: name },
      },
    });
    if (error) {
      submitting.current = false;
      setBusy(false);
      toast.error(
        isEmailRateLimitError(error)
          ? "Too many verification emails were requested. Please wait before trying again, or continue with Google."
          : getErrorMessage(error, "Failed to create account"),
      );
      return;
    }
    // Auth only returns a session here when email confirmation is disabled.
    // When confirmation is enabled, the user must verify their email before signing in.
    if (!data.session) {
      setConfirmationEmail(email);
      submitting.current = false;
      setBusy(false);
      return;
    }
    toast.success("Welcome to Orbit — your 14-day trial is active");
    submitting.current = false;
    setBusy(false);
  }

  if (confirmationEmail) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Check your email</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">{confirmationEmail}</span>. Open the link
            to activate your account and continue to Orbit.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">
            Already created this account with Google?
          </span>{" "}
          No verification email will be sent for an existing Google account. Use Google to sign in
          instead.
        </div>
        <GoogleButton />
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => setConfirmationEmail(null)}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Create your workspace</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Start your 14-day free trial — no credit card required.
        </p>
      </div>
      <GoogleButton />
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">or</span>
        </div>
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="name">Full name</Label>
          <Input
            id="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
          />
        </div>
        <div>
          <Label htmlFor="s-email">Work email</Label>
          <Input
            id="s-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>
        <div>
          <Label htmlFor="s-password">Password</Label>
          <Input
            id="s-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">Minimum 8 characters.</p>
        </div>
        <Button type="submit" className="w-full" disabled={busy || isRestrictedAdmin}>
          {busy ? "Creating…" : "Create account"}
        </Button>
      </form>
    </div>
  );
}

function ForgotForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const isRestrictedAdmin = isSuperAdminEmail(email);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isRestrictedAdmin) return;
    setBusy(true);
    const { error } = await orbit.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) toast.error(getErrorMessage(error, "Failed to send reset link"));
    else setSent(true);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Reset your password</h2>
        <p className="mt-1 text-sm text-muted-foreground">We'll send you a secure reset link.</p>
      </div>
      {sent ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center text-sm">
          Check <span className="font-medium">{email}</span> for the reset link.
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="f-email">Email</Label>
            <Input
              id="f-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy || isRestrictedAdmin}>
            {busy ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
      <button type="button" onClick={onBack} className="text-sm text-primary hover:underline">
        ← Back to sign in
      </button>
    </div>
  );
}
