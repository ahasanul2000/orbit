import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Play, Pause, Trash2, Mail, Timer, ChevronRight, Zap, Users, RefreshCw, Sparkles, Rocket, ShoppingCart, Heart, PartyPopper, MessageSquare, FileText } from "lucide-react";
import { JOURNEY_TEMPLATES, templateToFormSteps, type JourneyTemplate } from "@/lib/journey-templates";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  listJourneys, upsertJourney, getJourney, deleteJourney,
  listEnrollments, enrollContact, cancelEnrollment, processJourneysNow,
} from "@/lib/journeys.functions";

export const Route = createFileRoute("/_app/journeys")({
  head: () => ({
    meta: [
      { title: "Email Journeys — Orbit Chatbot" },
      { name: "description", content: "Drip campaigns and triggered email flows." },
    ],
  }),
  component: JourneysPage,
});

type Step = {
  step_order: number;
  step_type: "email" | "wait" | "condition";
  delay_minutes: number;
  subject: string | null;
  body_html: string | null;
  body_text: string | null;
  condition: unknown;
};

type Journey = {
  id: string;
  name: string;
  description: string | null;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  from_name: string | null;
  from_email: string | null;
  reply_to: string | null;
  status: "draft" | "active" | "paused" | "archived";
  enrolled_count: number;
  completed_count: number;
  created_at: string;
  steps?: Step[];
};

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  draft: "bg-muted text-muted-foreground",
  paused: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  archived: "bg-muted/50 text-muted-foreground",
};

