// [ORDERS · Ahasanul] Customer messages: the text for each status in Bangla
// and English, each switched on or off. Only the owner can change them.
import { useEffect, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOrbit } from "@/lib/orbit-context";
// [CHECKOUT · Ahasanul]
import { AiButtonPanel } from "@/features/checkout/components/ai-button-panel";

import { useOrderTemplates, useSaveOrderTemplate } from "../hooks";
import {
  DEFAULT_TEMPLATES,
  MAX_TEMPLATE_LENGTH,
  STATUS_LABEL,
  TEMPLATE_FIELDS,
  type OrderTemplate,
} from "../types";
import { MetaApprovalPanel } from "./meta-approval-panel";
import { StatusBadge } from "./status-badge";

function TemplateCard({ template, canEdit }: { template: OrderTemplate; canEdit: boolean }) {
  const save = useSaveOrderTemplate();
  const [t, setT] = useState(template);
  useEffect(() => setT(template), [template]);
  const changed =
    t.body_bn !== template.body_bn ||
    t.body_en !== template.body_en ||
    t.is_enabled !== template.is_enabled;

  const submit = (next: OrderTemplate) =>
    save.mutate(next, {
      onSuccess: () => toast.success(`${STATUS_LABEL[next.status]} message saved`),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save."),
    });

  return (
    <Card className="grid gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <StatusBadge status={t.status} />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {t.is_enabled ? "On" : "Off"}
          <Switch
            checked={t.is_enabled}
            disabled={!canEdit || save.isPending}
            onCheckedChange={(on) => submit({ ...t, is_enabled: on })}
          />
        </label>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {(["bn", "en"] as const).map((lang) => {
          const key = lang === "bn" ? "body_bn" : "body_en";
          return (
            <div key={lang} className="grid gap-1.5">
              <Label htmlFor={`${t.status}-${lang}`}>{lang === "bn" ? "বাংলা" : "English"}</Label>
              <Textarea
                id={`${t.status}-${lang}`}
                rows={3}
                value={t[key]}
                maxLength={MAX_TEMPLATE_LENGTH}
                readOnly={!canEdit}
                onChange={(e) => setT({ ...t, [key]: e.target.value })}
              />
            </div>
          );
        })}
      </div>
      {canEdit && (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="gap-1.5"
            disabled={save.isPending}
            onClick={() =>
              setT({
                ...t,
                body_bn: DEFAULT_TEMPLATES[t.status].bn,
                body_en: DEFAULT_TEMPLATES[t.status].en,
              })
            }
          >
            <RotateCcw className="h-3.5 w-3.5" /> Default text
          </Button>
          <Button
            size="sm"
            disabled={!changed || save.isPending || !t.body_bn.trim() || !t.body_en.trim()}
            onClick={() => submit(t)}
            className="gap-1.5"
          >
            {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save
          </Button>
        </div>
      )}
    </Card>
  );
}

export function TemplatesPanel() {
  const { isOwner } = useOrbit();
  const { data, isLoading } = useOrderTemplates();

  return (
    <div className="grid gap-4">
      <Card className="grid gap-1.5 bg-muted/30 p-4 text-sm">
        <p>
          When an order's status changes, the customer gets that status's message in the chat the
          order came from, in the order's language. Only order updates, never offers.
        </p>
        <p className="text-muted-foreground">
          Within 24 hours of the customer's last message it goes as a normal message. After that
          Meta allows only its approved templates (English, Messenger only; see "After 24 hours"
          below); without one it isn't sent and the order's history says why. A customer who writes
          "stop" gets no more messages for that order.
        </p>
        <p className="text-muted-foreground">
          You can use:{" "}
          {TEMPLATE_FIELDS.map((f) => (
            <span key={f.key} className="mr-2 whitespace-nowrap">
              <code className="rounded bg-muted px-1">{f.key}</code> {f.label.toLowerCase()}
            </span>
          ))}
        </p>
        {!isOwner && (
          <p className="text-muted-foreground">Only the workspace owner can change these.</p>
        )}
      </Card>
      {isLoading ? (
        <div className="flex h-32 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {data?.map((t) => (
            <TemplateCard key={t.status} template={t} canEdit={isOwner} />
          ))}
          {data && <MetaApprovalPanel templates={data} isOwner={isOwner} />}
          {/* [CHECKOUT · Ahasanul] AI sends the order button */}
          <AiButtonPanel isOwner={isOwner} />
        </>
      )}
    </div>
  );
}
