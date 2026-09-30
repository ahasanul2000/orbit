import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  Copy,
  CreditCard,
  Key,
  Mail,
  Palette,
  Plug,
  Shield,
  User,
  Users2,
} from "lucide-react";
import { EmailDomainCard } from "@/components/orbit/email-domain-card";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { orbit } from "@/integrations/orbit/client";
import { useOrbit } from "@/lib/orbit-context";

import { MetaIntegrationCard } from "@/components/orbit/meta-integration-card";
import { TikTokIntegrationCard } from "@/components/orbit/tiktok-integration-card";
import { WebChatIntegrationCard } from "@/components/orbit/webchat-integration-card";
import { ChangePasswordCard } from "@/components/orbit/change-password-card";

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
  const { profile, workspace, user } = useOrbit();
  const [tab, setTab] = useState(search?.tab || "general");
  const [name, setName] = useState(profile?.full_name ?? "");
  const [wsName, setWsName] = useState(workspace?.name ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (search?.tab) {
      setTab(search.tab);
    }
  }, [search?.tab]);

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
          <TabsTrigger value="workspace">
            <Users2 className="mr-1.5 h-3.5 w-3.5" /> Workspace
          </TabsTrigger>
          <TabsTrigger value="email">
            <Mail className="mr-1.5 h-3.5 w-3.5" /> Email
          </TabsTrigger>
          <TabsTrigger value="branding">
            <Palette className="mr-1.5 h-3.5 w-3.5" /> Branding
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell className="mr-1.5 h-3.5 w-3.5" /> Notifications
          </TabsTrigger>
          <TabsTrigger value="security">
            <Shield className="mr-1.5 h-3.5 w-3.5" /> Security
          </TabsTrigger>
          <TabsTrigger value="api">
            <Key className="mr-1.5 h-3.5 w-3.5" /> API
          </TabsTrigger>
          <TabsTrigger value="billing">
            <CreditCard className="mr-1.5 h-3.5 w-3.5" /> Billing
          </TabsTrigger>
          <TabsTrigger value="integrations">
            <Plug className="mr-1.5 h-3.5 w-3.5" /> Integrations
          </TabsTrigger>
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

          <ChangePasswordCard />
        </TabsContent>

        <TabsContent value="workspace" className="mt-4">
          <Card className="p-6 max-w-2xl space-y-4">
            <div>
              <Label>Workspace name</Label>
              <Input value={wsName} onChange={(e) => setWsName(e.target.value)} />
            </div>
            <div>
              <Label>Workspace slug</Label>
              <Input value={workspace?.slug ?? ""} disabled />
            </div>
            <div>
              <Label>Plan</Label>
              <div className="mt-1 flex items-center gap-2">
                <Badge>{workspace?.plan?.toUpperCase()}</Badge>
                <a href="/billing" className="text-xs text-primary hover:underline">
                  Upgrade →
                </a>
              </div>
            </div>
            <Button onClick={saveWorkspace} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </Card>
        </TabsContent>

        <TabsContent value="email" className="mt-4">
          <EmailDomainCard />
        </TabsContent>

        <TabsContent value="branding" className="mt-4">
          <Card className="p-6 max-w-2xl space-y-4">
            <div>
              <Label>Logo</Label>
              <div className="mt-2 flex items-center gap-3">
                <div className="grid h-14 w-14 place-items-center rounded-xl border bg-gradient-to-br from-primary to-primary/70 text-lg font-semibold text-primary-foreground">
                  {workspace?.name?.[0]?.toUpperCase()}
                </div>
                <Button variant="outline">Upload</Button>
              </div>
            </div>
            <div>
              <Label>Brand color</Label>
              <div className="mt-2 flex gap-2">
                {["#4F46E5", "#7C3AED", "#0EA5E9", "#059669", "#EF4444", "#F59E0B"].map((c) => (
                  <button
                    key={c}
                    style={{ backgroundColor: c }}
                    className="h-8 w-8 rounded-full ring-2 ring-transparent hover:ring-foreground"
                  />
                ))}
              </div>
            </div>
            <div>
              <Label>Custom domain</Label>
              <Input placeholder="app.yourcompany.com" />
            </div>
          </Card>
        </TabsContent>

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

          <Card className="p-6 max-w-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">Two-factor authentication</div>
                <div className="text-xs text-muted-foreground">
                  Require an authenticator app on sign-in.
                </div>
              </div>
              <Switch />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">Single sign-on (SAML)</div>
                <div className="text-xs text-muted-foreground">Available on Enterprise.</div>
              </div>
              <Button variant="outline" size="sm">
                Configure
              </Button>
            </div>
            <Separator />
            <div>
              <div className="text-sm font-medium">Active sessions</div>
              <div className="mt-2 rounded-md border p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span>MacBook Pro · San Francisco</span>
                  <Badge variant="secondary">This device</Badge>
                </div>
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="api" className="mt-4">
          <Card className="p-6 max-w-2xl space-y-4">
            <div>
              <div className="text-sm font-medium">API keys</div>
              <div className="mt-2 divide-y rounded-md border">
                {[
                  { label: "Production", prefix: "orbit_live_abc123…" },
                  { label: "Development", prefix: "orbit_test_def456…" },
                ].map((k) => (
                  <div key={k.label} className="flex items-center gap-3 p-3">
                    <div>
                      <div className="text-sm font-medium">{k.label}</div>
                      <div className="font-mono text-xs text-muted-foreground">{k.prefix}</div>
                    </div>
                    <Button size="icon" variant="ghost" className="ml-auto">
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="outline">
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
              <Button size="sm" className="mt-3">
                Create new key
              </Button>
            </div>
            <Separator />
            <div>
              <Label>Webhook URL</Label>
              <Textarea placeholder="https://your-app.example.com/webhooks/orbit" />
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="billing" className="mt-4">
          <div className="rounded-lg border bg-secondary/40 p-4 text-sm">
            Full billing controls live on the{" "}
            <a href="/billing" className="text-primary hover:underline">
              Billing page
            </a>
            .
          </div>
        </TabsContent>

        <TabsContent value="integrations" className="mt-4 space-y-6">
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Messaging channels
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
              <MetaIntegrationCard provider="whatsapp" />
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
    </PageShell>
  );
}
