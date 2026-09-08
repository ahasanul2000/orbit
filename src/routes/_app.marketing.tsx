import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  Filter,
  Instagram,
  Loader2,
  Mail,
  MessageCircle,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Shield,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";


import { PageShell } from "@/components/orbit/page-shell";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  useSenders, useUpsertSender, useDeleteSender,
  useSuppressions, useAddSuppression, useRemoveSuppression,
} from "@/hooks/use-email-marketing";
import { useWorkspaceBranding, useUpdateWorkspaceBranding } from "@/hooks/use-workspace-branding";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCampaignRecipients,
  useCampaignStats,
  useCampaigns,
  useCreateCampaign,
  useCreateTemplate,
  useDeleteCampaign,
  useDeleteTemplate,
  useDuplicateCampaign,
  usePreviewSegment,
  useSendCampaign,
  useSendTestCampaign,
  useTemplates,
  useUpdateCampaign,
  useUpdateTemplate,
} from "@/hooks/use-marketing";
import {
  useEmailSettings,
  useSendTestEmail,
  useUpdateEmailSettings,
  useVerifyEmailDomain,
} from "@/hooks/use-email-settings";

import { useOrbit } from "@/lib/orbit-context";
import { cn } from "@/lib/utils";


export const Route = createFileRoute("/_app/marketing")({
  head: () => ({ meta: [{ title: "Marketing — Orbit Chatbot" }] }),
  component: MarketingPage,
});

const CHANNEL_ICON: Record<string, LucideIcon> = {
  email: Mail,
  whatsapp: MessageCircle,
  messenger: MessageCircle,
  instagram: Instagram,
  sms: MessageCircle,
};

type Campaign = ReturnType<typeof useCampaigns>["data"] extends (infer U)[] | undefined ? U : never;
type Template = ReturnType<typeof useTemplates>["data"] extends (infer U)[] | undefined ? U : never;

function MarketingPage() {
  const { role } = useOrbit();
  const canManage = role === "owner" || role === "admin";

  const campaigns = useCampaigns();
  const stats = useCampaignStats();
  const templates = useTemplates();

  const [editorCampaign, setEditorCampaign] = useState<Partial<Campaign> | null>(null);
  const [editorTemplate, setEditorTemplate] = useState<Partial<Template> | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmSendId, setConfirmSendId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const filtered = useMemo(() => {
    const list = campaigns.data ?? [];
    return list.filter((c) => {
      if (filterStatus !== "all" && c.status !== filterStatus) return false;
      if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [campaigns.data, search, filterStatus]);

  const sendMutation = useSendCampaign();
  const deleteMutation = useDeleteCampaign();
  const duplicateMutation = useDuplicateCampaign();

  return (
    <PageShell
      title="Marketing"
      description="Create, schedule and measure campaigns across every channel."
      actions={
        canManage && (
          <Button size="sm" className="gap-1.5" onClick={() => setEditorCampaign({ channel: "email", segment: {} })}>
            <Plus className="h-4 w-4" /> New campaign
          </Button>
        )
      }
    >
      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard
          label="Sent this month"
          value={stats.isLoading ? "—" : stats.data?.sent_this_month.toLocaleString() ?? "0"}
          icon={Send}
        />
        <StatCard
          label="Open rate"
          value={stats.isLoading ? "—" : `${stats.data?.open_rate ?? 0}%`}
          icon={Eye}
        />
        <StatCard
          label="Click rate"
          value={stats.isLoading ? "—" : `${stats.data?.click_rate ?? 0}%`}
          icon={MousePointerClick}
        />
        <StatCard
          label="Total campaigns"
          value={stats.isLoading ? "—" : stats.data?.total_campaigns.toLocaleString() ?? "0"}
          icon={BarChart3}
        />
      </div>

      <Tabs defaultValue="campaigns" className="mt-6">
        <TabsList>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="audience">Audiences</TabsTrigger>
          <TabsTrigger value="senders">Senders</TabsTrigger>
          <TabsTrigger value="suppressions">Suppressions</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>


        {/* CAMPAIGNS */}
        <TabsContent value="campaigns" className="mt-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Search campaigns…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 pl-8" />
              </div>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-9 w-[140px] gap-1.5">
                  <Filter className="h-3.5 w-3.5" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="sending">Sending</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {campaigns.isLoading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState canManage={canManage} onNew={() => setEditorCampaign({ channel: "email", segment: {} })} />
            ) : (
              filtered.map((c) => {
                const Icon = CHANNEL_ICON[c.channel] ?? Mail;
                const progress = c.audience_size ? (c.sent_count / c.audience_size) * 100 : 0;
                return (
                  <div
                    key={c.id}
                    className="grid grid-cols-1 items-center gap-4 border-t p-4 transition hover:bg-secondary/30 sm:grid-cols-[1fr_auto_auto_180px_auto]"
                  >
                    <button
                      onClick={() => setDetailId(c.id)}
                      className="flex items-center gap-3 text-left"
                    >
                      <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{c.name}</div>
                        <div className="truncate text-xs text-muted-foreground capitalize">
                          {c.channel} · audience {c.audience_size.toLocaleString()}
                          {c.subject ? ` · ${c.subject}` : ""}
                        </div>
                      </div>
                    </button>
                    <Badge
                      variant={
                        c.status === "sent"
                          ? "secondary"
                          : c.status === "sending"
                            ? "default"
                            : c.status === "scheduled"
                              ? "outline"
                              : "outline"
                      }
                      className="w-fit capitalize"
                    >
                      {c.status}
                    </Badge>
                    <div className="hidden text-xs text-muted-foreground sm:block">
                      Open {c.open_rate}% · Click {c.click_rate}%
                    </div>
                    <div className="w-40">
                      <Progress value={progress} className="h-1.5" />
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {c.sent_count.toLocaleString()} / {c.audience_size.toLocaleString()}
                      </div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="ghost" className="h-8 w-8">
                          <MoreDots />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setDetailId(c.id)}>
                          <Eye className="mr-2 h-3.5 w-3.5" /> View details
                        </DropdownMenuItem>
                        {canManage && c.status !== "sent" && c.status !== "sending" && (
                          <DropdownMenuItem onClick={() => setEditorCampaign(c)}>
                            <Edit3 className="mr-2 h-3.5 w-3.5" /> Edit
                          </DropdownMenuItem>
                        )}
                        {canManage && c.status !== "sent" && c.status !== "sending" && (
                          <DropdownMenuItem onClick={() => setConfirmSendId(c.id)}>
                            <Send className="mr-2 h-3.5 w-3.5" /> Send now
                          </DropdownMenuItem>
                        )}
                        {canManage && (
                          <DropdownMenuItem onClick={() => duplicateMutation.mutate(c.id)}>
                            <Copy className="mr-2 h-3.5 w-3.5" /> Duplicate
                          </DropdownMenuItem>
                        )}
                        {canManage && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => setConfirmDeleteId(c.id)}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })
            )}
          </Card>
        </TabsContent>

        {/* TEMPLATES */}
        <TabsContent value="templates" className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Reusable templates</h3>
            {canManage && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setEditorTemplate({ channel: "email", category: "general" })}>
                <Plus className="h-4 w-4" /> New template
              </Button>
            )}
          </div>
          {templates.isLoading ? (
            <div className="grid gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-48 w-full" />
              ))}
            </div>
          ) : (templates.data ?? []).length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-primary" />
              No templates yet. Create your first reusable email template to send campaigns faster.
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {templates.data!.map((t) => (
                <TemplateCard
                  key={t.id}
                  template={t}
                  canManage={canManage}
                  onEdit={() => setEditorTemplate(t)}
                  onUse={() =>
                    setEditorCampaign({
                      name: t.name,
                      channel: t.channel as never,
                      subject: t.subject,
                      preview_text: t.preview_text,
                      body_html: t.body_html,
                      body_text: t.body_text,
                      template_id: t.id,
                      segment: {},
                    })
                  }
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* AUDIENCES */}
        <TabsContent value="audience" className="mt-4">
          <AudienceExplorer />
        </TabsContent>

        <TabsContent value="senders" className="mt-4 space-y-4">
          <MailingAddressPanel canManage={canManage} />
          <SendersPanel canManage={canManage} />
        </TabsContent>

        <TabsContent value="suppressions" className="mt-4">
          <SuppressionsPanel canManage={canManage} />
        </TabsContent>

        {/* SETTINGS */}
        <TabsContent value="settings" className="mt-4">
          <EmailSettingsPanel canManage={canManage} />
        </TabsContent>
      </Tabs>



      {/* Dialogs & sheets */}
      {editorCampaign && (
        <CampaignEditor
          initial={editorCampaign}
          onClose={() => setEditorCampaign(null)}
        />
      )}
      {editorTemplate && (
        <TemplateEditor initial={editorTemplate} onClose={() => setEditorTemplate(null)} />
      )}
      {detailId && (
        <CampaignDetail
          id={detailId}
          onClose={() => setDetailId(null)}
          canManage={canManage}
          onSend={() => {
            setConfirmSendId(detailId);
          }}
        />
      )}

      <AlertDialog open={!!confirmSendId} onOpenChange={(o) => !o && setConfirmSendId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              Recipients matching the segment will receive it. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmSendId) sendMutation.mutate(confirmSendId);
                setConfirmSendId(null);
              }}
            >
              {sendMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDeleteId} onOpenChange={(o) => !o && setConfirmDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the campaign and its recipient log permanently.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (confirmDeleteId) deleteMutation.mutate(confirmDeleteId);
                setConfirmDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}

