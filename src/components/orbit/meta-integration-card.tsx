import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  Facebook,
  Instagram,
  Loader2,
  MessageCircle,
  Plug,
  RefreshCw,
  Trash2,
  Unlink,
} from "lucide-react";
import {
  isMetaOAuthConfigured,
  startMetaOAuth,
  getDiscoveredMetaPages,
  connectSelectedMetaPage,
  disconnectFacebookUserAccount,
} from "@/lib/meta-oauth.functions";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useOrbit } from "@/lib/orbit-context";
import {
  disconnectIntegration,
  listIntegrations,
} from "@/lib/integrations.functions";

type Provider = "whatsapp" | "messenger" | "instagram";

const META: Record<
  Provider,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
    docs: Array<{ step: string; title?: string; body: string }>;
  }
> = {
  whatsapp: {
    label: "WhatsApp Business",
    icon: MessageCircle,
    color: "bg-emerald-500",
    docs: [
      {
        step: "1",
        title: "Prepare a Dedicated Phone Number",
        body: "You need a mobile or landline phone number capable of receiving SMS or voice calls. The number must NOT be currently active on standard personal WhatsApp. (If it is, delete the account in the WhatsApp mobile app first, or use a new/separate number).",
      },
      {
        step: "2",
        title: "Add & Verify Phone Number in Meta (If not added yet)",
        body: "If your WhatsApp number is not in Meta yet:\n• Open Meta Business Suite (business.facebook.com) → Settings → WhatsApp Accounts (or WhatsApp Manager).\n• Click 'Add Phone Number', select your country code, and enter your phone number.\n• Choose verification method (SMS or Phone Call), enter the 6-digit OTP code, and enter your official Business Display Name.\n• Make sure a payment method is attached to your Meta Business Manager if required by Meta for WhatsApp messaging.",
      },
      {
        step: "3",
        title: "Connect WhatsApp in Orbit with 1-Click Login",
        body: "Click 'Continue with Facebook' above. Log in with your Facebook account that has Admin access to your Meta Business Manager. In the Meta popup, select your Meta Business Account and choose the verified WhatsApp phone number.",
      },
      {
        step: "4",
        title: "Grant Permissions & Automatic Setup",
        body: "Grant permissions for 'Manage WhatsApp Business account' and 'Send & receive messages'. Orbit automatically verifies webhooks, securely encrypts access tokens, and activates the channel immediately.",
      },
      {
        step: "5",
        title: "Test Live Messaging in Orbit Inbox",
        body: "Send a test WhatsApp message from your personal phone to your WhatsApp Business number. The chat appears instantly in Orbit Inbox under WhatsApp, ready for automated AI agent replies or human live chat.",
      },
    ],
  },
  messenger: {
    label: "Facebook Messenger",
    icon: MessageCircle,
    color: "bg-blue-500",
    docs: [
      {
        step: "1",
        title: "Facebook Page Admin Access",
        body: "Ensure your personal Facebook profile has Admin, Task, or Full Control access to the Facebook Page you want to connect.",
      },
      {
        step: "2",
        title: "1-Click Connect with Facebook",
        body: "Click 'Continue with Facebook' above. In the Meta dialog, select the Facebook Page(s) you manage and grant permissions for messaging and page management.",
      },
      {
        step: "3",
        title: "Select Page & Auto-Sync",
        body: "Choose your Facebook Page from the dropdown list and click 'Connect'. Orbit will automatically subscribe to webhooks and sync incoming messages and post comments into Orbit Inbox.",
      },
    ],
  },
  instagram: {
    label: "Instagram Direct",
    icon: Instagram,
    color: "bg-fuchsia-500",
    docs: [
      {
        step: "1",
        title: "Switch to a Professional Account (Business or Creator)",
        body: "Personal Instagram accounts cannot receive API messages due to Meta platform rules.\n• In the Instagram mobile app: Go to Settings and privacy → Account type and tools → Switch to professional account.\n• Choose 'Business' (recommended for companies & stores) or 'Creator' (for influencers) and complete setup.",
      },
      {
        step: "2",
        title: "Enable 'Allow Access to Messages' in Instagram App (Critical)",
        body: "In the Instagram mobile app: Go to Settings and privacy → Messages and story replies → Message controls.\n• Scroll down to 'Connected tools' and turn ON the toggle for 'Allow access to messages'.\n• Important: If this toggle is OFF, Meta blocks Orbit from receiving incoming direct messages.",
      },
      {
        step: "3",
        title: "Link Instagram to your Facebook Page in Meta (If not linked yet)",
        body: "If your Instagram is not linked to a Facebook Page yet:\n• Open Meta Business Suite (business.facebook.com) or open your Facebook Page → Page Settings → Linked Accounts → Instagram.\n• Click 'Connect Account', enter your Instagram login credentials, and confirm.\n• Ensure 'Allow access to Instagram messages in Inbox' is enabled during connection.",
      },
      {
        step: "4",
        title: "Authorize with Facebook in Orbit",
        body: "Click 'Continue with Facebook' above. In the Meta dialog, select your linked Facebook Page AND your Instagram professional account. Make sure to check all permissions for messaging, comments, and page management.",
      },
      {
        step: "5",
        title: "Select Account & Start Live Automations",
        body: "Choose your Facebook Page / Instagram account from the dropdown list and click 'Connect'. Send a test DM or post comment to verify instant delivery in Orbit Inbox and automated AI responses.",
      },
    ],
  },
};

