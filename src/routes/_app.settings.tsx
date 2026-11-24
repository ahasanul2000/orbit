import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeleteMyAccount } from "@/features/users/hooks";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  Check,
  Palette,
  Plug,
  Plus,
  Shield,
  User,
  Users2,
} from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { orbit } from "@/integrations/orbit/client";
import { useOrbit } from "@/lib/orbit-context";
import { usePlanSnapshot } from "@/hooks/use-billing";

import { MetaIntegrationCard } from "@/components/orbit/meta-integration-card";
import { TikTokIntegrationCard } from "@/components/orbit/tiktok-integration-card";
import { WebChatIntegrationCard } from "@/components/orbit/webchat-integration-card";
import { YouTubeIntegrationCard } from "@/components/orbit/youtube-integration-card";
import { ChangePasswordCard } from "@/components/orbit/change-password-card";
import { BrandingSettingsCard } from "@/components/orbit/branding-settings-card";
import { CreateWorkspaceDialog } from "@/components/orbit/create-workspace-dialog";

export const Route = createFileRoute("/_app/settings")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    tab?: string;
    meta_selector?: string;
  } => ({
    tab: typeof search.tab === "string" ? search.tab : undefined,
    meta_selector: typeof search.meta_selector === "string" ? search.meta_selector : undefined,
  }),
  head: () => ({ meta: [{ title: "Settings — Orbit Chatbot" }] }),
  component: SettingsPage,
});

const OTHER_INTEGRATIONS = [
  { name: "Gmail", color: "bg-red-500" },
  { name: "Slack", color: "bg-indigo-500" },
  { name: "Stripe", color: "bg-violet-500" },
  { name: "Shopify", color: "bg-emerald-600" },
  { name: "HubSpot", color: "bg-orange-500" },
  { name: "Zapier", color: "bg-amber-500" },
];