function MoreDots() {
  return (
    <svg viewBox="0 0 4 16" className="h-4 w-4" fill="currentColor" aria-hidden>
      <circle cx="2" cy="2" r="1.5" />
      <circle cx="2" cy="8" r="1.5" />
      <circle cx="2" cy="14" r="1.5" />
    </svg>
  );
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: LucideIcon }) {
  return (
    <Card className="p-5">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </Card>
  );
}

function EmptyState({ canManage, onNew }: { canManage: boolean; onNew: () => void }) {
  return (
    <div className="p-10 text-center text-sm text-muted-foreground">
      <Sparkles className="mx-auto mb-2 h-6 w-6 text-primary" />
      No campaigns yet.
      {canManage && (
        <div className="mt-3">
          <Button size="sm" className="gap-1.5" onClick={onNew}>
            <Plus className="h-4 w-4" /> Create your first campaign
          </Button>
        </div>
      )}
    </div>
  );
}

function TemplateCard({
  template,
  canManage,
  onEdit,
  onUse,
}: {
  template: Template;
  canManage: boolean;
  onEdit: () => void;
  onUse: () => void;
}) {
  const del = useDeleteTemplate();
  return (
    <Card className="flex flex-col p-5">
      <div className={cn("aspect-video rounded-md bg-gradient-to-br", template.thumbnail_gradient ?? "from-primary/20 to-primary/5")} />
      <div className="mt-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{template.name}</div>
          <div className="mt-0.5 text-xs text-muted-foreground capitalize">
            {template.channel} · {template.category}
          </div>
        </div>
        <Badge variant="outline" className="text-[10px] capitalize">{template.channel}</Badge>
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" className="flex-1 gap-1.5" onClick={onUse}>
          <Send className="h-3.5 w-3.5" /> Use
        </Button>
        {canManage && (
          <>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-destructive"
              onClick={() => del.mutate(template.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

// ==========================================================
// Campaign editor
// ==========================================================

type ComposerForm = {
  from_name: string; from_email: string; reply_to: string;
  [k: string]: unknown;
};

function SenderPicker<T extends ComposerForm>({
  form, setForm,
}: { form: T; setForm: (v: T) => void }) {
  const wsId = useWorkspaceId();
  const { data: senders = [] } = useSenders(wsId);
  const verified = (senders as Array<{ from_email: string; from_name: string; reply_to: string | null; verification_status: string; is_default: boolean }>)
    .filter((s) => s.verification_status === "verified");
  const value = form.from_email || (verified.find((s) => s.is_default)?.from_email ?? "");

  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <Field label="Send from">
        {verified.length === 0 ? (
          <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            No verified senders. Add one in the <span className="font-medium">Senders</span> tab before sending.
          </div>
        ) : (
          <Select
            value={value}
            onValueChange={(v) => {
              const s = verified.find((x) => x.from_email === v);
              setForm({ ...form, from_email: v, from_name: s?.from_name ?? form.from_name, reply_to: s?.reply_to ?? form.reply_to });
            }}
          >
            <SelectTrigger><SelectValue placeholder="Choose a verified sender" /></SelectTrigger>
            <SelectContent>
              {verified.map((s) => (
                <SelectItem key={s.from_email} value={s.from_email}>
                  {s.from_name} &lt;{s.from_email}&gt;{s.is_default ? " · default" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field label="Reply-to (optional)">
        <Input type="email" value={form.reply_to} onChange={(e) => setForm({ ...form, reply_to: e.target.value })} placeholder="support@yourbrand.com" />
      </Field>
    </div>
  );
}

function CampaignEditor({
  initial,
  onClose,
}: {
  initial: Partial<Campaign>;
  onClose: () => void;
}) {
  const create = useCreateCampaign();
  const update = useUpdateCampaign();
  const send = useSendCampaign();
  const sendTest = useSendTestCampaign();
  const templates = useTemplates();
  const preview = usePreviewSegment();
  const isEdit = !!initial.id;
  const [currentId, setCurrentId] = useState<string | null>(initial.id ?? null);
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo] = useState("");

  const [form, setForm] = useState({
    name: initial.name ?? "",
    channel: (initial.channel ?? "email") as string,
    subject: initial.subject ?? "",
    preview_text: initial.preview_text ?? "",
    body_html: initial.body_html ?? "",
    body_text: initial.body_text ?? "",
    from_name: initial.from_name ?? "",
    from_email: initial.from_email ?? "",
    reply_to: initial.reply_to ?? "",
    template_id: initial.template_id ?? "",
    scheduled_for: initial.scheduled_for ? new Date(initial.scheduled_for).toISOString().slice(0, 16) : "",
    tags: ((initial.segment as { tags?: string[] } | null)?.tags ?? []).join(", "),
    min_score: (initial.segment as { min_score?: number } | null)?.min_score ?? 0,
    has_email: (initial.segment as { has_email?: boolean } | null)?.has_email ?? true,
    has_phone: (initial.segment as { has_phone?: boolean } | null)?.has_phone ?? false,
  });

  const buildSegment = () => ({
    tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
    min_score: Number(form.min_score) || 0,
    has_email: !!form.has_email,
    has_phone: !!form.has_phone,
  });

  const runPreview = () => preview.mutate(buildSegment());

  const buildPayload = () => ({
    name: form.name.trim(),
    channel: form.channel as never,
    subject: form.subject || null,
    preview_text: form.preview_text || null,
    body_html: form.body_html || null,
    body_text: form.body_text || null,
    from_name: form.from_name || null,
    from_email: form.from_email || null,
    reply_to: form.reply_to || null,
    template_id: form.template_id || null,
    scheduled_for: form.scheduled_for ? new Date(form.scheduled_for).toISOString() : null,
    segment: buildSegment(),
  });

  const persist = async (): Promise<string | null> => {
    const payload = buildPayload();
    if (!payload.name) {
      toast.error("Give the campaign a name first");
      return null;
    }
    if (currentId) {
      await update.mutateAsync({ id: currentId, patch: payload as never });
      return currentId;
    }
    const row = await create.mutateAsync(payload as never);
    const id = (row as { id?: string })?.id ?? null;
    if (id) setCurrentId(id);
    return id;
  };

  const submit = async () => {
    const id = await persist();
    if (id) onClose();
  };

  const handleSendNow = async () => {
    if (form.channel === "email" && (!form.subject || !form.body_html)) {
      toast.error("Email campaigns need a subject and body");
      return;
    }
    const id = await persist();
    if (!id) return;
    send.mutate(id, { onSuccess: () => onClose() });
  };

  const handleSchedule = async () => {
    if (!form.scheduled_for) {
      toast.error("Pick a date and time in the Schedule tab");
      return;
    }
    const id = await persist();
    if (id) {
      toast.success(`Scheduled for ${new Date(form.scheduled_for).toLocaleString()}`);
      onClose();
    }
  };

  const handleSendTest = async () => {
    if (!testTo) return;
    if (form.channel !== "email") {
      toast.error("Test send only supports email");
      return;
    }
    const id = await persist();
    if (!id) return;
    sendTest.mutate(
      { id, to: testTo },
      {
        onSuccess: () => {
          setTestOpen(false);
          setTestTo("");
        },
      },
    );
  };


  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit campaign" : "New campaign"}</DialogTitle>
          <DialogDescription>Compose your message and choose who receives it.</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="basics">
          <TabsList>
            <TabsTrigger value="basics">Basics</TabsTrigger>
            <TabsTrigger value="content">Content</TabsTrigger>
            <TabsTrigger value="audience">Audience</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
          </TabsList>

          <TabsContent value="basics" className="space-y-3 pt-3">
            <Field label="Name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="October Newsletter" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Channel">
                <Select value={form.channel} onValueChange={(v) => setForm({ ...form, channel: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="messenger">Messenger</SelectItem>
                    <SelectItem value="instagram">Instagram</SelectItem>
                    <SelectItem value="sms">SMS</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Template (optional)">
                <Select
                  value={form.template_id || "none"}
                  onValueChange={(v) => {
                    const t = templates.data?.find((x) => x.id === v);
                    setForm({
                      ...form,
                      template_id: v === "none" ? "" : v,
                      subject: t?.subject ?? form.subject,
                      preview_text: t?.preview_text ?? form.preview_text,
                      body_html: t?.body_html ?? form.body_html,
                      body_text: t?.body_text ?? form.body_text,
                    });
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="No template" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No template</SelectItem>
                    {templates.data?.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {form.channel === "email" && <SenderPicker form={form} setForm={setForm} />}
          </TabsContent>

          <TabsContent value="content" className="space-y-3 pt-3">
            {form.channel === "email" && (
              <>
                <Field label="Subject">
                  <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Your October highlights" />
                </Field>
                <Field label="Preview text">
                  <Input value={form.preview_text} onChange={(e) => setForm({ ...form, preview_text: e.target.value })} placeholder="A quick 30-second read" />
                </Field>
              </>
            )}
            <Field label="Body (HTML for email, plain text for others)">
              <Textarea
                rows={10}
                value={form.body_html}
                onChange={(e) => setForm({ ...form, body_html: e.target.value })}
                placeholder={form.channel === "email" ? "<h1>Hi {{name}}</h1><p>…</p>" : "Hi {{name}}, …"}
              />
            </Field>
            {form.channel === "email" && (
              <Field label="Plain text fallback (optional)">
                <Textarea rows={4} value={form.body_text} onChange={(e) => setForm({ ...form, body_text: e.target.value })} />
              </Field>
            )}
          </TabsContent>

          <TabsContent value="audience" className="space-y-3 pt-3">
            <p className="text-xs text-muted-foreground">
              Send to contacts matching all of these conditions.
            </p>
            <Field label="Tags (comma-separated — any match)">
              <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="vip, trial-user" />
            </Field>
            <Field label={`Minimum lead score: ${form.min_score}`}>
              <Input
                type="range"
                min={0}
                max={100}
                value={form.min_score}
                onChange={(e) => setForm({ ...form, min_score: Number(e.target.value) })}
              />
            </Field>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.has_email}
                  onCheckedChange={(v) => setForm({ ...form, has_email: !!v })}
                />
                Must have email address
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.has_phone}
                  onCheckedChange={(v) => setForm({ ...form, has_phone: !!v })}
                />
                Must have phone number
              </label>
            </div>
            <div className="rounded-lg border bg-secondary/30 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Audience preview</span>
                <Button size="sm" variant="outline" onClick={runPreview} disabled={preview.isPending}>
                  {preview.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Refresh"}
                </Button>
              </div>
              {preview.data ? (
                <div className="mt-2 text-sm">
                  <span className="font-semibold">{preview.data.count.toLocaleString()}</span> matching contacts
                  {preview.data.sample.length > 0 && (
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {preview.data.sample.map((s) => (
                        <div key={s.id}>{s.full_name} — {s.email ?? s.phone ?? "no contact"}</div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-2 text-xs text-muted-foreground">Click Refresh to preview the audience.</div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="schedule" className="space-y-3 pt-3">
            <Field label="Schedule for later (leave blank to save as draft)">
              <Input
                type="datetime-local"
                value={form.scheduled_for}
                onChange={(e) => setForm({ ...form, scheduled_for: e.target.value })}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Scheduled campaigns are stored with status "scheduled". Trigger sends from the campaign menu when ready.
            </p>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between sm:gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTestOpen(true)}
              disabled={form.channel !== "email" || !form.name || create.isPending || update.isPending}
              title={form.channel !== "email" ? "Test send is only for email campaigns" : "Send a test to yourself"}
            >
              <Mail className="mr-1.5 h-3.5 w-3.5" />
              Send test
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSchedule}
              disabled={!form.scheduled_for || create.isPending || update.isPending}
            >
              <Clock className="mr-1.5 h-3.5 w-3.5" />
              Schedule
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
            <Button variant="outline" size="sm" onClick={submit} disabled={create.isPending || update.isPending || !form.name}>
              {create.isPending || update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save draft"}
            </Button>
            <Button
              size="sm"
              onClick={handleSendNow}
              disabled={send.isPending || create.isPending || update.isPending || !form.name}
            >
              {send.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
              Send now
            </Button>
          </div>
        </DialogFooter>

        <Dialog open={testOpen} onOpenChange={setTestOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Send test email</DialogTitle>
              <DialogDescription>
                We'll save the campaign as a draft first, then send a preview with a "TEST" banner.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label className="text-xs">Recipient email</Label>
              <Input
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@yourcompany.com"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTestOpen(false)}>Cancel</Button>
              <Button onClick={handleSendTest} disabled={!testTo || sendTest.isPending}>
                {sendTest.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                Send test
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

// ==========================================================
// Template editor
// ==========================================================

function TemplateEditor({ initial, onClose }: { initial: Partial<Template>; onClose: () => void }) {
  const create = useCreateTemplate();
  const update = useUpdateTemplate();
  const isEdit = !!initial.id;
  const [form, setForm] = useState({
    name: initial.name ?? "",
    category: initial.category ?? "general",
    channel: (initial.channel ?? "email") as string,
    subject: initial.subject ?? "",
    preview_text: initial.preview_text ?? "",
    body_html: initial.body_html ?? "",
    body_text: initial.body_text ?? "",
  });
  const submit = () => {
    if (!form.name.trim()) return;
    const payload = { ...form };
    if (isEdit) update.mutate({ id: initial.id!, patch: payload }, { onSuccess: onClose });
    else create.mutate(payload, { onSuccess: onClose });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit template" : "New template"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Category">
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="welcome, promo, transactional" />
            </Field>
          </div>
          <Field label="Channel">
            <Select value={form.channel} onValueChange={(v) => setForm({ ...form, channel: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="messenger">Messenger</SelectItem>
                <SelectItem value="instagram">Instagram</SelectItem>
                <SelectItem value="sms">SMS</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {form.channel === "email" && (
            <>
              <Field label="Subject"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
              <Field label="Preview text"><Input value={form.preview_text} onChange={(e) => setForm({ ...form, preview_text: e.target.value })} /></Field>
            </>
          )}
          <Field label="Body (HTML)"><Textarea rows={8} value={form.body_html} onChange={(e) => setForm({ ...form, body_html: e.target.value })} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending || update.isPending || !form.name}>
            {create.isPending || update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : isEdit ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==========================================================
// Campaign detail sheet
// ==========================================================

function CampaignDetail({
  id,
  onClose,
  canManage,
  onSend,
}: {
  id: string;
  onClose: () => void;
  canManage: boolean;
  onSend: () => void;
}) {
  const campaigns = useCampaigns();
  const c = campaigns.data?.find((x) => x.id === id);
  const recipients = useCampaignRecipients(id);
  const Icon = c ? CHANNEL_ICON[c.channel] ?? Mail : Mail;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-primary" /> {c?.name ?? "Campaign"}
          </SheetTitle>
        </SheetHeader>
        {!c ? (
          <div className="mt-6 text-sm text-muted-foreground">Loading…</div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="capitalize">{c.status}</Badge>
              <Badge variant="secondary" className="capitalize">{c.channel}</Badge>
              {c.scheduled_for && (
                <span className="text-xs text-muted-foreground">
                  Scheduled {new Date(c.scheduled_for).toLocaleString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <MiniStat label="Audience" value={c.audience_size} />
              <MiniStat label="Sent" value={c.sent_count} />
              <MiniStat label="Opened" value={c.opened_count} />
              <MiniStat label="Clicked" value={c.clicked_count} />
            </div>

            {c.subject && (
              <div>
                <div className="text-xs font-medium text-muted-foreground">Subject</div>
                <div className="text-sm">{c.subject}</div>
              </div>
            )}
            {c.body_html && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Preview</div>
                <div className="max-h-64 overflow-auto rounded-lg border bg-background p-3 text-xs">
                  <div dangerouslySetInnerHTML={{ __html: c.body_html }} />
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Recipients</span>
                <span className="text-xs text-muted-foreground">{recipients.data?.length ?? 0} total</span>
              </div>
              {recipients.isLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : !recipients.data?.length ? (
                <div className="rounded-lg border bg-secondary/30 p-3 text-xs text-muted-foreground">
                  No recipients yet. Send the campaign to populate this list.
                </div>
              ) : (
                <div className="max-h-64 overflow-auto rounded-lg border">
                  {recipients.data.slice(0, 100).map((r) => (
                    <div key={r.id} className="flex items-center justify-between border-t px-3 py-2 text-xs first:border-0">
                      <span className="truncate">{r.recipient_email ?? r.recipient_phone ?? "—"}</span>
                      <Badge
                        variant={r.status === "sent" || r.status === "delivered" ? "secondary" : r.status === "failed" ? "destructive" : "outline"}
                        className="text-[9px]"
                      >
                        {r.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canManage && c.status !== "sent" && c.status !== "sending" && (
              <Button className="w-full gap-1.5" onClick={onSend}>
                <Send className="h-4 w-4" /> Send now
              </Button>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-background p-2">
      <div className="text-sm font-semibold">{value.toLocaleString()}</div>
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
    </div>
  );
}

// ==========================================================
// Audiences: live segment explorer
// ==========================================================

function AudienceExplorer() {
  const preview = usePreviewSegment();
  const [tags, setTags] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [hasEmail, setHasEmail] = useState(true);
  const [hasPhone, setHasPhone] = useState(false);

  const run = () =>
    preview.mutate({
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      min_score: minScore,
      has_email: hasEmail,
      has_phone: hasPhone,
    });

  const PRESETS = [
    { name: "All contacts with email", set: () => { setTags(""); setMinScore(0); setHasEmail(true); setHasPhone(false); } },
    { name: "VIP tag", set: () => { setTags("vip"); setMinScore(0); setHasEmail(true); setHasPhone(false); } },
    { name: "High-intent leads (score ≥ 70)", set: () => { setTags(""); setMinScore(70); setHasEmail(true); setHasPhone(false); } },
    { name: "SMS reachable", set: () => { setTags(""); setMinScore(0); setHasEmail(false); setHasPhone(true); } },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold">Build a segment</h3>
        </div>
        <Field label="Tags (comma-separated — any match)">
          <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="vip, trial-user" />
        </Field>
        <Field label={`Minimum lead score: ${minScore}`}>
          <Input type="range" min={0} max={100} value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={hasEmail} onCheckedChange={(v) => setHasEmail(!!v)} /> Must have email
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={hasPhone} onCheckedChange={(v) => setHasPhone(!!v)} /> Must have phone
        </label>
        <div className="flex gap-2 pt-2">
          <Button size="sm" onClick={run} disabled={preview.isPending}>
            {preview.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Preview audience"}
          </Button>
        </div>
        <div className="pt-2">
          <div className="text-xs font-medium text-muted-foreground">Quick presets</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button key={p.name} variant="outline" size="sm" onClick={() => { p.set(); }}>
                {p.name}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Matching contacts</h3>
          {preview.data && (
            <Badge variant="outline">{preview.data.count.toLocaleString()} total</Badge>
          )}
        </div>
        {preview.isPending ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : !preview.data ? (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            Configure a segment on the left and click Preview.
          </div>
        ) : preview.data.count === 0 ? (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            No contacts match this segment.
          </div>
        ) : (
          <div className="mt-3 divide-y">
            {preview.data.sample.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2 text-sm">
                <span className="truncate">{s.full_name}</span>
                <span className="text-xs text-muted-foreground">{s.email ?? s.phone ?? "—"}</span>
              </div>
            ))}
            {preview.data.count > preview.data.sample.length && (
              <div className="pt-2 text-xs text-muted-foreground">
                + {preview.data.count - preview.data.sample.length} more…
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

// ==========================================================
// Email settings panel
// ==========================================================

const PROVIDER_OPTIONS = [
  { value: "lovable", label: "Lovable Emails (built-in)" },
  { value: "resend", label: "Resend" },
  { value: "sendgrid", label: "SendGrid" },
  { value: "mailgun", label: "Mailgun" },
  { value: "ses", label: "Amazon SES" },
  { value: "smtp", label: "Custom SMTP" },
] as const;

function EmailSettingsPanel({ canManage }: { canManage: boolean }) {
  const settings = useEmailSettings();
  const update = useUpdateEmailSettings();
  const verify = useVerifyEmailDomain();
  const sendTest = useSendTestEmail();
  const { user } = useOrbit();

  const row = settings.data as any;
  const [provider, setProvider] = useState<string>(row?.provider ?? "lovable");
  const [fromName, setFromName] = useState<string>(row?.from_name ?? "");
  const [fromEmail, setFromEmail] = useState<string>(row?.from_email ?? "");
  const [domain, setDomain] = useState<string>(row?.domain ?? "");
  const [replyTo, setReplyTo] = useState<string>(row?.reply_to ?? "");
  const [testTo, setTestTo] = useState<string>(user?.email ?? "");
  const [testResult, setTestResult] = useState<any>(null);


  // Sync when data first arrives
  useMemo(() => {
    if (row) {
      setProvider(row.provider ?? "lovable");
      setFromName(row.from_name ?? "");
      setFromEmail(row.from_email ?? "");
      setDomain(row.domain ?? "");
      setReplyTo(row.reply_to ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  if (settings.isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const effectiveDomain = domain || (fromEmail ? fromEmail.split("@")[1] : "");

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Configuration */}
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold">Sender configuration</h3>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose an email provider and the identity your campaigns will send from.
        </p>

        <div className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Provider</Label>
            <Select value={provider} onValueChange={setProvider} disabled={!canManage}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDER_OPTIONS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">From name</Label>
              <Input
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="Orbit Chatbot"
                disabled={!canManage}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">From email</Label>
              <Input
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="hello@yourdomain.com"
                disabled={!canManage}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Sending domain</Label>
              <Input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="yourdomain.com"
                disabled={!canManage}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Reply-to (optional)</Label>
              <Input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="support@yourdomain.com"
                disabled={!canManage}
              />
            </div>
          </div>

          {canManage && (
            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                onClick={() =>
                  update.mutate({
                    provider: provider as any,
                    from_name: fromName || null,
                    from_email: fromEmail || null,
                    domain: domain || null,
                    reply_to: replyTo || null,
                  })
                }
                disabled={update.isPending}
              >
                {update.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save settings
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Verification */}
      <Card className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Domain authentication</h3>
          </div>
          {row?.verified ? (
            <Badge className="gap-1 bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/20">
              <CheckCircle2 className="h-3 w-3" /> Verified
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1">
              <XCircle className="h-3 w-3" /> Unverified
            </Badge>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Add these records at your DNS host for{" "}
          <span className="font-mono">{effectiveDomain || "your domain"}</span>. Verification is
          usually done within a few minutes; some registrars can take up to 24 hours.
        </p>

        <div className="mt-4 space-y-2">
          <DnsCheckRow label="MX (mail exchanger)" ok={!!row?.mx_ok} required />
          <DnsCheckRow label="SPF (v=spf1)" ok={!!row?.spf_ok} required />
          <DnsCheckRow
            label={`DKIM${row?.dkim_selector ? ` (${row.dkim_selector})` : ""}`}
            ok={!!row?.dkim_ok}
            required
          />
          <DnsCheckRow label="DMARC (recommended)" ok={!!row?.dmarc_ok} />
        </div>

        <DnsRecordsBlock provider={provider} domain={effectiveDomain} />
        <DnsTroubleshootingBlock provider={provider} />

        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {row?.last_checked_at
              ? `Last checked ${new Date(row.last_checked_at).toLocaleString()}`
              : "Never checked"}
          </span>
          {canManage && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => verify.mutate()}
              disabled={verify.isPending || !effectiveDomain}
            >
              {verify.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Verify now
            </Button>
          )}
        </div>

        {row?.last_check_error && (
          <div className="mt-2 text-xs text-destructive">{row.last_check_error}</div>
        )}
      </Card>

      {/* Test send */}
      <Card className="p-5 md:col-span-2">
        <div className="flex items-center gap-2">
          <Send className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold">Send test email</h3>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Send a sample message using the current sender configuration to confirm delivery.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Input
            type="email"
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder="you@example.com"
            className="sm:max-w-sm"
            disabled={sendTest.isPending}
          />
          <Button
            onClick={async () => {
              setTestResult(null);
              try {
                const r = await sendTest.mutateAsync(testTo);
                setTestResult({ ...r, at: new Date().toISOString() });
              } catch (e: any) {
                setTestResult({ ok: false, status: "failed", message: e?.message ?? "Send failed", at: new Date().toISOString() });
              }
            }}
            disabled={!testTo || sendTest.isPending}
            className="gap-1.5"
          >
            {sendTest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send test
          </Button>
        </div>

        {testResult && (
          <div
            className={cn(
              "mt-4 rounded-md border p-3 text-sm",
              testResult.status === "queued"
                ? "border-emerald-500/30 bg-emerald-500/10"
                : testResult.status === "simulated"
                  ? "border-amber-500/30 bg-amber-500/10"
                  : "border-destructive/30 bg-destructive/10",
            )}
          >
            <div className="flex items-center gap-2 font-medium">
              {testResult.status === "queued" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : testResult.status === "simulated" ? (
                <Shield className="h-4 w-4 text-amber-600" />
              ) : (
                <XCircle className="h-4 w-4 text-destructive" />
              )}
              <span className="capitalize">{testResult.status}</span>
              <Badge variant="outline" className="ml-auto text-[10px]">
                {testResult.latency_ms ?? 0} ms
              </Badge>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">{testResult.message}</div>
            <div className="mt-2 grid gap-1 text-[11px] text-muted-foreground sm:grid-cols-3">
              <div>Recipient: <span className="font-mono">{testResult.recipient ?? testTo}</span></div>
              <div>Provider: <span className="font-mono">{testResult.provider ?? "—"}</span></div>
              <div>
                Sent: <span className="font-mono">{new Date(testResult.at).toLocaleTimeString()}</span>
              </div>
            </div>
            {testResult.message_id && (
              <div className="mt-1 text-[11px] text-muted-foreground">
                Message ID: <span className="font-mono">{testResult.message_id}</span>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}


function DnsCheckRow({ label, ok, required }: { label: string; ok: boolean; required?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
      <span className="flex items-center gap-2">
        {label}
        {required && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
            Required
          </span>
        )}
      </span>
      {ok ? (
        <span className="flex items-center gap-1 text-xs text-emerald-600">
          <CheckCircle2 className="h-3.5 w-3.5" /> Found
        </span>
      ) : (
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <XCircle className="h-3.5 w-3.5" /> Missing
        </span>
      )}
    </div>
  );
}

/* ─── DNS records the user must add (per provider) ─── */
type DnsRec = { type: string; host: string; value: string; ttl?: string; note?: string };

function providerDnsRecords(provider: string, domain: string): DnsRec[] {
  const d = domain || "yourdomain.com";
  const dmarc: DnsRec = {
    type: "TXT",
    host: `_dmarc.${d}`,
    value: `v=DMARC1; p=none; rua=mailto:dmarc@${d}; adkim=r; aspf=r`,
    note: "DMARC policy (start with p=none, tighten later)",
  };
  switch (provider) {
    case "resend":
      return [
        { type: "MX", host: `send.${d}`, value: "10 feedback-smtp.us-east-1.amazonses.com", note: "Return-path MX" },
        { type: "TXT", host: `send.${d}`, value: '"v=spf1 include:amazonses.com ~all"', note: "SPF" },
        {
          type: "TXT",
          host: `resend._domainkey.${d}`,
          value: '"p=…"  ← paste the exact TXT value shown in your Resend dashboard',
          note: "DKIM (Resend generates this per domain)",
        },
        dmarc,
      ];
    case "sendgrid":
      return [
        { type: "CNAME", host: `em1234.${d}`, value: "u1234567.wl.sendgrid.net", note: "Link branding (values from SendGrid)" },
        { type: "CNAME", host: `s1._domainkey.${d}`, value: "s1.domainkey.u1234567.wl.sendgrid.net", note: "DKIM 1" },
        { type: "CNAME", host: `s2._domainkey.${d}`, value: "s2.domainkey.u1234567.wl.sendgrid.net", note: "DKIM 2" },
        { type: "TXT", host: d, value: '"v=spf1 include:sendgrid.net ~all"', note: "SPF" },
        dmarc,
      ];
    case "mailgun":
      return [
        { type: "MX", host: d, value: "10 mxa.mailgun.org", note: "Mailgun MX #1" },
        { type: "MX", host: d, value: "10 mxb.mailgun.org", note: "Mailgun MX #2" },
        { type: "TXT", host: d, value: '"v=spf1 include:mailgun.org ~all"', note: "SPF" },
        { type: "TXT", host: `mailgun._domainkey.${d}`, value: '"k=rsa; p=…"  ← from Mailgun dashboard', note: "DKIM" },
        dmarc,
      ];
    case "ses":
      return [
        { type: "TXT", host: d, value: '"v=spf1 include:amazonses.com ~all"', note: "SPF" },
        { type: "CNAME", host: `xxx._domainkey.${d}`, value: "xxx.dkim.amazonses.com", note: "DKIM 1 (from AWS SES)" },
        { type: "CNAME", host: `yyy._domainkey.${d}`, value: "yyy.dkim.amazonses.com", note: "DKIM 2" },
        { type: "CNAME", host: `zzz._domainkey.${d}`, value: "zzz.dkim.amazonses.com", note: "DKIM 3" },
        dmarc,
      ];
    case "smtp":
      return [
        { type: "MX", host: d, value: `10 mail.${d}`, note: "Point to your mail server" },
        { type: "TXT", host: d, value: `"v=spf1 mx a ip4:YOUR.SMTP.IP ~all"`, note: "SPF" },
        { type: "TXT", host: `default._domainkey.${d}`, value: '"v=DKIM1; k=rsa; p=…"', note: "DKIM public key" },
        dmarc,
      ];
    case "lovable":
    default:
      return [
        { type: "MX", host: d, value: `10 mail.${d}`, note: "Inbound / return path" },
        { type: "TXT", host: d, value: '"v=spf1 include:_spf.lovable.dev ~all"', note: "SPF — authorises Orbit to send" },
        { type: "TXT", host: `orbit._domainkey.${d}`, value: '"v=DKIM1; k=rsa; p=…"  ← we generate this key for you', note: "DKIM signing key" },
        dmarc,
      ];
  }
}

function DnsRecordsBlock({ provider, domain }: { provider: string; domain: string }) {
  const records = providerDnsRecords(provider, domain);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500);
    } catch {
      /* ignore */
    }
  };
  return (
    <div className="mt-4 space-y-2">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        DNS records to add
      </div>
      <div className="rounded-md border">
        {records.map((r, i) => {
          const id = `${r.type}-${r.host}-${i}`;
          return (
            <div
              key={id}
              className={cn(
                "grid grid-cols-[64px_1fr_auto] gap-2 px-3 py-2 text-[11px]",
                i > 0 && "border-t",
              )}
            >
              <div className="font-mono font-semibold uppercase text-primary">{r.type}</div>
              <div className="min-w-0 space-y-0.5">
                <div className="truncate font-mono">
                  <span className="text-muted-foreground">Host:</span> {r.host}
                </div>
                <div className="truncate font-mono">
                  <span className="text-muted-foreground">Value:</span> {r.value}
                </div>
                {r.note && <div className="text-[10px] text-muted-foreground">{r.note}</div>}
              </div>
              <div className="flex items-start gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[10px]"
                  onClick={() => copy(`${id}-host`, r.host)}
                >
                  {copied === `${id}-host` ? "Copied" : "Copy host"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[10px]"
                  onClick={() => copy(`${id}-val`, r.value.replace(/^"|"$/g, ""))}
                >
                  {copied === `${id}-val` ? "Copied" : "Copy value"}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="text-[11px] text-muted-foreground">
        Log in to your DNS host (Cloudflare, Namecheap, GoDaddy, Route 53…), add each record above,
        then press <span className="font-medium text-foreground">Verify now</span>. Values marked
        with <span className="font-mono">…</span> come from your provider's dashboard.
      </div>
    </div>
  );
}

/* ─── DNS troubleshooting guide ─── */
function DnsTroubleshootingBlock({ provider }: { provider: string }) {
  const tips: { icon: LucideIcon; title: string; body: React.ReactNode }[] = [
    {
      icon: AlertCircle,
      title: "Wrong host / name field",
      body: (
        <>
          Most DNS hosts expect only the subdomain as the host/name, not the full domain. For example,
          use <code className="font-mono text-foreground">resend._domainkey</code> instead of{" "}
          <code className="font-mono text-foreground">resend._domainkey.yourdomain.com</code>. If your
          provider auto-fills the root, remove the duplicate domain.
        </>
      ),
    },
    {
      icon: AlertCircle,
      title: "Wrong DKIM selector",
      body: (
        <>
          The selector must match exactly what your provider shows. Common selectors are{" "}
          <code className="font-mono text-foreground">resend</code>,{" "}
          <code className="font-mono text-foreground">default</code>,{" "}
          <code className="font-mono text-foreground">s1</code>/<code className="font-mono text-foreground">s2</code>,
          or long SES strings like <code className="font-mono text-foreground">abc123def._domainkey</code>.
          Pasting the wrong selector is the #1 reason DKIM fails.
        </>
      ),
    },
    {
      icon: Clock,
      title: "TTL / propagation delay",
      body: (
        <>
          DNS changes are not instant. Lower the TTL to 300 seconds before you add records, then wait
          5–15 minutes and click <span className="font-medium text-foreground">Verify now</span> again.
          Some registrars cache records for up to 24 hours, so re-check after a few hours if the first
          attempt fails.
        </>
      ),
    },
    {
      icon: AlertCircle,
      title: "Quotation marks & multiple SPF records",
      body: (
        <>
          TXT values should be one continuous string. If your DNS host wraps the value in quotes, leave
          them as one entry. Never create two separate SPF records — merge them into one, e.g.{" "}
          <code className="font-mono text-foreground">
            v=spf1 include:amazonses.com include:sendgrid.net ~all
          </code>
          .
        </>
      ),
    },
    {
      icon: AlertCircle,
      title: "DMARC syntax",
      body: (
        <>
          Start with a relaxed policy:{" "}
          <code className="font-mono text-foreground">
            v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com; adkim=r; aspf=r
          </code>
          . A missing <code className="font-mono text-foreground">v=DMARC1</code> or malformed semicolons
          will make the record invalid.
        </>
      ),
    },
  ];

  return (
    <div className="mt-4 rounded-md border bg-muted/30 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <AlertCircle className="h-4 w-4 text-primary" />
        Common DNS mistakes & fixes
      </div>
      <ul className="mt-3 space-y-3">
        {tips.map((t, i) => (
          <li key={i} className="flex gap-2.5 text-xs">
            <t.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="space-y-0.5">
              <div className="font-medium text-foreground">{t.title}</div>
              <div className="text-muted-foreground">{t.body}</div>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 text-[11px] text-muted-foreground">
        Still stuck? Change one record at a time, wait for the TTL to expire, then run another verification.
        Most providers also have a “DNS lookup” or “domain verification” page in their own dashboard you
        can cross-check.
      </div>
    </div>
  );
}


/* ─── Mailing address panel (CAN-SPAM footer) ─── */
function MailingAddressPanel({ canManage }: { canManage: boolean }) {
  const wsId = useWorkspaceId();
  const { data: row } = useWorkspaceBranding(wsId);
  const update = useUpdateWorkspaceBranding();
  const [form, setForm] = useState({
    company_legal_name: "",
    mailing_address_line1: "",
    mailing_address_line2: "",
    mailing_city: "",
    mailing_state: "",
    mailing_postal_code: "",
    mailing_country: "",
  });
  const hydrated = useRef(false);
  useEffect(() => {
    if (!row || hydrated.current) return;
    hydrated.current = true;
    const r = row as any;
    setForm({
      company_legal_name: r.company_legal_name ?? "",
      mailing_address_line1: r.mailing_address_line1 ?? "",
      mailing_address_line2: r.mailing_address_line2 ?? "",
      mailing_city: r.mailing_city ?? "",
      mailing_state: r.mailing_state ?? "",
      mailing_postal_code: r.mailing_postal_code ?? "",
      mailing_country: r.mailing_country ?? "",
    });
  }, [row]);

  const complete =
    form.company_legal_name &&
    form.mailing_address_line1 &&
    form.mailing_city &&
    form.mailing_country;

  return (
    <Card className="p-5 md:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold">Sender mailing address</h3>
        </div>
        {complete ? (
          <Badge className="gap-1 bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" /> Complete
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1 text-amber-600">
            <XCircle className="h-3 w-3" /> Required for bulk email
          </Badge>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        This address appears in the footer of every bulk email you send. Required by CAN-SPAM,
        CASL, and most inbox providers before large sends are accepted.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label>Legal / business name</Label>
          <Input
            value={form.company_legal_name}
            onChange={(e) => setForm((s) => ({ ...s, company_legal_name: e.target.value }))}
            placeholder="Orbit Technologies Ltd."
            disabled={!canManage}
          />
        </div>
        <div className="sm:col-span-2">
          <Label>Address line 1</Label>
          <Input
            value={form.mailing_address_line1}
            onChange={(e) => setForm((s) => ({ ...s, mailing_address_line1: e.target.value }))}
            placeholder="House 12, Road 5"
            disabled={!canManage}
          />
        </div>
        <div className="sm:col-span-2">
          <Label>Address line 2 (optional)</Label>
          <Input
            value={form.mailing_address_line2}
            onChange={(e) => setForm((s) => ({ ...s, mailing_address_line2: e.target.value }))}
            placeholder="Suite 400"
            disabled={!canManage}
          />
        </div>
        <div>
          <Label>City</Label>
          <Input
            value={form.mailing_city}
            onChange={(e) => setForm((s) => ({ ...s, mailing_city: e.target.value }))}
            placeholder="Dhaka"
            disabled={!canManage}
          />
        </div>
        <div>
          <Label>State / Division</Label>
          <Input
            value={form.mailing_state}
            onChange={(e) => setForm((s) => ({ ...s, mailing_state: e.target.value }))}
            placeholder="Dhaka"
            disabled={!canManage}
          />
        </div>
        <div>
          <Label>Postal code</Label>
          <Input
            value={form.mailing_postal_code}
            onChange={(e) => setForm((s) => ({ ...s, mailing_postal_code: e.target.value }))}
            placeholder="1207"
            disabled={!canManage}
          />
        </div>
        <div>
          <Label>Country</Label>
          <Input
            value={form.mailing_country}
            onChange={(e) => setForm((s) => ({ ...s, mailing_country: e.target.value }))}
            placeholder="Bangladesh"
            disabled={!canManage}
          />
        </div>
      </div>

      {canManage && (
        <div className="mt-4 flex justify-end">
          <Button
            size="sm"
            onClick={() => wsId && update.mutate({ workspaceId: wsId, ...form })}
            disabled={!wsId || update.isPending}
          >
            {update.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Save address
          </Button>
        </div>
      )}
    </Card>
  );
}



/* ─── Senders panel ─── */
function SendersPanel({ canManage }: { canManage: boolean }) {
  const wsId = useWorkspaceId();
  const { data: senders = [], isLoading } = useSenders(wsId);
  const upsert = useUpsertSender();
  const del = useDeleteSender();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{
    from_name: string;
    from_email: string;
    reply_to: string;
    is_default: boolean;
    provider: "" | "resend" | "sendgrid" | "mailgun" | "postmark" | "ses" | "brevo" | "mailtrap" | "smtp";
  }>({ from_name: "", from_email: "", reply_to: "", is_default: false, provider: "" });

  return (
    <Card>
      <div className="flex items-center justify-between border-b p-3">
        <div>
          <div className="text-sm font-semibold">Verified senders</div>
          <div className="text-xs text-muted-foreground">
            Add "From" identities your workspace can send bulk email from.
          </div>
        </div>
        {canManage && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add sender
          </Button>
        )}
      </div>

      <div className="divide-y">
        {isLoading && <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>}
        {!isLoading && senders.length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No senders yet. Add one to start sending campaigns.
          </div>
        )}
        {senders.map((s: any) => (
          <div key={s.id} className="flex items-center justify-between gap-3 p-3 text-sm">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-medium">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                {s.from_name} &lt;{s.from_email}&gt;
                {s.is_default && <Badge variant="secondary" className="ml-1 text-[10px]">Default</Badge>}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {s.reply_to ? `Reply-to: ${s.reply_to} · ` : ""}Status: {s.verification_status}
                {s.provider ? ` · Provider: ${s.provider}` : ""}
              </div>
            </div>
            {canManage && wsId && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => del.mutate({ id: s.id, workspaceId: wsId })}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add sender</DialogTitle>
            <DialogDescription>
              Emails will appear to come from this address. Use a domain you control.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>From name</Label>
              <Input value={form.from_name} onChange={(e) => setForm((s) => ({ ...s, from_name: e.target.value }))} />
            </div>
            <div>
              <Label>From email</Label>
              <Input type="email" value={form.from_email} onChange={(e) => setForm((s) => ({ ...s, from_email: e.target.value }))} />
            </div>
            <div>
              <Label>Reply-to (optional)</Label>
              <Input type="email" value={form.reply_to} onChange={(e) => setForm((s) => ({ ...s, reply_to: e.target.value }))} />
            </div>
            <div>
              <Label>Sending provider (optional override)</Label>
              <Select
                value={form.provider || "__default__"}
                onValueChange={(v) => setForm((s) => ({ ...s, provider: v === "__default__" ? "" : (v as typeof s.provider) }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">Use platform default</SelectItem>
                  <SelectItem value="resend">Resend</SelectItem>
                  <SelectItem value="sendgrid">SendGrid</SelectItem>
                  <SelectItem value="mailgun">Mailgun</SelectItem>
                  <SelectItem value="postmark">Postmark</SelectItem>
                  <SelectItem value="ses">Amazon SES</SelectItem>
                  <SelectItem value="brevo">Brevo</SelectItem>
                  <SelectItem value="mailtrap">Mailtrap</SelectItem>
                  <SelectItem value="smtp">Custom SMTP</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Route emails from this sender through a specific provider. Leave as default to use the workspace/platform primary.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm((s) => ({ ...s, is_default: e.target.checked }))}
              />
              Make this the default sender
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={!wsId || !form.from_name || !form.from_email || upsert.isPending}
              onClick={async () => {
                if (!wsId) return;
                const { provider, ...rest } = form;
                await upsert.mutateAsync({
                  workspaceId: wsId,
                  ...rest,
                  provider: provider ? provider : null,
                });
                setForm({ from_name: "", from_email: "", reply_to: "", is_default: false, provider: "" });
                setOpen(false);
              }}
            >
              {upsert.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ─── Suppressions panel ─── */
function SuppressionsPanel({ canManage }: { canManage: boolean }) {
  const wsId = useWorkspaceId();
  const [search, setSearch] = useState("");
  const { data: rows = [], isLoading } = useSuppressions(wsId, search || undefined);
  const add = useAddSuppression();
  const remove = useRemoveSuppression();
  const [email, setEmail] = useState("");

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="mr-auto">
          <div className="text-sm font-semibold">Suppression list</div>
          <div className="text-xs text-muted-foreground">
            Bounced, complained, and unsubscribed addresses. Campaigns skip these automatically.
          </div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            className="h-8 w-56 pl-7 text-xs"
            placeholder="Search email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {canManage && (
        <div className="flex items-center gap-2 border-b bg-muted/30 p-3">
          <Input
            className="h-8 max-w-xs text-xs"
            placeholder="Add email to suppress"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button
            size="sm"
            disabled={!wsId || !email || add.isPending}
            onClick={async () => {
              if (!wsId) return;
              await add.mutateAsync({ workspaceId: wsId, email, reason: "manual" });
              setEmail("");
            }}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add
          </Button>
        </div>
      )}

      <div className="divide-y">
        {isLoading && <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>}
        {!isLoading && rows.length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">No suppressed addresses.</div>
        )}
        {rows.map((r: any) => (
          <div key={r.id} className="flex items-center justify-between gap-3 p-3 text-sm">
            <div className="min-w-0">
              <div className="truncate font-mono">{r.email}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {r.reason}{r.source ? ` · ${r.source}` : ""}
              </div>
            </div>
            {canManage && wsId && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove.mutate({ id: r.id, workspaceId: wsId })}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
