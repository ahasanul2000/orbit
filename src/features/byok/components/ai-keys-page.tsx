// [BYOK · Ahasanul] AI keys page: a workspace on the Subscription mode adds
// its own provider keys and answers with them instead of Orbit AI. Laid out
// like the platform's Model API keys page: one card per provider, the key and
// base URL side by side, Test / Remove / Save at the bottom.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { KeyRound, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import {
  useAiKeysPage,
  useCheckAiKeyModels,
  useDeleteAiKey,
  useSaveAiKey,
  useSetAiKeyEnabled,
  type CheckResult,
} from "../hooks";
import {
  ADDABLE_PROVIDERS,
  BYOK_PROVIDERS,
  PROVIDER_INFO,
  type ByokProvider,
  type SavedKey,
} from "../types";
import { AiSourceSwitch } from "./ai-source-switch";

const BILLING_SEARCH = { sslcz: undefined, tran: undefined, overdue: undefined };

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function AiKeysPage() {
  const { data, isLoading, error } = useAiKeysPage();

  return (
    <PageShell title="My API keys" className="py-4 lg:py-5">
      {isLoading ? (
        <Card className="p-5 text-sm text-muted-foreground">Loading…</Card>
      ) : error || !data ? (
        <p className="text-sm text-destructive">
          {errorText(error, "Couldn't load your API keys.")}
        </p>
      ) : !data.can_manage ? (
        <Card className="flex items-center gap-3 p-5 text-sm text-muted-foreground">
          <Lock className="h-5 w-5" /> Only workspace owners and admins can manage API keys.
        </Card>
      ) : !data.access.subscription_valid ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <KeyRound className="h-8 w-8 text-muted-foreground" />
          <p className="font-medium">Use your own AI keys with the Subscription mode</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {/* [AI-BALANCE-ALERT · Ahasanul] only OpenRouter can be added now */}
            On the Subscription mode your agents answer with your own OpenRouter key: one key for
            ChatGPT, Claude, Gemini, DeepSeek and Qwen. You pay OpenRouter directly, and Orbit only
            charges the monthly fee.
          </p>
          <Button asChild>
            <Link to="/billing" search={BILLING_SEARCH}>
              Open Billing
            </Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          <Summary
            keys={data.keys}
            total={shownProviders(data.keys).length}
            validUntil={data.access.subscription_valid_until}
          />
          {data.access.billing_mode !== "subscription" && (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
              Billing is on the Plan mode, so replies use Orbit AI. Switch Billing to the
              Subscription mode to answer with these keys.
            </p>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            {shownProviders(data.keys).map((p) => (
              <ProviderCard key={p} provider={p} saved={data.keys.find((k) => k.provider === p)} />
            ))}
          </div>
        </div>
      )}
    </PageShell>
  );
}

// [AI-BALANCE-ALERT · Ahasanul] The providers that can be added, and any other
// whose key was saved before, so it can still be switched off or deleted.
function shownProviders(keys: SavedKey[]): ByokProvider[] {
  return BYOK_PROVIDERS.filter(
    (p) => ADDABLE_PROVIDERS.includes(p) || keys.some((k) => k.provider === p),
  );
}

function Summary({
  keys,
  total,
  validUntil,
}: {
  keys: SavedKey[];
  total: number;
  validUntil: string | null;
}) {
  const active = keys.filter((k) => k.is_enabled).length;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-base font-semibold">AI providers</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Add a key and that provider's models appear in your agent list. Replies on your keys are
            billed by your provider and don't use your plan's AI tokens.
            {validUntil &&
              ` Subscription valid until ${new Date(validUntil).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}.`}
          </div>
        </div>
        <div className="flex items-center gap-5">
          <AiSourceSwitch />
          <div className="shrink-0 text-right">
            <span className="text-2xl font-semibold">{active}</span>
            <span className="text-sm text-muted-foreground"> / {total}</span>
            <div className="text-[11px] text-muted-foreground">active</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ProviderCard({ provider, saved }: { provider: ByokProvider; saved?: SavedKey }) {
  const info = PROVIDER_INFO[provider];
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [check, setCheck] = useState<CheckResult | null>(null);
  const save = useSaveAiKey();
  const verify = useCheckAiKeyModels();
  const remove = useDeleteAiKey();
  const toggle = useSetAiKeyEnabled();
  const busy = save.isPending || verify.isPending || remove.isPending;
  const enabled = !!saved?.is_enabled;

  function report(r: CheckResult) {
    setCheck(r);
    toast[r.working.length ? "success" : "error"](
      r.working.length
        ? `${info.label}: ${r.working.length} of ${r.results.length} models answered`
        : `${info.label}: no model answered — check the key`,
    );
  }

  async function onSave() {
    try {
      const r = await save.mutateAsync({
        provider,
        apiKey: apiKey.trim(),
        baseUrl: baseUrl.trim() || saved?.base_url || null,
      });
      setApiKey("");
      setBaseUrl("");
      toast.success(`${info.label} saved`);
      report(r);
    } catch (e) {
      toast.error(errorText(e, "Couldn't save the key"));
    }
  }

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-base font-semibold">{info.label}</span>
            <Badge variant={saved ? "default" : "secondary"} className="shrink-0 whitespace-nowrap">
              {saved ? "Key saved here" : "No key"}
            </Badge>
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">{info.description}</div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <a
            href={`https://${info.site}`}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap text-xs text-primary hover:underline"
          >
            Pricing &amp; keys
          </a>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{enabled ? "Offered" : "Hidden"}</span>
            <Switch
              checked={enabled}
              disabled={!saved || toggle.isPending}
              onCheckedChange={(on) =>
                toggle.mutate(
                  { provider, enabled: on },
                  { onError: (e) => toast.error(errorText(e, "Couldn't change it")) },
                )
              }
              aria-label={`Turn ${info.label} ${enabled ? "off" : "on"}`}
            />
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {info.models.map((m) => (
          <span
            key={m}
            className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground"
          >
            {m}
          </span>
        ))}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">API key</Label>
          {/* Not type="password": Chrome ignores autoComplete="off" there and fills
              the saved Orbit login (email into the sidebar search, password here).
              Masked with CSS instead, and password managers told to skip it. */}
          <Input
            className="mt-1 h-9 font-mono [-webkit-text-security:disc]"
            type="text"
            name={`${provider}-api-key`}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            data-form-type="other"
            placeholder={saved ? `•••••••• ${saved.last4} (saved)` : info.keyHint}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">Base URL</Label>
          <Input
            className="mt-1 h-9 font-mono"
            placeholder={saved?.base_url ?? (info.needsBaseUrl ? "dashscope-intl (default)" : "")}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </div>
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">
        Leave the base URL blank for the provider's own API. Point it at a gateway to route through
        one instead.
      </div>

      {check && (
        <div className="mt-3 rounded-md border p-3">
          <div className="text-xs font-semibold">Check result</div>
          <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
            {check.results.map((r) => (
              <div key={r.model} className="flex items-start gap-2 text-[11px]">
                <span className={r.ok ? "text-emerald-600" : "text-destructive"}>
                  {r.ok ? "✓" : "✕"}
                </span>
                <span className="font-mono">{r.model}</span>
                {!r.ok && r.error && <span className="text-muted-foreground">— {r.error}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        {saved && (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                verify.mutate(provider, {
                  onSuccess: report,
                  onError: (e) => toast.error(errorText(e, "Check failed")),
                })
              }
            >
              {verify.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Check models
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                remove.mutate(provider, {
                  onSuccess: () => {
                    setCheck(null);
                    toast.success(`${info.label} removed`);
                  },
                  onError: (e) => toast.error(errorText(e, "Couldn't remove it")),
                })
              }
            >
              Remove key
            </Button>
          </>
        )}
        <Button size="sm" onClick={onSave} disabled={busy || apiKey.trim().length < 8}>
          {save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
          Save
        </Button>
      </div>
    </Card>
  );
}
