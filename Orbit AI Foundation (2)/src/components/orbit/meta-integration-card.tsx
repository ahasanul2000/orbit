import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Copy, Facebook, Instagram, Loader2, MessageCircle, Plug, RefreshCw, Send, Trash2 } from "lucide-react";
import { isMetaOAuthConfigured, startMetaOAuth } from "@/lib/meta-oauth.functions";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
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
  resubscribeIntegration,
  runMessengerReviewTestCall,
} from "@/lib/integrations.functions";

type Provider = "whatsapp" | "messenger" | "instagram";
const META_PUBLIC_ORIGIN = "https://orbitautomation.lovable.app";

const META: Record<
  Provider,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
    fields: Array<{ key: string; label: string; help?: string; type?: "text" | "password" }>;
    docs: Array<{ step: string; body: string }>;
  }
> = {
  whatsapp: {
    label: "WhatsApp Business",
    icon: MessageCircle,
    color: "bg-emerald-500",
    fields: [
      { key: "phone_number_id", label: "Phone number ID", help: "From WhatsApp > API Setup" },
      { key: "waba_id", label: "WhatsApp Business Account ID (optional)" },
      { key: "access_token", label: "Permanent access token", type: "password" },
      { key: "app_secret", label: "App secret", type: "password", help: "Meta app > Settings > Basic" },
    ],
    docs: [
      { step: "1", body: "Meta for Developers e ekta app create koro (type: Business)." },
      { step: "2", body: "WhatsApp product add koro, ekta phone number connect koro, permanent System User token generate koro (scopes: whatsapp_business_messaging, whatsapp_business_management)." },
      { step: "3", body: "Ei form e Phone Number ID + Access Token + App Secret paste kore Save & test korbe." },
      { step: "4", body: "Meta app > WhatsApp > Configuration > Webhooks e Callback URL + Verify Token bosao (upore je URL/token dekhachi), 'messages' field subscribe koro." },
    ],
  },
  messenger: {
    label: "Facebook Messenger",
    icon: MessageCircle,
    color: "bg-blue-500",
    fields: [
      { key: "page_id", label: "Facebook Page ID" },
      { key: "access_token", label: "Page access token", type: "password" },
      { key: "app_secret", label: "App secret", type: "password" },
    ],
    docs: [
      { step: "1", body: "Meta for Developers e app e Messenger product add koro, tomar Facebook Page connect koro." },
      { step: "2", body: "Page-scoped permanent access token generate koro (pages_messaging permission diye)." },
      { step: "3", body: "Ei form save korar por, Messenger > Settings > Webhooks e Callback URL + Verify Token bosao, 'messages' + 'messaging_postbacks' subscribe koro." },
    ],
  },
  instagram: {
    label: "Instagram Direct",
    icon: Instagram,
    color: "bg-fuchsia-500",
    fields: [
      { key: "ig_business_id", label: "Instagram Business Account ID" },
      { key: "page_id", label: "Linked Facebook Page ID", help: "Instagram Business account must be linked to a Page" },
      { key: "access_token", label: "Page access token", type: "password" },
      { key: "app_secret", label: "App secret", type: "password" },
    ],
    docs: [
      { step: "1", body: "Instagram account ta Business/Creator hote hobe ebong ekta Facebook Page er sathe linked thakte hobe." },
      { step: "2", body: "Meta app e Instagram > Instagram API Setup > IG Business Account connect koro, permanent Page token generate koro (instagram_basic + instagram_manage_messages + pages_manage_metadata)." },
      { step: "3", body: "Save korar por, Webhooks tab e Callback URL + Verify Token bosao ebong 'messages' field subscribe koro." },
    ],
  },
};

