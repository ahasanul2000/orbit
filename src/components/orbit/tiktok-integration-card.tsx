import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Copy, Loader2, Plug, ShieldAlert, Trash2, Video, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { startTikTokOAuth } from "@/lib/tiktok-oauth.functions";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useOrbit } from "@/lib/orbit-context";
import {
  connectIntegration,
  disconnectIntegration,
  listIntegrations,
} from "@/lib/integrations.functions";

function getTikTokWebhookUrl(): string {
  if (typeof window === "undefined") return `/api/public/webhooks/tiktok`;
  return `${window.location.origin}/api/public/webhooks/tiktok`;
}

function getDisplayName(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const displayName = (metadata as Record<string, unknown>).display_name;
  return typeof displayName === "string" && displayName.length > 0 ? displayName : null;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="mt-1 flex items-center gap-2">
        <Input readOnly value={value} className="font-mono text-xs" />
        <Button
          size="icon"
          variant="outline"
          onClick={() => {
            navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

export function TikTokIntegrationCard() {
  const { workspace } = useOrbit();
  const qc = useQueryClient();
  const wid = workspace?.id;

  const listFn = useServerFn(listIntegrations);
  const connectFn = useServerFn(connectIntegration);
  const disconnectFn = useServerFn(disconnectIntegration);
  const startOAuthFn = useServerFn(startTikTokOAuth);

  const query = useQuery({
    queryKey: ["integrations", wid],
    queryFn: () => listFn({ data: { workspace_id: wid! } }),
    enabled: !!wid,
  });

  const row = (query.data ?? []).find((integration: any) => integration.provider === "tiktok");
  const isSuspended = row?.status === "suspended" || !!(row?.metadata as any)?.suspended_by_admin;
  const suspendReason = (row?.metadata as any)?.suspend_reason;
  const status = isSuspended ? "suspended" : (row?.status ?? "disconnected");

  const [open, setOpen] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [clientKey, setClientKey] = useState("");
  const [openId, setOpenId] = useState("");

  function clearCredentialInputs() {
    setAccessToken("");
    setClientSecret("");
    setClientKey("");
    setOpenId("");
  }

  const startOAuth = useMutation({
    mutationFn: async () => {
      const { url } = await startOAuthFn({
        data: {
          workspace_id: wid!,
          origin: window.location.origin,
          client_key: clientKey.trim() || undefined,
          client_secret: clientSecret.trim() || undefined,
        },
      });
      window.location.href = url;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!accessToken.trim()) throw new Error("TikTok Access Token is required for manual connection");
      return connectFn({
        data: {
          workspace_id: wid!,
          provider: "tiktok",
          credentials: {
            access_token: accessToken.trim(),
            client_secret: clientSecret.trim() || undefined,
            client_key: clientKey.trim() || undefined,
            open_id: openId.trim() || undefined,
          },
        },
      });
    },
    onSuccess: () => {
      toast.success("TikTok Business Account connected successfully");
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
      clearCredentialInputs();
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      return disconnectFn({
        data: { workspace_id: wid!, provider: "tiktok" },
      });
    },
    onSuccess: () => {
      toast.success("TikTok integration disconnected");
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-black text-white shadow-sm ring-1 ring-white/10">
          <Video className="h-4 w-4 text-cyan-400" />
        </div>
        {status === "suspended" && <Badge variant="outline" className="border-red-500/40 text-red-600 bg-red-500/10 whitespace-nowrap">Paused</Badge>}
        {status === "connected" && <Badge className="bg-emerald-500/15 text-emerald-600">Connected</Badge>}
        {status === "error" && <Badge variant="destructive">Error</Badge>}
        {status === "disconnected" && <Badge variant="secondary">Not connected</Badge>}
      </div>

      <div className="mt-3 text-sm font-semibold">TikTok DM</div>
      <div className="truncate text-xs text-muted-foreground">
        {status === "suspended"
          ? "Paused by platform administration"
          : status === "connected"
            ? getDisplayName(row?.metadata) ?? row?.external_account_id ?? "Live"
            : status === "error"
              ? row?.last_error ?? "Reconnect required"
              : "Business Account messages"}
      </div>

      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) clearCredentialInputs();
        }}
      >
        <SheetTrigger asChild>
          <Button variant={status === "connected" ? "outline" : "default"} size="sm" className="mt-3 w-full">
            <Plug className="mr-2 h-3.5 w-3.5" />
            {status === "connected" || status === "suspended" ? "Manage" : "Connect"}
          </Button>
        </SheetTrigger>

        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Video className="h-5 w-5 text-cyan-400" />
              TikTok DM Setup
            </SheetTitle>
            <SheetDescription>
              Connect your TikTok Business Account for automated direct messaging.
            </SheetDescription>
          </SheetHeader>

          {isSuspended && (
            <div className="mt-4 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-100">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                Channel Paused by Platform Administration
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                This TikTok account has been paused by the platform administrator for policy or security review{suspendReason ? `: "${suspendReason}"` : "."} All messaging activity is paused and disconnecting is disabled. Please contact our support team at{" "}
                <a
                  href="mailto:support@orbitchatbot.com"
                  className="font-semibold underline hover:text-foreground"
                >
                  support@orbitchatbot.com
                </a>{" "}
                to appeal.
              </p>
            </div>
          )}

          <div className="mt-6 space-y-6">
            {/* 1-Click Direct OAuth Button */}
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="mb-2 flex items-center gap-2">
                <Video className="h-4 w-4 text-cyan-400" />
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Recommended (1-Click OAuth)
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Connect directly with TikTok login — Orbit automatically verifies your TikTok Business Account and configures your tokens.
              </p>
              <Button
                className="mt-3 w-full bg-black text-white hover:bg-neutral-800"
                onClick={() => startOAuth.mutate()}
                disabled={startOAuth.isPending || !wid}
              >
                {startOAuth.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Video className="mr-2 h-4 w-4 text-cyan-400" />
                )}
                Continue with TikTok
              </Button>
            </div>

            {/* Safety Alert for Business Account Requirement */}
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4" />
                TikTok Business Account Requirement
              </div>
              <div className="mt-1 leading-relaxed">
                TikTok API policies require a <strong>TikTok Business Account</strong> for direct message chat automation. Personal and Creator accounts are not supported by the official API.
              </div>
            </div>

            {/* Regional Restriction Warning */}
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-400">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4" />
                Not Available in US, UK &amp; EU
              </div>
              <div className="mt-1 leading-relaxed">
                The <strong>TikTok Business Messaging API</strong> is currently <strong>not available</strong> for businesses or accounts registered in the{" "}
                <strong>United States, United Kingdom, European Union (EEA), or Switzerland</strong>. If your business is based in one of these regions, you cannot use this integration with the official API.
              </div>
            </div>

            {/* Optional Collapsible Manual Override & Webhook (Hidden by default for simplicity) */}
            <div className="pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-between text-xs text-muted-foreground hover:text-foreground h-8 px-2 border border-dashed"
                onClick={() => setShowManual((prev) => !prev)}
              >
                <span>{showManual ? "Hide Manual Credentials" : "Add Account with Manual Credentials"}</span>
                {showManual ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </Button>
            </div>

            {showManual && (
              <div className="space-y-4 animate-in fade-in-50 duration-200">
                <div className="space-y-3 rounded-lg border bg-card p-3 text-xs">
                  <div className="font-semibold text-foreground">App Credentials & Manual Override</div>
                  {status === "connected" && (
                    <p className="text-muted-foreground">
                      Saved credentials are hidden for security. Enter new values only when reconnecting or rotating credentials.
                    </p>
                  )}

                  <div>
                    <Label className="text-xs">Client Key (TikTok App Key / App ID)</Label>
                    <Input
                      placeholder="App Client Key / App ID"
                      value={clientKey}
                      onChange={(e) => setClientKey(e.target.value)}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">Client Secret (TikTok App Client Secret)</Label>
                    <Input
                      type="password"
                      placeholder="App Client Secret"
                      value={clientSecret}
                      onChange={(e) => setClientSecret(e.target.value)}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">TikTok Access Token (Pre-filled after 1-Click login or manual)</Label>
                    <Input
                      type="password"
                      placeholder="clt_..."
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <Label className="text-xs">TikTok Open ID / Business ID</Label>
                    <Input
                      placeholder="open_id or business_id"
                      value={openId}
                      onChange={(e) => setOpenId(e.target.value)}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>

                  <Button
                    variant="default"
                    size="sm"
                    disabled={saveMutation.isPending || isSuspended}
                    title={isSuspended ? "Modifying credentials is disabled because this channel is paused by administration." : undefined}
                    onClick={() => saveMutation.mutate()}
                    className="w-full mt-2"
                  >
                    {saveMutation.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                    Save & Test Credentials
                  </Button>
                </div>

                <div className="space-y-3 rounded-lg border bg-card p-3 text-xs">
                  <div className="font-semibold text-foreground">Webhook Configuration</div>
                  <CopyField label="Callback URL" value={getTikTokWebhookUrl()} />
                  <CopyField
                    label="Verify Token"
                    value={row?.webhook_verify_token ?? "Auto-generated after connecting"}
                  />
                </div>
              </div>
            )}
          </div>

          <SheetFooter className="mt-6 flex-col gap-2 sm:flex-row">
            {(status === "connected" || isSuspended) && (
              <Button
                variant="outline"
                className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
                disabled={disconnectMutation.isPending || isSuspended}
                title={isSuspended ? "Disconnect is disabled because this account is paused by platform administrators." : undefined}
                onClick={() => {
                  if (confirm("Are you sure you want to disconnect TikTok DM?")) {
                    disconnectMutation.mutate();
                  }
                }}
              >
                {disconnectMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                Disconnect
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
