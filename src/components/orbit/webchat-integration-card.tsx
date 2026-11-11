import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Code2,
  Copy,
  Globe2,
  Loader2,
  MessageCircle,
  Plug,
  Settings2,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useOrbit } from "@/lib/orbit-context";
import { listIntegrations } from "@/lib/integrations.functions";
import {
  DEFAULT_WEBCHAT_CONFIG,
  readWebChatConfig,
  type WebChatPosition,
} from "@/lib/webchat/config";
import { disconnectWebChatIntegration, saveWebChatIntegration } from "@/lib/webchat/functions";
import { WEBCHAT_WIDGET_VERSION } from "@/lib/webchat/version";

type FormState = {
  website_url: string;
  display_name: string;
  welcome_message: string;
  offline_message: string;
  primary_color: string;
  position: WebChatPosition;
};

const EMPTY_FORM: FormState = {
  website_url: "",
  ...DEFAULT_WEBCHAT_CONFIG,
};

function CopyBlock({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <Label className="text-xs">{label}</Label>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 gap-1.5 text-xs"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100">
        {value}
      </pre>
    </div>
  );
}

export function WebChatIntegrationCard() {
  const { workspace } = useOrbit();
  const workspaceId = workspace?.id;
  const queryClient = useQueryClient();
  const listFn = useServerFn(listIntegrations);
  const saveFn = useServerFn(saveWebChatIntegration);
  const disconnectFn = useServerFn(disconnectWebChatIntegration);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  const query = useQuery({
    queryKey: ["integrations", workspaceId],
    queryFn: () => listFn({ data: { workspace_id: workspaceId! } }),
    enabled: !!workspaceId,
  });
  const row = (query.data ?? []).find((integration: any) => integration.provider === "webchat");
  const connected = row?.status === "connected" || row?.status === "suspended";
  const isSuspended = row?.status === "suspended" || !!(row?.metadata as any)?.suspended_by_admin;
  const suspendReason = (row?.metadata as any)?.suspend_reason;
  const config = readWebChatConfig(row?.metadata);

  useEffect(() => {
    if (!open) return;
    setForm(
      connected
        ? {
            website_url: config.website_url,
            display_name: config.display_name,
            welcome_message: config.welcome_message,
            offline_message: config.offline_message,
            primary_color: config.primary_color,
            position: config.position,
          }
        : EMPTY_FORM,
    );
  }, [
    open,
    connected,
    config.website_url,
    config.display_name,
    config.welcome_message,
    config.offline_message,
    config.primary_color,
    config.position,
  ]);

  const save = useMutation({
    mutationFn: () => saveFn({ data: { workspace_id: workspaceId!, ...form } }),
    onSuccess: async () => {
      toast.success(connected ? "Web Chat settings updated" : "Web Chat connected");
      await queryClient.invalidateQueries({ queryKey: ["integrations", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["deployment-integrations", workspaceId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectFn({ data: { workspace_id: workspaceId! } }),
    onSuccess: async () => {
      toast.success("Web Chat disconnected");
      await queryClient.invalidateQueries({ queryKey: ["integrations", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["deployment-integrations", workspaceId] });
      setOpen(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const widgetOrigin =
    typeof window === "undefined" ? "https://orbitchatbot.com" : window.location.origin;
  const siteKey = row?.external_account_id ?? "YOUR_SITE_KEY";
  const embedCode = useMemo(
    () =>
      `<script defer src="${widgetOrigin}/api/public/webchat/widget?v=${WEBCHAT_WIDGET_VERSION}" data-site-key="${siteKey}"></script>`,
    [siteKey, widgetOrigin],
  );

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Globe2 className="h-4 w-4" />
        </div>
        {isSuspended ? (
          <Badge variant="outline" className="border-red-500/40 text-red-600 bg-red-500/10 whitespace-nowrap">Paused</Badge>
        ) : connected ? (
          <Badge className="bg-emerald-500/15 text-emerald-600">Connected</Badge>
        ) : (
          <Badge variant="secondary">Not connected</Badge>
        )}
      </div>
      <div className="mt-3 text-sm font-semibold">Web Chat</div>
      <div className="truncate text-xs text-muted-foreground">
        {connected ? config.allowed_hostname : "AI-powered chat for your website"}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant={connected ? "outline" : "default"} size="sm" className="mt-3 w-full">
            {connected ? (
              <Settings2 className="mr-2 h-3.5 w-3.5" />
            ) : (
              <Plug className="mr-2 h-3.5 w-3.5" />
            )}
            {connected ? "Manage" : "Connect"}
          </Button>
        </SheetTrigger>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-primary" /> Web Chat
            </SheetTitle>
            <SheetDescription>
              Add a responsive AI chat bubble to your website and manage every conversation from
              Orbit Inbox.
            </SheetDescription>
          </SheetHeader>

          {isSuspended && (
            <div className="mt-4 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-100">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                Widget Paused by Platform Administration
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                This web chat widget has been paused by the platform administrator for policy or security review{suspendReason ? `: "${suspendReason}"` : "."} The widget will not display on your website and disconnecting is disabled. Please contact our support team at{" "}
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

          <div className="mt-6 space-y-6 pb-2">
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Globe2 className="h-4 w-4" /> Website
              </div>
              <div>
                <Label htmlFor="webchat-url" className="text-xs">
                  Website URL
                </Label>
                <Input
                  id="webchat-url"
                  value={form.website_url}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, website_url: event.target.value }))
                  }
                  className="mt-1"
                  placeholder="https://example.com"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  For security, the widget API will only accept requests from this domain and its
                  subdomains.
                </p>
              </div>
            </section>

            <Separator />

            <section className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Settings2 className="h-4 w-4" /> Appearance & messages
              </div>
              <div>
                <Label htmlFor="webchat-name" className="text-xs">
                  Chat title
                </Label>
                <Input
                  id="webchat-name"
                  value={form.display_name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, display_name: event.target.value }))
                  }
                  className="mt-1"
                  maxLength={60}
                />
              </div>
              <div>
                <Label htmlFor="webchat-welcome" className="text-xs">
                  Welcome message
                </Label>
                <Textarea
                  id="webchat-welcome"
                  value={form.welcome_message}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, welcome_message: event.target.value }))
                  }
                  className="mt-1 min-h-20"
                  maxLength={300}
                />
              </div>
              <div>
                <Label htmlFor="webchat-offline" className="text-xs">
                  Fallback message
                </Label>
                <Textarea
                  id="webchat-offline"
                  value={form.offline_message}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, offline_message: event.target.value }))
                  }
                  className="mt-1 min-h-20"
                  maxLength={500}
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Shown when no AI agent has been deployed to this Web Chat.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="webchat-color" className="text-xs">
                    Brand color
                  </Label>
                  <div className="mt-1 flex items-center gap-2">
                    <Input
                      id="webchat-color"
                      type="color"
                      value={form.primary_color}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, primary_color: event.target.value }))
                      }
                      className="h-10 w-14 cursor-pointer p-1"
                    />
                    <Input
                      value={form.primary_color}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, primary_color: event.target.value }))
                      }
                      className="font-mono text-xs"
                      maxLength={7}
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Bubble position</Label>
                  <Select
                    value={form.position}
                    onValueChange={(position: WebChatPosition) =>
                      setForm((current) => ({ ...current, position }))
                    }
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="right">Bottom right</SelectItem>
                      <SelectItem value="left">Bottom left</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="relative h-40 overflow-hidden rounded-xl border bg-secondary/30">
                <div className="absolute inset-x-4 top-4 h-2 rounded bg-border/80" />
                <div className="absolute left-4 top-9 h-2 w-2/3 rounded bg-border/60" />
                <div
                  className={`absolute bottom-4 grid h-12 w-12 place-items-center rounded-full text-white shadow-lg ${form.position === "left" ? "left-4" : "right-4"}`}
                  style={{
                    backgroundColor: /^#[0-9a-f]{6}$/i.test(form.primary_color)
                      ? form.primary_color
                      : "#4f46e5",
                  }}
                >
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div
                  className={`absolute bottom-20 rounded-lg border bg-background px-3 py-2 text-xs shadow-sm ${form.position === "left" ? "left-4" : "right-4"}`}
                >
                  {form.display_name || "Chat with us"}
                </div>
              </div>
            </section>

            {connected && (
              <>
                <Separator />
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Code2 className="h-4 w-4" /> Install on your website
                  </div>
                  <CopyBlock label="Embed code" value={embedCode} />
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Paste this snippet once, immediately before the closing{" "}
                    <code className="rounded bg-secondary px-1 py-0.5">&lt;/body&gt;</code> tag on
                    every page where the bubble should appear.
                  </p>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    If your website uses a Content Security Policy, allow{" "}
                    <code className="rounded bg-secondary px-1 py-0.5">{widgetOrigin}</code> in both{" "}
                    <code className="rounded bg-secondary px-1 py-0.5">script-src</code> and{" "}
                    <code className="rounded bg-secondary px-1 py-0.5">connect-src</code>.
                  </p>
                </section>
              </>
            )}

            <Separator />

            <section>
              <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Setup guide
              </div>
              <ol className="space-y-3">
                {[
                  [
                    "1",
                    "Enter the exact website URL, customize the widget, then click Save & connect.",
                  ],
                  [
                    "2",
                    "Copy the generated embed code and paste it before the closing body tag on your website.",
                  ],
                  [
                    "3",
                    "Open an AI Agent, then use Channel deployment → Web Chat to select and configure its Chat Agent roles.",
                  ],
                  [
                    "4",
                    "Open your website in a private window, click the bubble and send a test message.",
                  ],
                  [
                    "5",
                    "New chats appear in Orbit Inbox under Web chat. Human replies sent from Inbox are delivered back to the visitor automatically.",
                  ],
                ].map(([step, body]) => (
                  <li key={step} className="flex gap-3 text-xs">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                      {step}
                    </span>
                    <span className="pt-1 leading-relaxed text-muted-foreground">{body}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <SheetFooter className="mt-6 gap-2 sm:justify-between">
            {connected ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => disconnect.mutate()}
                disabled={disconnect.isPending || save.isPending || isSuspended}
                title={isSuspended ? "Disconnect is disabled because this widget is paused by platform administrators." : undefined}
              >
                {disconnect.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                Disconnect
              </Button>
            ) : (
              <span />
            )}
            <Button
              onClick={() => save.mutate()}
              disabled={save.isPending || disconnect.isPending || isSuspended || !form.website_url.trim()}
              title={isSuspended ? "Modifying is disabled because this widget is paused by platform administrators." : undefined}
            >
              {save.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              {connected ? "Save changes" : "Save & connect"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