export function MetaIntegrationCard({
  provider,
  autoOpen = false,
}: {
  provider: Provider;
  autoOpen?: boolean;
}) {
  const { workspace } = useOrbit();
  const qc = useQueryClient();
  const meta = META[provider];
  const Icon = meta.icon;
  const wid = workspace?.id;

  const listFn = useServerFn(listIntegrations);
  const disconnectFn = useServerFn(disconnectIntegration);
  const startOAuthFn = useServerFn(startMetaOAuth);
  const oauthConfigFn = useServerFn(isMetaOAuthConfigured);
  const getDiscoveredPagesFn = useServerFn(getDiscoveredMetaPages);
  const connectSelectedPageFn = useServerFn(connectSelectedMetaPage);
  const disconnectFacebookFn = useServerFn(disconnectFacebookUserAccount);

  const oauthCfg = useQuery({
    queryKey: ["meta-oauth-configured"],
    queryFn: () => oauthConfigFn(),
    staleTime: 0,
  });
  const oauthAvailable = oauthCfg.data?.configured === true;

  const startOAuth = useMutation({
    mutationFn: async () => {
      const { url } = await startOAuthFn({
        data: { workspace_id: wid!, provider, origin: window.location.origin },
      });
      window.location.href = url;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const query = useQuery({
    queryKey: ["integrations", wid],
    queryFn: () => listFn({ data: { workspace_id: wid! } }),
    enabled: !!wid,
  });

  const discoveredQuery = useQuery({
    queryKey: ["meta-discovered-pages", wid, provider],
    queryFn: () => getDiscoveredPagesFn({ data: { workspace_id: wid!, provider } }),
    enabled: !!wid,
    staleTime: 1000 * 30,
  });

  const connectedRows = (query.data ?? []).filter(
    (r: any) => r.provider === provider && (r.status === "connected" || r.status === "suspended"),
  );
  const activeCount = connectedRows.filter(
    (r: any) => r.status === "connected" && !r.metadata?.suspended_by_admin,
  ).length;
  const suspendedCount = connectedRows.filter(
    (r: any) => r.status === "suspended" || !!r.metadata?.suspended_by_admin,
  ).length;
  const count = connectedRows.length;
  const isConnected = count > 0;

  const pages = discoveredQuery.data?.pages ?? [];
  const isFacebookConnected = discoveredQuery.data?.connected === true;
  const facebookUserName = discoveredQuery.data?.userName ?? "Facebook User";
  const discoveryError = (discoveredQuery.data as any)?.error as string | undefined;

  const [open, setOpen] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [selectedPageId, setSelectedPageId] = useState<string>("");

  useEffect(() => {
    if (autoOpen) {
      setOpen(true);
    }
  }, [autoOpen]);

  useEffect(() => {
    if (pages.length > 0) {
      if (!selectedPageId || !pages.some((p) => p.id === selectedPageId)) {
        const firstAvailable = pages.find((p) => !p.isConnected && !p.isClaimedByOther);
        setSelectedPageId(firstAvailable ? firstAvailable.id : pages[0].id);
      }
    }
  }, [pages, selectedPageId]);

  const selectedPage = pages.find((p) => p.id === selectedPageId);

  const connectPageMutation = useMutation({
    mutationFn: async (pageId: string) => {
      return connectSelectedPageFn({
        data: { workspace_id: wid!, provider, page_id: pageId },
      });
    },
    onSuccess: (res) => {
      toast.success(`Connected "${res.name}" successfully!`);
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
      qc.invalidateQueries({ queryKey: ["meta-discovered-pages", wid, provider] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const unlinkFbMutation = useMutation({
    mutationFn: async () => {
      return disconnectFacebookFn({ data: { workspace_id: wid! } });
    },
    onSuccess: () => {
      toast.success("Facebook account unlinked");
      qc.invalidateQueries({ queryKey: ["meta-discovered-pages", wid, provider] });
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const disconnectAccount = async (id: string, name?: string) => {
    const target = connectedRows.find((r: any) => r.id === id);
    if (target?.status === "suspended" || (target?.metadata as any)?.suspended_by_admin) {
      toast.error("This channel is suspended by platform administration and cannot be disconnected. Please contact support.");
      return;
    }
    setDisconnectingId(id);
    try {
      await disconnectFn({ data: { workspace_id: wid!, provider, integration_id: id } });
      toast.success(`${name || meta.label} disconnected`);
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
      qc.invalidateQueries({ queryKey: ["meta-discovered-pages", wid, provider] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to disconnect account");
    } finally {
      setDisconnectingId(null);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className={"grid h-9 w-9 place-items-center rounded-lg text-white " + meta.color}>
          <Icon className="h-4 w-4" />
        </div>
        {count > 1 ? (
          <Badge className="bg-emerald-500/15 text-emerald-600">{count} connected</Badge>
        ) : count === 1 ? (
          <Badge className="bg-emerald-500/15 text-emerald-600">Connected</Badge>
        ) : (
          <Badge variant="secondary">Not connected</Badge>
        )}
      </div>
      <div className="mt-3 text-sm font-semibold">{meta.label}</div>
      <div className="text-xs text-muted-foreground truncate">
        {count > 1
          ? `${count} active accounts connected`
          : count === 1
          ? (connectedRows[0]?.metadata as any)?.display_name ?? connectedRows[0]?.external_account_id ?? "Live"
          : "Two-way messaging via Meta Graph API"}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant={isConnected ? "outline" : "default"} size="sm" className="mt-3 w-full">
            <Plug className="mr-2 h-3.5 w-3.5" />
            {count > 1 ? `Manage (${count})` : count === 1 ? "Manage" : "Connect"}
          </Button>
        </SheetTrigger>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{meta.label}</SheetTitle>
            <SheetDescription>Meta Graph API v21.0 — connect multiple pages or numbers.</SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-6">
            {/* Meta OAuth / Page Selector Section */}
            {isFacebookConnected ? (
              <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Facebook className="h-4 w-4 text-blue-600" />
                    <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                      Facebook Account
                    </span>
                  </div>
                  <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-500/30 bg-emerald-500/10">
                    Active
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background/60 p-2.5 border">
                  <div className="text-xs">
                    <div className="text-[10px] text-muted-foreground uppercase font-medium">Linked Profile</div>
                    <div className="font-semibold text-foreground">{facebookUserName}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => startOAuth.mutate()}
                      disabled={startOAuth.isPending}
                      title="Re-login to Facebook to grant access to more pages or WhatsApp accounts"
                    >
                      {startOAuth.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <RefreshCw className="h-3 w-3 mr-1" />
                      )}
                      Re-authorize
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-destructive hover:bg-destructive/10"
                      onClick={() => unlinkFbMutation.mutate()}
                      disabled={unlinkFbMutation.isPending}
                      title="Disconnect this Facebook profile"
                    >
                      {unlinkFbMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <Unlink className="h-3 w-3 mr-1" />
                      )}
                      Unlink
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium">
                      {provider === "whatsapp"
                        ? "Select WhatsApp Phone Number to Connect"
                        : provider === "instagram"
                        ? "Select Instagram / Facebook Page"
                        : "Select Facebook Page to Connect"}
                    </Label>
                    <button
                      type="button"
                      onClick={() => qc.invalidateQueries({ queryKey: ["meta-discovered-pages", wid, provider] })}
                      className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                      disabled={discoveredQuery.isFetching}
                    >
                      <RefreshCw className={`h-2.5 w-2.5 ${discoveredQuery.isFetching ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                  </div>

                  {discoveredQuery.isLoading ? (
                    <div className="flex items-center justify-center py-4 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                      {provider === "whatsapp" ? "Fetching your WhatsApp numbers..." : "Fetching your managed pages..."}
                    </div>
                  ) : pages.length === 0 ? (
                    <div className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground space-y-1">
                      {discoveryError ? (
                        <>
                          <p className="text-amber-600 dark:text-amber-400 font-medium">{discoveryError}</p>
                          <p className="text-[11px]">
                            Click <strong>Re-authorize</strong> above to reconnect your Facebook account.
                          </p>
                        </>
                      ) : (
                        <>
                          <p>
                            {provider === "whatsapp"
                              ? "No WhatsApp Business numbers found for this Facebook account."
                              : "No managed pages found for this Facebook account."}
                          </p>
                          <p className="text-[11px]">
                            Click <strong>Re-authorize</strong> above and make sure you select your WhatsApp accounts or pages in the Facebook popup.
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Select
                        value={selectedPageId || undefined}
                        onValueChange={(val) => setSelectedPageId(val)}
                      >
                        <SelectTrigger className="w-full h-auto min-h-9 py-2 text-xs text-left whitespace-normal [&>span]:line-clamp-2 [&>span]:whitespace-normal [&>span]:break-words">
                          <SelectValue placeholder={provider === "whatsapp" ? "Select a WhatsApp number..." : "Select a page..."} />
                        </SelectTrigger>
                        <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[var(--radix-select-trigger-width)]">
                          {pages.map((p) => {
                            const extra = [
                              p.category ? p.category : null,
                              provider === "instagram" && p.ig_username ? `@${p.ig_username}` : null,
                              p.isConnected ? "✓ (Already Connected)" : null,
                              p.isClaimedByOther ? "⚠️ (Connected in another Orbit account)" : null,
                            ]
                              .filter(Boolean)
                              .join(" • ");

                            return (
                              <SelectItem
                                key={p.id}
                                value={p.id}
                                className="cursor-pointer py-2 pr-7 text-xs items-start"
                              >
                                <div className="flex flex-col gap-0.5 text-left break-words whitespace-normal w-full overflow-hidden">
                                  <span className={`font-medium leading-snug break-words ${p.isClaimedByOther ? "text-muted-foreground" : "text-foreground"}`}>
                                    {p.name}
                                  </span>
                                  {extra ? (
                                    <span className={`text-[11px] leading-tight break-words ${p.isClaimedByOther ? "text-amber-600 dark:text-amber-400 font-medium" : "text-muted-foreground"}`}>
                                      {extra}
                                    </span>
                                  ) : null}
                                </div>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>

                      {selectedPage && (
                        <div className="space-y-1.5 text-[11px] px-0.5">
                          <div className="flex items-center justify-between text-muted-foreground">
                            <div>
                              {provider === "whatsapp" ? "Phone Number ID: " : "Page ID: "}
                              <span className="font-mono">{selectedPage.id}</span>
                            </div>
                            {provider === "instagram" &&
                              (selectedPage.ig_business_id ? (
                                <span className="text-emerald-600 font-medium">
                                  IG: @{selectedPage.ig_username || selectedPage.ig_business_id}
                                </span>
                              ) : (
                                <span className="text-amber-600 font-medium">No Instagram linked to this page</span>
                              ))}
                          </div>
                          {/* [CLAIMED-PAGE · Ahasanul] Red, so it isn't missed */}
                          {selectedPage.isClaimedByOther && (
                            <div className="rounded-md border border-red-500/40 bg-red-500/10 p-2 text-red-700 dark:text-red-300">
                              ⚠️ This {provider === "whatsapp" ? "WhatsApp number" : provider === "instagram" ? "Instagram account" : "Facebook Page"} is already connected to another Orbit account. To move it here, please disconnect it from that account first.
                              {/* [CLAIMED-PAGE · Ahasanul] Which workspace (plus owner email for the Super Admin) */}
                              {selectedPage.claimedBy && (
                                <div className="mt-1 font-medium">Connected to: {selectedPage.claimedBy}</div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <Button
                        size="sm"
                        className="w-full mt-2 bg-blue-600 hover:bg-blue-700 text-white"
                        disabled={
                          connectPageMutation.isPending ||
                          !selectedPageId ||
                          selectedPage?.isConnected ||
                          selectedPage?.isClaimedByOther ||
                          (provider === "instagram" && !selectedPage?.ig_business_id)
                        }
                        onClick={() => connectPageMutation.mutate(selectedPageId)}
                      >
                        {connectPageMutation.isPending ? (
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plug className="mr-2 h-3.5 w-3.5" />
                        )}
                        {selectedPage?.isConnected
                          ? (provider === "whatsapp" ? "Number Already Connected" : "Page Already Connected")
                          : selectedPage?.isClaimedByOther
                          ? "Connected in Another Orbit Account"
                          : provider === "instagram" && !selectedPage?.ig_business_id
                          ? "No Instagram Linked"
                          : `Connect "${selectedPage?.name || (provider === "whatsapp" ? "Selected Number" : "Selected Page")}"`}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <Facebook className="h-4 w-4 text-blue-600" />
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Recommended
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {provider === "whatsapp"
                    ? "Connect with Facebook to link your WhatsApp Business accounts directly to Orbit."
                    : "Connect with Facebook to choose and link any of your Facebook Pages or Instagram accounts directly to Orbit."}
                </p>
                <Button
                  className="mt-2 w-full bg-blue-600 text-white hover:bg-blue-700"
                  onClick={() => startOAuth.mutate()}
                  disabled={startOAuth.isPending || !oauthAvailable || !wid}
                >
                  {startOAuth.isPending ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Facebook className="mr-2 h-3.5 w-3.5" />
                  )}
                  Continue with Facebook
                </Button>
                <p className="text-[10px] text-muted-foreground">
                  * Tip: Click <strong>"Edit Settings"</strong> in Facebook login to check all pages and accounts you want to manage.
                </p>
                {!oauthAvailable && (
                  <p className="mt-1 text-[11px] text-amber-600">
                    Platform admin has not configured the Meta App ID and Secret yet. Please contact your platform administrator.
                  </p>
                )}
              </div>
            )}

            {/* Connected Accounts List */}
            <div className="rounded-lg border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Connected Accounts ({count})
                </div>
                <div className="flex items-center gap-1.5">
                  {activeCount > 0 && (
                    <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-500/30 bg-emerald-500/10">
                      {activeCount} Active
                    </Badge>
                  )}
                  {suspendedCount > 0 && (
                    <Badge variant="outline" className="text-[10px] text-red-600 border-red-500/30 bg-red-500/10 whitespace-nowrap">
                      {suspendedCount} Paused
                    </Badge>
                  )}
                </div>
              </div>

              {count === 0 ? (
                <div className="rounded-md border border-dashed py-6 px-4 text-center text-xs text-muted-foreground">
                  No accounts connected yet. Connect using Facebook above or enter credentials to save.
                </div>
              ) : (
                <div className="divide-y rounded-md border">
                  {connectedRows.map((acct: any) => {
                    const acctName =
                      (acct.metadata as any)?.display_name ||
                      (provider === "whatsapp" ? "WhatsApp Number" : "Facebook Page");
                    const extId = acct.external_account_id;
                    const isDeleting = disconnectingId === acct.id;
                    const isSuspended = acct.status === "suspended" || !!(acct.metadata as any)?.suspended_by_admin;
                    const suspendReason = (acct.metadata as any)?.suspend_reason;

                    return (
                      <div
                        key={acct.id}
                        className={cn(
                          "p-3 transition",
                          isSuspended ? "bg-amber-500/[0.04] border-l-2 border-l-amber-500" : "hover:bg-muted/30",
                        )}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={
                                "grid h-8 w-8 shrink-0 place-items-center rounded-md text-white " +
                                meta.color
                              }
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-semibold text-foreground">
                                  {acctName}
                                </span>
                                {isSuspended ? (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-red-500/40 text-red-600 bg-red-500/10 font-medium whitespace-nowrap shrink-0">
                                    Paused
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-emerald-500/40 text-emerald-600 bg-emerald-500/10 font-medium whitespace-nowrap shrink-0">
                                    Active
                                  </Badge>
                                )}
                              </div>
                              {extId && (
                                <div className="truncate font-mono text-[10px] text-muted-foreground">
                                  ID: {extId}
                                </div>
                              )}
                            </div>
                          </div>

                          <Button
                            variant="ghost"
                            size="sm"
                            className={cn(
                              "h-8 shrink-0",
                              isSuspended
                                ? "text-muted-foreground/50 cursor-not-allowed opacity-60"
                                : "text-destructive hover:bg-destructive/10 hover:text-destructive",
                            )}
                            disabled={isDeleting || isSuspended}
                            title={isSuspended ? "Disconnect is disabled because this channel is paused by platform administrators." : undefined}
                            onClick={() => disconnectAccount(acct.id, acctName)}
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Disconnect
                          </Button>
                        </div>

                        {isSuspended && (
                          <div className="mt-2.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                            <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-100">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              Channel Paused by Platform Administration
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                              This channel connection has been paused by the platform administrator for policy or security compliance{suspendReason ? `: "${suspendReason}"` : "."} All activity (inbox messages, comments, automation) is paused, and disconnecting this account is locked. If you need assistance or wish to appeal, please contact our support team at{" "}
                              <a
                                href="mailto:support@orbitchatbot.com"
                                className="font-semibold underline hover:text-foreground"
                              >
                                support@orbitchatbot.com
                              </a>.
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Separator />

            {/* Setup Guide */}
            <div>
              <div className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Setup guide</div>
              <ol className="space-y-3">
                {meta.docs.map((d) => (
                  <li key={d.step} className="flex gap-2.5 text-xs">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                      {d.step}
                    </span>
                    <div className="space-y-1 min-w-0">
                      {d.title && <div className="font-semibold text-foreground text-xs">{d.title}</div>}
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-line text-[11px]">{d.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
