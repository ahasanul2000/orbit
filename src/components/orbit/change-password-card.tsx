import { useState } from "react";
import { KeyRound, Eye, EyeOff, Loader2, CheckCircle2, XCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { orbit } from "@/integrations/orbit/client";
import { cn } from "@/lib/utils";

export interface ChangePasswordCardProps {
  className?: string;
  title?: string;
  description?: string;
}

export function ChangePasswordCard({
  className,
  title = "Change Password",
  description = "Ensure your account is protected with a strong, secure password.",
}: ChangePasswordCardProps = {}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasLength = newPassword.length >= 8;
  const isDifferent =
    newPassword.length > 0 && currentPassword.length > 0 && newPassword !== currentPassword;
  const isMatching = newPassword.length > 0 && newPassword === confirmPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPassword) {
      const msg = "Please enter your current password.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (!newPassword) {
      const msg = "Please enter a new password.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (newPassword.length < 8) {
      const msg = "New password must be at least 8 characters long.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (currentPassword === newPassword) {
      const msg = "New password cannot be the same as your current password.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = "New password and confirmation do not match.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    try {
      const { error } = await orbit.auth.changePassword({
        currentPassword,
        newPassword,
      });

      if (error) {
        setErrorMsg(error.message);
        toast.error(error.message);
      } else {
        toast.success("Password changed successfully!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setErrorMsg(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update password";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className={cn("p-6 max-w-2xl space-y-5", className)}>
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <KeyRound className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-semibold leading-none">{title}</h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="flex items-center gap-2 rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="current-password">Current Password</Label>
          <div className="relative">
            <Input
              id="current-password"
              type={showCurrent ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Enter current password"
              autoComplete="current-password"
              className="pr-10"
              disabled={saving}
            />
            <button
              type="button"
              onClick={() => setShowCurrent(!showCurrent)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label={showCurrent ? "Hide password" : "Show password"}
            >
              {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="new-password">New Password</Label>
          <div className="relative">
            <Input
              id="new-password"
              type={showNew ? "text" : "password"}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              className="pr-10"
              disabled={saving}
            />
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label={showNew ? "Hide password" : "Show password"}
            >
              {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirm-password">Confirm New Password</Label>
          <div className="relative">
            <Input
              id="confirm-password"
              type={showConfirm ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Re-enter new password"
              autoComplete="new-password"
              className="pr-10"
              disabled={saving}
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label={showConfirm ? "Hide password" : "Show password"}
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Live validation feedback */}
        {(newPassword.length > 0 || confirmPassword.length > 0) && (
          <div className="rounded-lg border bg-secondary/30 p-3 space-y-1.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              {hasLength ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <span className={hasLength ? "text-foreground font-medium" : ""}>
                At least 8 characters
              </span>
            </div>

            {currentPassword && (
              <div className="flex items-center gap-1.5">
                {isDifferent ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-amber-500" />
                )}
                <span className={isDifferent ? "text-foreground font-medium" : ""}>
                  Different from current password
                </span>
              </div>
            )}

            {confirmPassword.length > 0 && (
              <div className="flex items-center gap-1.5">
                {isMatching ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-destructive" />
                )}
                <span
                  className={
                    isMatching
                      ? "text-emerald-600 dark:text-emerald-400 font-medium"
                      : "text-destructive"
                  }
                >
                  {isMatching ? "Passwords match" : "Passwords do not match"}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="pt-2 flex items-center justify-between gap-4">
          <Button
            type="submit"
            disabled={
              saving ||
              !currentPassword ||
              !newPassword ||
              !confirmPassword ||
              newPassword !== confirmPassword ||
              newPassword.length < 8
            }
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Updating…
              </>
            ) : (
              <>
                <ShieldCheck className="mr-2 h-4 w-4" />
                Update password
              </>
            )}
          </Button>

          <a
            href="/reset-password"
            className="text-xs text-muted-foreground hover:text-primary underline underline-offset-2"
          >
            Forgot password?
          </a>
        </div>
      </form>
    </Card>
  );
}