function SettingsPage() {
  const search = Route.useSearch();
  const { profile, workspace, user, isOwner, roleTitle, canAccess, workspaces, primaryWorkspace, isPrimaryWorkspace, setWorkspace } = useOrbit();
  const { data: snapshot } = usePlanSnapshot();
  const [tab, setTab] = useState(search?.tab || "general");
  const [name, setName] = useState(profile?.full_name ?? "");
  const [wsName, setWsName] = useState(workspace?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const deleteMyAccount = useDeleteMyAccount();

  const effectiveBillingWs = primaryWorkspace || workspace;
  const isSubMode = effectiveBillingWs?.active_billing_mode === "subscription";
  const displayPlanName = isSubMode
    ? "Subscription License"
    : (snapshot?.plan_name || (effectiveBillingWs?.plan ? effectiveBillingWs.plan.charAt(0).toUpperCase() + effectiveBillingWs.plan.slice(1) : "Free"));
  const displayPlanBadge = isSubMode
    ? "Subscription"
    : (snapshot?.plan_code?.toUpperCase() || effectiveBillingWs?.plan?.toUpperCase() || "FREE");

  useEffect(() => {
    if (search?.tab) {
      // [ROLE-FIX · Ahasanul] integrations, for a helper without the permission
      if (
        !isOwner &&
        (search.tab === "workspace" ||
          search.tab === "branding" ||
          (search.tab === "integrations" && !canAccess("integrations")))
      ) {
        setTab("general");
      } else {
        setTab(search.tab);
      }
    }
  }, [search?.tab, isOwner, canAccess]);

  useEffect(() => {
    if (!isOwner && (tab === "workspace" || tab === "branding")) {
      setTab("general");
    }
  }, [isOwner, tab]);

  async function saveProfile() {
    if (!user) return;
    setSaving(true);
    const { error } = await orbit.from("profiles").update({ full_name: name }).eq("id", user.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Profile updated");
  }

  async function saveWorkspace() {
    if (!workspace) return;
    setSaving(true);
    const { error } = await orbit
      .from("workspaces")
      .update({ name: wsName })
      .eq("id", workspace.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Workspace updated");
  }

  return (
    <PageShell
      title="Settings"
      description="Manage your workspace, team, security and integrations."
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="general">
            <User className="mr-1.5 h-3.5 w-3.5" /> Profile
          </TabsTrigger>
          {isOwner && (
            <TabsTrigger value="workspace">
              <Users2 className="mr-1.5 h-3.5 w-3.5" /> Workspace
            </TabsTrigger>
          )}
          {isOwner && (
            <TabsTrigger value="branding">
              <Palette className="mr-1.5 h-3.5 w-3.5" /> Branding
            </TabsTrigger>
          )}
          <TabsTrigger value="notifications">
            <Bell className="mr-1.5 h-3.5 w-3.5" /> Notifications
          </TabsTrigger>
          <TabsTrigger value="security">
            <Shield className="mr-1.5 h-3.5 w-3.5" /> Security
          </TabsTrigger>
          {(isOwner || canAccess("integrations")) && (
            <TabsTrigger value="integrations">
              <Plug className="mr-1.5 h-3.5 w-3.5" /> Integrations
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="general" className="mt-4 space-y-6">
          <Card className="p-6 max-w-2xl space-y-4">
            <div>
              <h3 className="text-base font-semibold leading-none">Profile details</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Manage your public information and display name.
              </p>
            </div>
            <Separator />
            <div className="space-y-1.5">
              <Label>Full name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
              <p className="text-[11px] text-muted-foreground">Your account email address.</p>
            </div>
            <Button onClick={saveProfile} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </Card>
          {!isOwner && (
            <Card className="p-6 max-w-2xl border-destructive/30 bg-destructive/5 space-y-4">
              <div>
                <h3 className="text-base font-semibold leading-none text-destructive">Delete My Account</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Permanently delete your login account and access to this workspace.
                </p>
              </div>
              <div className="p-3 bg-background rounded-md text-xs text-muted-foreground space-y-1 border">
                <p className="font-semibold text-foreground">Safe Business Preservation Note:</p>
                <p>• Only your personal user login and access will be removed.</p>
                <p>• All previous messages, replies, comments, and posts created by you will remain safely preserved with this workspace.</p>
                <p>• Your email address will be released so you can register fresh or be re-invited in the future.</p>
              </div>
              <Button variant="destructive" size="sm" onClick={() => setDeleteAccountOpen(true)}>
                Delete My Account
              </Button>
            </Card>
          )}

        </TabsContent>

        {isOwner && (
          <TabsContent value="workspace" className="mt-4 space-y-5">
            <Card className="p-6 max-w-2xl space-y-5">
              <div className="space-y-1.5 pb-4 border-b">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                  Current Plan
                </Label>
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <span className="text-xl font-bold text-foreground">
                    {displayPlanName}
                  </span>
                  <Badge
                    variant={isSubMode ? "default" : "outline"}
                    className="text-[11px] uppercase tracking-wide font-semibold px-2 py-0.5"
                  >
                    {displayPlanBadge}
                  </Badge>
                  {!isPrimaryWorkspace && primaryWorkspace && (
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      Covered by {primaryWorkspace.name}
                    </Badge>
                  )}
                  {snapshot?.status && snapshot.status !== "active" && (
                    <Badge variant="destructive" className="text-[10px] capitalize">
                      {snapshot.status}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Workspace name</Label>
                <Input value={wsName} onChange={(e) => setWsName(e.target.value)} disabled={!isOwner} />
                {!isOwner && (
                  <p className="text-[11px] text-muted-foreground">Workspace settings can only be managed by the workspace owner.</p>
                )}
              </div>

              {isOwner && (
                <Button onClick={saveWorkspace} disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              )}
            </Card>

            <Card className="p-6 max-w-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Your Workspaces</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Manage or switch between all your workspaces. Each workspace has completely isolated operational data.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs shrink-0"
                  onClick={() => setCreateWorkspaceOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Workspace
                </Button>
              </div>

              <div className="divide-y rounded-lg border">
                {workspaces.map((ws) => {
                  const isCurrent = ws.id === workspace?.id;
                  const isPrimary = ws.id === primaryWorkspace?.id;
                  return (
                    <div key={ws.id} className="flex items-center justify-between p-3.5 text-sm">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary font-semibold text-xs">
                          {ws.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium truncate text-foreground">{ws.name}</span>
                            {isPrimary && (
                              <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                                Primary
                              </Badge>
                            )}
                            {isCurrent && (
                              <Badge variant="default" className="text-[10px] py-0 px-1.5">
                                Active
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            ID: <span className="font-mono text-[11px]">{ws.id.slice(0, 8)}...</span> · Plan: <span className="capitalize">{ws.plan}</span>
                          </p>
                        </div>
                      </div>
                      {isCurrent ? (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground font-medium">
                          <Check className="h-3.5 w-3.5 text-primary" /> Active
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-7"
                          onClick={() => setWorkspace(ws.id)}
                        >
                          Switch
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>

            <CreateWorkspaceDialog
              open={createWorkspaceOpen}
              onOpenChange={setCreateWorkspaceOpen}
            />
          </TabsContent>
        )}

        {isOwner && (
          <TabsContent value="branding" className="mt-4">
            <BrandingSettingsCard />
          </TabsContent>
        )}

        <TabsContent value="notifications" className="mt-4">
          <Card className="p-6 max-w-2xl divide-y">
            {[
              "Email: new messages",
              "Email: deal updates",
              "Push: task reminders",
              "Weekly digest",
            ].map((n) => (
              <div key={n} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div className="text-sm">{n}</div>
                <Switch defaultChecked />
              </div>
            ))}
          </Card>
        </TabsContent>

        <TabsContent value="security" className="mt-4 space-y-6">
          <ChangePasswordCard />
        </TabsContent>



        <TabsContent value="integrations" className="mt-4 space-y-6">
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Messaging channels
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <MetaIntegrationCard
                provider="whatsapp"
                autoOpen={search.meta_selector === "whatsapp"}
              />
              <MetaIntegrationCard
                provider="messenger"
                autoOpen={search.meta_selector === "messenger"}
              />
              <MetaIntegrationCard
                provider="instagram"
                autoOpen={search.meta_selector === "instagram"}
              />
              <TikTokIntegrationCard />
              <WebChatIntegrationCard />
              <YouTubeIntegrationCard />
            </div>
          </div>
          {/* Other integrations (hidden from UI temporarily) */}
          {false && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Other integrations
              </div>
              <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-4">
                {OTHER_INTEGRATIONS.map((i) => (
                  <Card key={i.name} className="p-5">
                    <div
                      className={"grid h-9 w-9 place-items-center rounded-lg text-white " + i.color}
                    >
                      <Plug className="h-4 w-4" />
                    </div>
                    <div className="mt-3 text-sm font-semibold">{i.name}</div>
                    <div className="text-xs text-muted-foreground">Coming soon</div>
                    <Button variant="outline" size="sm" className="mt-3 w-full" disabled>
                      Connect
                    </Button>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Helper User Self-Deletion Modal */}
      <Dialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete My Account</DialogTitle>
            <DialogDescription className="space-y-2 text-sm pt-2">
              <p>Are you sure you want to permanently delete your account?</p>
              <p className="text-xs text-muted-foreground">
                Your login will be removed immediately and your email will be released. All business records (messages, replies, and posts) created by you will be safely retained in the workspace.
              </p>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="del-pass">Confirm your password to proceed *</Label>
            <Input
              id="del-pass"
              type="password"
              placeholder="Enter current password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteAccountOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!deletePassword || deleteMyAccount.isPending}
              onClick={() => deleteMyAccount.mutate(deletePassword)}
            >
              {deleteMyAccount.isPending ? "Deleting..." : "Permanently Delete Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>

  );
}