function JourneysPage() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();

  const listFn = useServerFn(listJourneys);
  const processFn = useServerFn(processJourneysNow);

  const { data: rawJourneys = [], isLoading } = useQuery({
    queryKey: ["journeys", workspaceId],
    queryFn: () => listFn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
  const journeys = rawJourneys as unknown as Journey[];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pickingTemplate, setPickingTemplate] = useState(false);
  const [templateSeed, setTemplateSeed] = useState<JourneyTemplate | null>(null);
  const [viewingEnrollments, setViewingEnrollments] = useState<Journey | null>(null);

  const processMut = useMutation({
    mutationFn: () => processFn({ data: { workspaceId: workspaceId! } }),
    onSuccess: (r) => {
      toast.success(`Processed ${r.processed} · sent ${r.sent} · failed ${r.failed}`);
      qc.invalidateQueries({ queryKey: ["journeys", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <PageShell
      title="Email Journeys"
      description="Automated drip sequences and triggered email flows."
      actions={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => processMut.mutate()} disabled={processMut.isPending}>
            <RefreshCw className={`h-4 w-4 ${processMut.isPending ? "animate-spin" : ""}`} />
            Run now
          </Button>
          <Button size="sm" onClick={() => setPickingTemplate(true)}>
            <Plus className="h-4 w-4" /> New journey
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3 mb-6">
        <StatCard label="Active journeys" value={journeys.filter((j: Journey) => j.status === "active").length} icon={Zap} />
        <StatCard label="Total enrolled" value={journeys.reduce((a: number, j: Journey) => a + (j.enrolled_count ?? 0), 0)} icon={Users} />
        <StatCard label="Completed" value={journeys.reduce((a: number, j: Journey) => a + (j.completed_count ?? 0), 0)} icon={Mail} />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : journeys.length === 0 ? (
        <EmptyState onCreate={() => setPickingTemplate(true)} />
      ) : (
        <div className="grid gap-3">
          {journeys.map((j: Journey) => (
            <JourneyCard
              key={j.id}
              journey={j}
              onEdit={() => setEditingId(j.id)}
              onEnrollments={() => setViewingEnrollments(j)}
            />
          ))}
        </div>
      )}

      {pickingTemplate && (
        <TemplatePickerDialog
          onClose={() => setPickingTemplate(false)}
          onPick={(tpl) => {
            setPickingTemplate(false);
            setTemplateSeed(tpl);
            setCreating(true);
          }}
        />
      )}

      {(creating || editingId) && workspaceId && (
        <JourneyEditor
          workspaceId={workspaceId}
          journeyId={editingId ?? undefined}
          initialTemplate={templateSeed ?? undefined}
          onClose={() => { setCreating(false); setEditingId(null); setTemplateSeed(null); }}
        />
      )}
      {viewingEnrollments && workspaceId && (
        <EnrollmentsDialog
          workspaceId={workspaceId}
          journey={viewingEnrollments}
          onClose={() => setViewingEnrollments(null)}
        />
      )}
    </PageShell>
  );
}

const TEMPLATE_ICONS: Record<string, any> = {
  Sparkles, Rocket, ShoppingCart, Heart, PartyPopper, MessageSquare, FileText,
};

const CATEGORY_LABEL: Record<string, string> = {
  onboarding: "Onboarding",
  sales: "Sales",
  retention: "Retention",
  feedback: "Feedback",
};

function TemplatePickerDialog({
  onClose, onPick,
}: { onClose: () => void; onPick: (tpl: JourneyTemplate | null) => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Choose a starting point</DialogTitle>
          <DialogDescription>
            Pick a pre-built journey — you can edit every subject line, delay and email body before activating.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2 mt-2">
          <button
            onClick={() => onPick(null)}
            className="text-left rounded-lg border border-dashed p-4 hover:border-primary hover:bg-muted/30 transition"
          >
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-md bg-muted flex items-center justify-center">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium">Start from blank</p>
                <p className="text-xs text-muted-foreground">Build a journey from scratch</p>
              </div>
            </div>
          </button>

          {JOURNEY_TEMPLATES.map((t) => {
            const Icon = TEMPLATE_ICONS[t.icon] ?? Mail;
            const emailCount = t.steps.filter((s) => s.step_type === "email").length;
            return (
              <button
                key={t.id}
                onClick={() => onPick(t)}
                className="text-left rounded-lg border p-4 hover:border-primary hover:bg-muted/30 transition"
              >
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium">{t.name}</p>
                      <Badge variant="secondary" className="text-[10px]">{CATEGORY_LABEL[t.category]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{t.description}</p>
                    <p className="text-[11px] text-muted-foreground mt-2">
                      {emailCount} email{emailCount === 1 ? "" : "s"} · trigger: <code className="bg-muted px-1 rounded">{t.trigger_type}</code>
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StatCard({ label, value, icon: Icon }: { label: string; value: number; icon: any }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold mt-1">{value}</p>
        </div>
        <Icon className="h-8 w-8 text-primary/40" />
      </CardContent>
    </Card>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <Card>
      <CardContent className="p-12 text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          <Zap className="h-6 w-6 text-primary" />
        </div>
        <h3 className="font-semibold text-lg">No journeys yet</h3>
        <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
          Journeys let you send a sequence of emails triggered by user actions — welcome series,
          onboarding, re-engagement, and more.
        </p>
        <Button className="mt-4" onClick={onCreate}>
          <Plus className="h-4 w-4" /> Create your first journey
        </Button>
      </CardContent>
    </Card>
  );
}

function JourneyCard({
  journey, onEdit, onEnrollments,
}: { journey: Journey; onEdit: () => void; onEnrollments: () => void }) {
  return (
    <Card className="hover:shadow-elevated transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold truncate">{journey.name}</h3>
              <Badge variant="outline" className={STATUS_STYLE[journey.status]}>{journey.status}</Badge>
              <Badge variant="secondary" className="gap-1">
                <Zap className="h-3 w-3" /> {journey.trigger_type}
              </Badge>
            </div>
            {journey.description && (
              <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{journey.description}</p>
            )}
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <span>{journey.enrolled_count} enrolled</span>
              <span>{journey.completed_count} completed</span>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={onEnrollments}>
              <Users className="h-4 w-4" /> Enrollments
            </Button>
            <Button variant="outline" size="sm" onClick={onEdit}>Edit</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function JourneyEditor({
  workspaceId, journeyId, initialTemplate, onClose,
}: { workspaceId: string; journeyId?: string; initialTemplate?: JourneyTemplate; onClose: () => void }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getJourney);
  const upsertFn = useServerFn(upsertJourney);
  const deleteFn = useServerFn(deleteJourney);

  const { data: existing } = useQuery({
    queryKey: ["journey", journeyId],
    queryFn: () => getFn({ data: { workspaceId, id: journeyId! } }),
    enabled: !!journeyId,
  });

  const [form, setForm] = useState<Partial<Journey> & { steps: Step[] }>(() => {
    if (initialTemplate) {
      return {
        name: initialTemplate.name,
        description: initialTemplate.description,
        trigger_type: initialTemplate.trigger_type,
        status: "draft",
        from_name: "", from_email: "", reply_to: "",
        trigger_config: initialTemplate.trigger_config ?? {},
        steps: templateToFormSteps(initialTemplate) as Step[],
      };
    }
    return {
      name: "", description: "", trigger_type: "manual", status: "draft",
      from_name: "", from_email: "", reply_to: "", trigger_config: {},
      steps: [{ step_order: 0, step_type: "email", delay_minutes: 0, subject: "", body_html: "", body_text: "", condition: null }],
    };
  });

  useEffect(() => {
    if (existing && journeyId) {
      const e = existing as any;
      setForm({
        name: e.name || "", description: e.description || "",
        trigger_type: e.trigger_type || "manual", status: (e.status || "draft") as Journey["status"],
        from_name: e.from_name || "", from_email: e.from_email || "",
        reply_to: e.reply_to || "", trigger_config: (typeof e.trigger_config === "object" && e.trigger_config) ? e.trigger_config : {},
        steps: (e.steps?.length ? e.steps : [{ step_order: 0, step_type: "email", delay_minutes: 0, subject: "", body_html: "", body_text: "", condition: null }]) as Step[],
      });
    }
  }, [existing, journeyId]);

  const save = useMutation({
    mutationFn: (status?: Journey["status"]) => upsertFn({
      data: {
        workspaceId, id: journeyId,
        name: form.name || "Untitled journey",
        description: form.description || null,
        trigger_type: (form.trigger_type as any) ?? "manual",
        trigger_config: form.trigger_config ?? {},
        from_name: form.from_name || null,
        from_email: form.from_email || null,
        reply_to: form.reply_to || null,
        status: status ?? (form.status as any) ?? "draft",
        steps: form.steps.map((s, i) => ({ ...s, step_order: i })),
      } as never,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journeys", workspaceId] });
      toast.success("Journey saved");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: () => deleteFn({ data: { workspaceId, id: journeyId! } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journeys", workspaceId] });
      toast.success("Journey deleted");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addStep = () => setForm((f) => ({
    ...f, steps: [...f.steps, {
      step_order: f.steps.length, step_type: "email", delay_minutes: 60,
      subject: "", body_html: "", body_text: "", condition: null,
    }],
  }));
  const removeStep = (i: number) => setForm((f) => ({ ...f, steps: f.steps.filter((_, idx) => idx !== i) }));
  const updateStep = (i: number, patch: Partial<Step>) => setForm((f) => ({
    ...f, steps: f.steps.map((s, idx) => idx === i ? { ...s, ...patch } : s),
  }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{journeyId ? "Edit journey" : "New journey"}</DialogTitle>
          <DialogDescription>
            Configure the trigger and email sequence. Steps run in order with delays between them.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="basics">
          <TabsList>
            <TabsTrigger value="basics">Basics</TabsTrigger>
            <TabsTrigger value="trigger">Trigger</TabsTrigger>
            <TabsTrigger value="steps">Steps ({form.steps.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="basics" className="space-y-4 mt-4">
            <div>
              <Label>Name</Label>
              <Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Welcome series" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What this journey does" rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>From name</Label>
                <Input value={form.from_name ?? ""} onChange={(e) => setForm({ ...form, from_name: e.target.value })} />
              </div>
              <div>
                <Label>From email (verified sender)</Label>
                <Input type="email" value={form.from_email ?? ""} onChange={(e) => setForm({ ...form, from_email: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Reply-to</Label>
              <Input type="email" value={form.reply_to ?? ""} onChange={(e) => setForm({ ...form, reply_to: e.target.value })} />
            </div>
          </TabsContent>

          <TabsContent value="trigger" className="space-y-4 mt-4">
            <div>
              <Label>Trigger type</Label>
              <Select value={form.trigger_type ?? "manual"}
                onValueChange={(v) => setForm({ ...form, trigger_type: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual — enroll from Contacts or API</SelectItem>
                  <SelectItem value="signup">Signup — new contact added</SelectItem>
                  <SelectItem value="event">Event — external webhook</SelectItem>
                  <SelectItem value="tag_added">Tag added to contact</SelectItem>
                  <SelectItem value="segment">Segment — auto-enroll matching contacts</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.trigger_type === "event" && (
              <div>
                <Label>Event name</Label>
                <Input
                  value={(form.trigger_config as any)?.event_name ?? ""}
                  onChange={(e) => setForm({ ...form, trigger_config: { ...(form.trigger_config ?? {}), event_name: e.target.value } })}
                  placeholder="e.g. purchase.completed" />
                <p className="text-xs text-muted-foreground mt-1">
                  POST to <code className="bg-muted px-1 rounded">/api/public/journeys/trigger</code> with an HMAC signature.
                </p>
              </div>
            )}
            {form.trigger_type === "tag_added" && (
              <div>
                <Label>Tag</Label>
                <Input
                  value={(form.trigger_config as any)?.tag ?? ""}
                  onChange={(e) => setForm({ ...form, trigger_config: { ...(form.trigger_config ?? {}), tag: e.target.value } })}
                  placeholder="vip" />
              </div>
            )}
            {form.trigger_type === "segment" && (
              <div>
                <Label>Segment ID</Label>
                <Input
                  value={(form.trigger_config as any)?.segment_id ?? ""}
                  onChange={(e) => setForm({ ...form, trigger_config: { ...(form.trigger_config ?? {}), segment_id: e.target.value } })}
                  placeholder="Paste segment UUID from Segments page" />
                <p className="text-xs text-muted-foreground mt-1">
                  Contacts matching the segment will auto-enroll on the next journey sync (runs every minute).
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="steps" className="space-y-3 mt-4">
            {form.steps.map((s, i) => (
              <Card key={i} className="border-l-4 border-l-primary">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <span className="text-muted-foreground">Step {i + 1}</span>
                      {s.step_type === "email" ? <Mail className="h-4 w-4" /> : <Timer className="h-4 w-4" />}
                    </CardTitle>
                    {form.steps.length > 1 && (
                      <Button variant="ghost" size="sm" onClick={() => removeStep(i)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Type</Label>
                      <Select value={s.step_type} onValueChange={(v) => updateStep(i, { step_type: v as any })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="email">Send email</SelectItem>
                          <SelectItem value="wait">Wait</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Delay before this step (minutes)</Label>
                      <Input type="number" min={0} value={s.delay_minutes}
                        onChange={(e) => updateStep(i, { delay_minutes: parseInt(e.target.value) || 0 })} />
                      <p className="text-xs text-muted-foreground mt-1">
                        {s.delay_minutes >= 1440 ? `${Math.round(s.delay_minutes / 1440)} days`
                          : s.delay_minutes >= 60 ? `${Math.round(s.delay_minutes / 60)} hours`
                          : `${s.delay_minutes} minutes`}
                      </p>
                    </div>
                  </div>
                  {s.step_type === "email" && (
                    <>
                      <div>
                        <Label>Subject</Label>
                        <Input value={s.subject ?? ""} onChange={(e) => updateStep(i, { subject: e.target.value })}
                          placeholder="Welcome to {{name}}!" />
                      </div>
                      <div>
                        <Label>HTML body</Label>
                        <Textarea value={s.body_html ?? ""} onChange={(e) => updateStep(i, { body_html: e.target.value })}
                          rows={6} className="font-mono text-xs"
                          placeholder="<p>Hi {{first_name}}, welcome!</p>" />
                        <p className="text-xs text-muted-foreground mt-1">
                          Personalization: <code>{"{{first_name}}"}</code>, <code>{"{{name}}"}</code>, <code>{"{{email}}"}</code>
                        </p>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            ))}
            <Button variant="outline" onClick={addStep} className="w-full">
              <Plus className="h-4 w-4" /> Add step
            </Button>
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2">
          {journeyId && (
            <Button variant="destructive" onClick={() => del.mutate()} disabled={del.isPending}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" onClick={() => save.mutate("draft")} disabled={save.isPending}>
            Save draft
          </Button>
          <Button onClick={() => save.mutate("active")} disabled={save.isPending}>
            <Play className="h-4 w-4" /> Save & activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EnrollmentsDialog({
  workspaceId, journey, onClose,
}: { workspaceId: string; journey: Journey; onClose: () => void }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listEnrollments);
  const enrollFn = useServerFn(enrollContact);
  const cancelFn = useServerFn(cancelEnrollment);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["enrollments", journey.id],
    queryFn: () => listFn({ data: { workspaceId, journeyId: journey.id } }),
  });

  const [email, setEmail] = useState("");

  const enroll = useMutation({
    mutationFn: () => enrollFn({ data: { workspaceId, journeyId: journey.id, email } }),
    onSuccess: () => {
      setEmail("");
      qc.invalidateQueries({ queryKey: ["enrollments", journey.id] });
      qc.invalidateQueries({ queryKey: ["journeys", workspaceId] });
      toast.success("Enrolled");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelEnr = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { workspaceId, id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["enrollments", journey.id] });
      toast.success("Cancelled");
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{journey.name} — Enrollments</DialogTitle>
          <DialogDescription>Manually enroll a contact, or review who's in the flow.</DialogDescription>
        </DialogHeader>

        {journey.status === "active" && (
          <div className="flex gap-2 mb-4">
            <Input type="email" placeholder="contact@example.com" value={email}
              onChange={(e) => setEmail(e.target.value)} />
            <Button onClick={() => enroll.mutate()} disabled={!email || enroll.isPending}>
              <Plus className="h-4 w-4" /> Enroll
            </Button>
          </div>
        )}

        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No enrollments yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Recipient</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Step</TableHead>
                <TableHead>Next run</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r: any) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.recipient_email}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={
                      r.status === "active" ? "bg-emerald-500/15 text-emerald-600"
                      : r.status === "completed" ? "bg-blue-500/15 text-blue-600"
                      : r.status === "failed" ? "bg-red-500/15 text-red-600"
                      : "bg-muted"
                    }>{r.status}</Badge>
                  </TableCell>
                  <TableCell>{r.current_step + 1}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.status === "active" ? new Date(r.next_run_at).toLocaleString() : "—"}
                  </TableCell>
                  <TableCell>
                    {r.status === "active" && (
                      <Button variant="ghost" size="sm" onClick={() => cancelEnr.mutate(r.id)}>
                        <Pause className="h-3 w-3" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}
