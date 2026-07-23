import { useState, useEffect } from "react";
import { Mail, CheckCircle2, AlertTriangle, RefreshCw, Copy, ChevronRight } from "lucide-react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  useEmailSettings,
  useUpdateEmailSettings,
  useVerifyEmailDomain,
  useSendTestEmail,
} from "@/hooks/use-email-settings";

function copy(text: string) {
  navigator.clipboard.writeText(text);
  toast.success("Copied to clipboard");
}

export function EmailDomainCard() {
  const { data: settings, isLoading } = useEmailSettings();
  const update = useUpdateEmailSettings();
  const verify = useVerifyEmailDomain();
  const test = useSendTestEmail();

  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [testTo, setTestTo] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (settings) {
      setFromName(settings.from_name ?? "");
      setFromEmail(settings.from_email ?? "");
      setReplyTo(settings.reply_to ?? "");
    }
  }, [settings?.id]);

  const domain = settings?.domain ?? (fromEmail.includes("@") ? fromEmail.split("@")[1] : "");
  const verified = !!settings?.verified;
  const hasDomain = !!settings?.domain;

  if (isLoading) {
    return <Card className="p-6 text-sm text-muted-foreground">Loading email settings…</Card>;
  }

  // Already verified — allow skipping / show status
  if (verified) {
    return (
      <Card className="p-6 max-w-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold">Sending domain verified</p>
                <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30">Active</Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Emails send from <code className="rounded bg-muted px-1">{settings?.from_email}</code>
                {settings?.verified_at ? ` · verified ${new Date(settings.verified_at).toLocaleDateString()}` : ""}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowAdvanced((v) => !v)}>
            {showAdvanced ? "Hide" : "Change"}
          </Button>
        </div>

        <div className="rounded-md border bg-secondary/40 p-3 text-xs">
          You're all set — campaigns, journeys and transactional emails will deliver from your domain.
          You can skip this section unless you want to change sender identity.
        </div>

        {showAdvanced && (
          <>
            <Separator />
            <DomainForm
              fromName={fromName} setFromName={setFromName}
              fromEmail={fromEmail} setFromEmail={setFromEmail}
              replyTo={replyTo} setReplyTo={setReplyTo}
              onSave={() => update.mutate({ provider: "lovable", from_name: fromName, from_email: fromEmail, reply_to: replyTo || null, domain: fromEmail.split("@")[1] ?? null })}
              saving={update.isPending}
            />
          </>
        )}
      </Card>
    );
  }

  // Not yet set up
  return (
    <Card className="p-6 max-w-2xl space-y-5">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <Mail className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold">Set up your sending domain</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Send campaigns, journeys and notifications from your own domain — improves deliverability and trust.
            You can skip this and finish it later; emails just won't deliver until then.
          </p>
        </div>
      </div>

      <DomainForm
        fromName={fromName} setFromName={setFromName}
        fromEmail={fromEmail} setFromEmail={setFromEmail}
        replyTo={replyTo} setReplyTo={setReplyTo}
        onSave={() => {
          if (!fromEmail.includes("@")) { toast.error("Enter a valid from email"); return; }
          update.mutate({
            provider: "lovable",
            from_name: fromName || null,
            from_email: fromEmail,
            reply_to: replyTo || null,
            domain: fromEmail.split("@")[1] ?? null,
          });
        }}
        saving={update.isPending}
      />

      {hasDomain && (
        <>
          <Separator />
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">DNS records for {domain}</p>
                <p className="text-xs text-muted-foreground">Add these at your DNS provider, then click Verify.</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => verify.mutate()} disabled={verify.isPending}>
                <RefreshCw className={`h-4 w-4 ${verify.isPending ? "animate-spin" : ""}`} />
                Verify DNS
              </Button>
            </div>

            <DnsRow
              type="TXT" host={domain}
              value={`v=spf1 include:_spf.orbit.email ~all`}
              ok={!!settings?.spf_ok} label="SPF"
            />
            <DnsRow
              type="TXT" host={`orbit._domainkey.${domain}`}
              value={`v=DKIM1; k=rsa; p=…(generated after save)…`}
              ok={!!settings?.dkim_ok} label="DKIM"
            />
            <DnsRow
              type="TXT" host={`_dmarc.${domain}`}
              value={`v=DMARC1; p=none; rua=mailto:dmarc@${domain}`}
              ok={!!settings?.dmarc_ok} label="DMARC"
            />
            <DnsRow
              type="MX" host={domain}
              value={`10 mx.orbit.email`}
              ok={!!settings?.mx_ok} label="MX"
            />

            {settings?.last_check_error && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5" />
                <span>{settings.last_check_error}</span>
              </div>
            )}

            <div className="rounded-md border p-3">
              <Label className="text-xs">Send a test email</Label>
              <div className="mt-2 flex gap-2">
                <Input placeholder="you@example.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
                <Button size="sm" onClick={() => test.mutate(testTo)} disabled={!testTo || test.isPending}>
                  Send test
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

function DomainForm(props: {
  fromName: string; setFromName: (v: string) => void;
  fromEmail: string; setFromEmail: (v: string) => void;
  replyTo: string; setReplyTo: (v: string) => void;
  onSave: () => void; saving: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-1">
        <Label>From name</Label>
        <Input placeholder="Acme Inc" value={props.fromName} onChange={(e) => props.setFromName(e.target.value)} />
      </div>
      <div className="sm:col-span-1">
        <Label>From email</Label>
        <Input placeholder="hello@yourdomain.com" value={props.fromEmail} onChange={(e) => props.setFromEmail(e.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <Label>Reply-to (optional)</Label>
        <Input placeholder="support@yourdomain.com" value={props.replyTo} onChange={(e) => props.setReplyTo(e.target.value)} />
      </div>
      <div className="sm:col-span-2 flex justify-end">
        <Button onClick={props.onSave} disabled={props.saving} size="sm">
          {props.saving ? "Saving…" : "Save & generate DNS records"}
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function DnsRow({ type, host, value, ok, label }: { type: string; host: string; value: string; ok: boolean; label: string }) {
  return (
    <div className="rounded-md border p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-[10px]">{type}</Badge>
          <span className="text-xs font-medium">{label}</span>
          {ok ? (
            <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px]">Verified</Badge>
          ) : (
            <Badge variant="outline" className="text-[10px]">Pending</Badge>
          )}
        </div>
      </div>
      <div className="mt-2 grid gap-1 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-14 text-muted-foreground">Host</span>
          <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono">{host}</code>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => copy(host)}><Copy className="h-3.5 w-3.5" /></Button>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-14 text-muted-foreground">Value</span>
          <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono">{value}</code>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => copy(value)}><Copy className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
    </div>
  );
}