function getWebhookUrl(provider: Provider): string {
  return `${META_PUBLIC_ORIGIN}/api/public/webhooks/${provider}`;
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

export function MetaIntegrationCard({ provider }: { provider: Provider }) {
  const { workspace } = useOrbit();
  const qc = useQueryClient();
  const meta = META[provider];
  const Icon = meta.icon;
  const wid = workspace?.id;

  const listFn = useServerFn(listIntegrations);
  const connectFn = useServerFn(connectIntegration);
  const disconnectFn = useServerFn(disconnectIntegration);
  const resubscribeFn = useServerFn(resubscribeIntegration);
  const messengerTestFn = useServerFn(runMessengerReviewTestCall);
  const startOAuthFn = useServerFn(startMetaOAuth);
  const oauthConfigFn = useServerFn(isMetaOAuthConfigured);

  const oauthCfg = useQuery({
    queryKey: ["meta-oauth-configured"],
    queryFn: () => oauthConfigFn(),
    staleTime: 60_000,
  });
  const oauthAvailable = oauthCfg.data?.configured === true;

  const startOAuth = useMutation({
    mutationFn: async () => {
      // Open a blank tab synchronously (inside the user click) so popup blockers allow it.
      // Facebook refuses to load inside an iframe (X-Frame-Options), so we must
      // navigate a top-level window — either a new tab, or break out of the preview iframe.
      const popup = window.open("about:blank", "_blank", "noopener=no");
      try {
        const { url } = await startOAuthFn({
          data: { workspace_id: wid!, provider, origin: window.location.origin },
        });
        if (popup && !popup.closed) {
          popup.location.href = url;
        } else if (window.top && window.top !== window.self) {
          window.top.location.href = url;
        } else {
          window.location.href = url;
        }
      } catch (e) {
        popup?.close();
        throw e;
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const query = useQuery({
    queryKey: ["integrations", wid],
    queryFn: () => listFn({ data: { workspace_id: wid! } }),
    enabled: !!wid,
  });

  const row = (query.data ?? []).find((r: any) => r.provider === provider);
  const status = row?.status ?? "disconnected";
  const metadata = (row?.metadata as any) ?? {};
  const webhookSubscribed = metadata.webhook_subscribed === true;
  const webhookError = metadata.webhook_error as string | undefined;

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) setForm({});
  }, [open]);

  const connect = useMutation({
    mutationFn: async () => {
      const credentials: any = { access_token: form.access_token?.trim() };
      for (const f of meta.fields) {
        const v = form[f.key]?.trim();
        if (v) credentials[f.key] = v;
      }
      return connectFn({ data: { workspace_id: wid!, provider, credentials } });
    },
    onSuccess: () => {
      toast.success(`${meta.label} connected`);
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const disconnect = useMutation({
    mutationFn: () => disconnectFn({ data: { workspace_id: wid!, provider } }),
    onSuccess: () => {
      toast.success(`${meta.label} disconnected`);
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resubscribe = useMutation({
    mutationFn: () => resubscribeFn({ data: { workspace_id: wid!, provider } }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
      if (result.ok) toast.success("Webhook subscription confirmed");
      else toast.error(result.error ?? "Webhook subscription failed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const messengerReviewTest = useMutation({
    mutationFn: () => messengerTestFn({ data: { workspace_id: wid! } }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["integrations", wid] });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className={"grid h-9 w-9 place-items-center rounded-lg text-white " + meta.color}>
          <Icon className="h-4 w-4" />
        </div>
        {status === "connected" && webhookSubscribed && <Badge className="bg-emerald-500/15 text-emerald-600">Connected</Badge>}
        {status === "connected" && !webhookSubscribed && <Badge variant="secondary">Needs webhook check</Badge>}
        {status === "error" && <Badge variant="destructive">Error</Badge>}
        {status === "disconnected" && <Badge variant="secondary">Not connected</Badge>}
      </div>
      <div className="mt-3 text-sm font-semibold">{meta.label}</div>
      <div className="text-xs text-muted-foreground">
        {status === "connected"
          ? metadata.display_name ?? row?.external_account_id ?? "Live"
          : status === "error"
          ? row?.last_error ?? "Reconnect required"
          : "Two-way messaging via Meta Graph API"}
      </div>
      {status === "connected" && !webhookSubscribed && (
        <div className="mt-2 text-[11px] text-amber-600">Webhook auto-subscribe pending</div>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant={status === "connected" ? "outline" : "default"} size="sm" className="mt-3 w-full">
            <Plug className="mr-2 h-3.5 w-3.5" />
            {status === "connected" ? "Manage" : "Connect"}
          </Button>
        </SheetTrigger>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{meta.label}</SheetTitle>
            <SheetDescription>Meta Graph API v21.0 — production ready.</SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-6">
            <div className="rounded-lg border bg-secondary/30 p-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Webhook</div>
              <div className="space-y-2">
                <CopyField label="Callback URL" value={getWebhookUrl(provider)} />
              </div>
              <div className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-300">
                Verify token is set platform-wide. Manual setup korle Super Admin → Social → Meta app config theke token copy koro.
              </div>
            </div>

            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="mb-2 flex items-center gap-2">
                <Facebook className="h-4 w-4 text-blue-600" />
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Recommended
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Facebook login diye ek-click e connect koro — Orbit automatically tomar {meta.label} account, tokens ar webhooks setup kore nibe.
              </p>
              <Button
                className="mt-3 w-full bg-blue-600 text-white hover:bg-blue-700"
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
              {!oauthAvailable && (
                <p className="mt-2 text-[11px] text-amber-600">
                  Platform admin ekhono Meta app setup koreni. Manual credentials use koro nicher form theke.
                </p>
              )}
              {status === "connected" && webhookSubscribed && (
                <p className="mt-2 text-[11px] text-emerald-600">
                  Webhook subscription confirmed by Meta.
                </p>
              )}
              {status === "connected" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => resubscribe.mutate()}
                  disabled={resubscribe.isPending || !wid}
                >
                  {resubscribe.isPending ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-3.5 w-3.5" />
                  )}
                  Recheck webhook subscription
                </Button>
              )}
              {status === "connected" && !webhookSubscribed && webhookError && (
                <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-300">
                  Auto-subscribe tried, but Meta returned: {webhookError}
                </div>
              )}
              {provider === "messenger" && status === "connected" && (
                <div className="mt-3 rounded-md border bg-background p-3">
                  <div className="text-xs font-semibold">Meta review API test call</div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Tester account diye connected Page e ekta message pathao, then ei button click korle Orbit Send API diye reply pathabe.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => messengerReviewTest.mutate()}
                    disabled={messengerReviewTest.isPending || !wid}
                  >
                    {messengerReviewTest.isPending ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-2 h-3.5 w-3.5" />
                    )}
                    Run pages_messaging test call
                  </Button>
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Manual credentials (advanced)
              </div>
              <div className="space-y-3">
                {meta.fields.map((f) => (
                  <div key={f.key}>
                    <Label className="text-xs">{f.label}</Label>
                    <Input
                      type={f.type === "password" ? "password" : "text"}
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                      className="mt-1"
                      placeholder={f.help}
                    />
                    {f.help && <div className="mt-1 text-[10px] text-muted-foreground">{f.help}</div>}
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Setup guide</div>
              <ol className="space-y-2">
                {meta.docs.map((d) => (
                  <li key={d.step} className="flex gap-2 text-xs">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                      {d.step}
                    </span>
                    <span className="text-muted-foreground">{d.body}</span>
                  </li>
                ))}
              </ol>
            </div>

            {row?.last_error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                {row.last_error}
              </div>
            )}
          </div>

          <SheetFooter className="mt-6 gap-2 sm:justify-between">
            {status === "connected" ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => disconnect.mutate()}
                disabled={disconnect.isPending}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Disconnect
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => connect.mutate()} disabled={connect.isPending || !form.access_token}>
              {connect.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Save & test connection
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
