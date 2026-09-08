import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Filter,
  GitBranch,
  GripVertical,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Webhook,
  Zap,
} from "lucide-react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";



import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  useAutomationAnalytics,
  useAutomationQueue,
  useAutomationRuns,
  useAutomations,
  useCancelQueueItem,
  useCreateAutomation,
  useDeleteAutomation,
  useDuplicateAutomation,
  useExportAutomation,
  useImportAutomation,
  usePublishAutomation,
  useRestoreVersion,
  useRunAutomation,
  useRunDetail,
  useUpdateAutomation,
  useAutomationVersions,
  type AutomationGraph,
  type AutomationNode,
  type AutomationStatus,
} from "@/hooks/use-automations";
import { Switch } from "@/components/ui/switch";
import {
  useCreateWebhook,
  useDeleteWebhook,
  useRotateWebhookSecret,
  useSendOutboundWebhook,
  useToggleWebhook,
  useWebhookDeliveries,
  useWebhooks,
} from "@/hooks/use-webhooks";
import { toast } from "sonner";


export const Route = createFileRoute("/_app/automation")({
  head: () => ({ meta: [{ title: "Automation — Orbit Chatbot" }] }),
  component: AutomationPage,
});

/* -------------------------- Catalog -------------------------- */

const TRIGGERS: { type: string; label: string }[] = [
  { type: "contact_created", label: "Contact created" },
  { type: "message_received", label: "Message received" },
  { type: "deal_stage_changed", label: "Deal stage changed" },
  { type: "form_submitted", label: "Form submitted" },
  { type: "trial_started", label: "Trial started" },
  { type: "cart_abandoned", label: "Cart abandoned" },
  { type: "schedule", label: "On a schedule" },
];

const ACTIONS: { type: string; label: string }[] = [
  { type: "send_email", label: "Send email" },
  { type: "send_whatsapp", label: "Send WhatsApp" },
  { type: "send_sms", label: "Send SMS" },
  { type: "create_task", label: "Create task" },
  { type: "assign_user", label: "Assign to user" },
  { type: "tag_contact", label: "Tag contact" },
  { type: "ai_reply", label: "AI reply" },
  { type: "webhook", label: "Call webhook" },
  { type: "update_deal", label: "Update deal" },
  { type: "notify_slack", label: "Notify Slack" },
  { type: "notify_agent", label: "Notify agent (in-app)" },
  { type: "add_to_journey", label: "Add to journey" },
  { type: "remove_from_journey", label: "Remove from journey" },
  { type: "update_deal_stage", label: "Update deal stage" },
];

const CONDITIONS = [
  { type: "if_tag", label: "If contact has tag" },
  { type: "if_field", label: "If field equals" },
  { type: "if_channel", label: "If channel is" },
];

type Template = {
  name: string;
  description: string;
  category: "Sales" | "Support" | "Marketing" | "E-commerce" | "Ops" | "Onboarding";
  trigger_type: string;
  graph: AutomationGraph;
};

/** Helper: build a linear graph (each node connects to the next). */
function linear(nodes: AutomationNode[]): AutomationGraph {
  const edges: { from: string; to: string }[] = [];
  for (let i = 0; i < nodes.length - 1; i++) edges.push({ from: nodes[i].id, to: nodes[i + 1].id });
  return { nodes, edges };
}

const TEMPLATES: Template[] = [
  // ---- Onboarding ----
  {
    name: "Welcome new signup",
    description: "Greet new contacts with an email, tag them, and create a CS follow-up task.",
    category: "Onboarding",
    trigger_type: "contact_created",
    graph: linear([
      { id: "t", kind: "trigger", type: "contact_created", label: "Contact created" },
      { id: "a1", kind: "action", type: "send_email", label: "Send welcome email",
        config: { subject: "Welcome to our team, {{contact_name}}!", html: "<p>Hi {{contact_name}},</p><p>Thanks for joining. Reply to this email any time — we're here to help.</p>" } },
      { id: "a2", kind: "action", type: "tag_contact", label: "Tag: new-signup", config: { tag: "new-signup" } },
      { id: "a3", kind: "action", type: "create_task", label: "CS follow-up in 2 days",
        config: { title: "Say hi to {{contact_name}}", priority: "medium", due_in_days: 2 } },
    ]),
  },
  {
    name: "Trial → paid nurture",
    description: "7-day drip: welcome, feature highlights, case study, and AE outreach task.",
    category: "Onboarding",
    trigger_type: "trial_started",
    graph: linear([
      { id: "t", kind: "trigger", type: "trial_started", label: "Trial started" },
      { id: "a1", kind: "action", type: "send_email", label: "Day 0 — Welcome",
        config: { subject: "Your trial is live 🎉", html: "<p>Hi {{contact_name}}, here's how to get value in the first 5 minutes…</p>" } },
      { id: "w1", kind: "wait", type: "wait_days", label: "Wait 2 days", config: { minutes: 2880 } },
      { id: "a2", kind: "action", type: "send_email", label: "Feature spotlight",
        config: { subject: "The one feature customers love most", html: "<p>Hi {{contact_name}} — most teams see ROI from this…</p>" } },
      { id: "w2", kind: "wait", type: "wait_days", label: "Wait 3 days", config: { minutes: 4320 } },
      { id: "a3", kind: "action", type: "send_email", label: "Case study",
        config: { subject: "How Acme grew 3x with us", html: "<p>Real numbers, real story.</p>" } },
      { id: "a4", kind: "action", type: "create_task", label: "AE outreach",
        config: { title: "Call {{contact_name}} before trial ends", priority: "high", due_in_days: 1 } },
    ]),
  },

  // ---- Sales ----
  {
    name: "New lead → route to sales",
    description: "Notify Slack, tag as MQL, and assign a follow-up task within 1 hour.",
    category: "Sales",
    trigger_type: "form_submitted",
    graph: linear([
      { id: "t", kind: "trigger", type: "form_submitted", label: "Form submitted" },
      { id: "a1", kind: "action", type: "tag_contact", label: "Tag: MQL", config: { tag: "mql" } },
      { id: "a2", kind: "action", type: "notify_slack", label: "Ping #sales-leads",
        config: { webhook_url: "", text: "🔥 New lead: {{contact_name}} ({{contact_email}})" } },
      { id: "a3", kind: "action", type: "create_task", label: "Call within 1 hour",
        config: { title: "Call {{contact_name}} now", priority: "urgent", due_in_days: 0 } },
    ]),
  },
  {
    name: "High-value lead alert",
    description: "If lead score is high, send a personal email and notify the account exec.",
    category: "Sales",
    trigger_type: "contact_created",
    graph: {
      nodes: [
        { id: "t", kind: "trigger", type: "contact_created", label: "Contact created" },
        { id: "c", kind: "condition", type: "if_field", label: "If lead_score ≥ 70",
          config: { field: "lead_score", equals: "high" } },
        { id: "a1", kind: "action", type: "send_email", label: "Personal intro email",
          config: { subject: "Nice to meet you, {{contact_name}}", html: "<p>Saw you signed up — happy to jump on a quick call this week?</p>" } },
        { id: "a2", kind: "action", type: "notify_slack", label: "Slack: hot lead",
          config: { webhook_url: "", text: "💰 Hot lead {{contact_name}} — score {{lead_score}}" } },
      ],
      edges: [
        { from: "t", to: "c" },
        { from: "c", to: "a1", when: "true" },
        { from: "a1", to: "a2" },
      ],
    },
  },

  // ---- Support ----
  {
    name: "Route inbound by intent",
    description: "AI classifies the incoming message and routes billing questions to the finance team.",
    category: "Support",
    trigger_type: "message_received",
    graph: {
      nodes: [
        { id: "t", kind: "trigger", type: "message_received", label: "Message received" },
        { id: "c", kind: "condition", type: "if_field", label: "If intent = billing",
          config: { field: "intent", equals: "billing" } },
        { id: "a1", kind: "action", type: "tag_contact", label: "Tag: billing", config: { tag: "billing" } },
        { id: "a2", kind: "action", type: "ai_reply", label: "AI acknowledge",
          config: { prompt: "Politely tell {{contact_name}} a billing specialist will reply within 1 hour." } },
      ],
      edges: [
        { from: "t", to: "c" },
        { from: "c", to: "a1", when: "true" },
        { from: "a1", to: "a2" },
      ],
    },
  },
  {
    name: "First reply SLA breach",
    description: "If no human responds in 15 min, escalate with Slack alert and a task.",
    category: "Support",
    trigger_type: "message_received",
    graph: linear([
      { id: "t", kind: "trigger", type: "message_received", label: "Message received" },
      { id: "w", kind: "wait", type: "wait_minutes", label: "Wait 15 minutes", config: { minutes: 15 } },
      { id: "c", kind: "condition", type: "if_field", label: "If still unassigned",
        config: { field: "assignee_id", equals: "" } },
      { id: "a1", kind: "action", type: "notify_slack", label: "Escalate to #support",
        config: { webhook_url: "", text: "⚠️ SLA breach on {{contact_name}}" } },
      { id: "a2", kind: "action", type: "create_task", label: "Escalation task",
        config: { title: "SLA breach — {{contact_name}}", priority: "urgent", due_in_days: 0 } },
    ]),
  },

  // ---- E-commerce ----
  {
    name: "Cart abandoned recovery",
    description: "Recover lost carts with a WhatsApp nudge and a follow-up email with a discount.",
    category: "E-commerce",
    trigger_type: "cart_abandoned",
    graph: linear([
      { id: "t", kind: "trigger", type: "cart_abandoned", label: "Cart abandoned" },
      { id: "w1", kind: "wait", type: "wait_hours", label: "Wait 1 hour", config: { minutes: 60 } },
      { id: "a1", kind: "action", type: "send_email", label: "Gentle nudge",
        config: { subject: "You left something behind", html: "<p>Hi {{contact_name}} — still thinking it over?</p>" } },
      { id: "w2", kind: "wait", type: "wait_hours", label: "Wait 24 hours", config: { minutes: 1440 } },
      { id: "a2", kind: "action", type: "send_email", label: "10% discount offer",
        config: { subject: "Here's 10% off — just for you", html: "<p>Use code <b>SAVE10</b> at checkout.</p>" } },
      { id: "a3", kind: "action", type: "tag_contact", label: "Tag: cart-recovery", config: { tag: "cart-recovery" } },
    ]),
  },
  {
    name: "Order placed → thank you + review request",
    description: "Confirm the order, then ask for a review after delivery.",
    category: "E-commerce",
    trigger_type: "order_placed",
    graph: linear([
      { id: "t", kind: "trigger", type: "order_placed", label: "Order placed" },
      { id: "a1", kind: "action", type: "send_email", label: "Thank you email",
        config: { subject: "Thanks for your order, {{contact_name}}!", html: "<p>We're packing it up now.</p>" } },
      { id: "w", kind: "wait", type: "wait_days", label: "Wait 7 days", config: { minutes: 10_080 } },
      { id: "a2", kind: "action", type: "send_email", label: "Review request",
        config: { subject: "How was it?", html: "<p>Mind leaving a quick review? 60 seconds max.</p>" } },
    ]),
  },

  // ---- Marketing ----
  {
    name: "Newsletter subscriber welcome",
    description: "Send a welcome email and tag for the weekly digest audience.",
    category: "Marketing",
    trigger_type: "contact_created",
    graph: linear([
      { id: "t", kind: "trigger", type: "contact_created", label: "Contact created" },
      { id: "a1", kind: "action", type: "send_email", label: "Welcome to the newsletter",
        config: { subject: "You're in!", html: "<p>Every Tuesday, expect one useful tip. That's it.</p>" } },
      { id: "a2", kind: "action", type: "tag_contact", label: "Tag: newsletter", config: { tag: "newsletter" } },
    ]),
  },
  {
    name: "Re-engage cold contacts",
    description: "Every Monday, email contacts tagged 'cold' with a win-back offer.",
    category: "Marketing",
    trigger_type: "schedule",
    graph: linear([
      { id: "t", kind: "trigger", type: "schedule", label: "Every Monday 9am" },
      { id: "c", kind: "condition", type: "if_tag", label: "If tagged 'cold'", config: { tag: "cold" } },
      { id: "a1", kind: "action", type: "send_email", label: "Win-back email",
        config: { subject: "We miss you 👋", html: "<p>Here's what's new since we last talked.</p>" } },
      { id: "a2", kind: "action", type: "tag_contact", label: "Tag: reengaged", config: { tag: "reengaged" } },
    ]),
  },

  // ---- Ops ----
  {
    name: "Weekly ops report",
    description: "Every Monday, POST to your reporting webhook and email the summary to admins.",
    category: "Ops",
    trigger_type: "schedule",
    graph: linear([
      { id: "t", kind: "trigger", type: "schedule", label: "Every Monday 9am" },
      { id: "a1", kind: "action", type: "webhook", label: "Build report",
        config: { url: "", method: "POST" } },
      { id: "a2", kind: "action", type: "send_email", label: "Email admins",
        config: { to: "", subject: "Weekly ops report", html: "<p>Latest metrics attached.</p>" } },
    ]),
  },
  {
    name: "Deal won → onboarding kickoff",
    description: "Assign an onboarding manager, send kickoff email, and schedule a call.",
    category: "Onboarding",
    trigger_type: "deal_stage_changed",
    graph: linear([
      { id: "t", kind: "trigger", type: "deal_stage_changed", label: "Deal moved to Won" },
      { id: "a1", kind: "action", type: "tag_contact", label: "Tag: customer", config: { tag: "customer" } },
      { id: "a2", kind: "action", type: "send_email", label: "Kickoff email",
        config: { subject: "Welcome aboard, {{contact_name}}!", html: "<p>Here's your onboarding plan.</p>" } },
      { id: "a3", kind: "action", type: "create_task", label: "Schedule kickoff call",
        config: { title: "Book kickoff with {{contact_name}}", priority: "high", due_in_days: 1 } },
    ]),
  },
  {
    name: "Negative feedback → escalate",
    description: "If NPS < 7, tag the contact and alert the CS lead in Slack.",
    category: "Support",
    trigger_type: "form_submitted",
    graph: {
      nodes: [
        { id: "t", kind: "trigger", type: "form_submitted", label: "NPS submitted" },
        { id: "c", kind: "condition", type: "if_field", label: "If nps < 7",
          config: { field: "nps_bucket", equals: "detractor" } },
        { id: "a1", kind: "action", type: "tag_contact", label: "Tag: detractor", config: { tag: "detractor" } },
        { id: "a2", kind: "action", type: "notify_slack", label: "Alert #cs-leads",
          config: { webhook_url: "", text: "⚠️ Detractor: {{contact_name}} — reach out today." } },
        { id: "a3", kind: "action", type: "create_task", label: "Recovery call",
          config: { title: "NPS recovery call — {{contact_name}}", priority: "urgent", due_in_days: 1 } },
      ],
      edges: [
        { from: "t", to: "c" },
        { from: "c", to: "a1", when: "true" },
        { from: "a1", to: "a2" },
        { from: "a2", to: "a3" },
      ],
    },
  },
];

const CATEGORIES = ["All", "Sales", "Support", "Marketing", "E-commerce", "Ops", "Onboarding"] as const;

/* -------------------------- Page -------------------------- */

function AutomationPage() {
  const { data: automations = [], isLoading } = useAutomations();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AutomationStatus | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState("workflows");

  const filtered = useMemo(
    () =>
      automations.filter(
        (a) =>
          (statusFilter === "all" || a.status === statusFilter) &&
          a.name.toLowerCase().includes(search.toLowerCase()),
      ),
    [automations, search, statusFilter],
  );

  const selected = automations.find((a) => a.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected && automations.length && tab === "builder") {
      setSelectedId(automations[0].id);
    }
  }, [automations, selected, tab]);

  const liveCount = automations.filter((a) => a.status === "live").length;
  const totalRuns = automations.reduce((a, x) => a + (x.runs ?? 0), 0);

  return (
    <PageShell
      title="Automation"
      description="Visual workflows that connect triggers, conditions and actions."
      actions={<div className="flex gap-2"><ImportAutomationButton /><NewAutomationButton onCreated={(id) => { setSelectedId(id); setTab("builder"); }} /></div>}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total workflows" value={automations.length} icon={Zap} />
        <MetricCard label="Live" value={liveCount} icon={Play} accent="emerald" />
        <MetricCard label="Runs (all time)" value={totalRuns.toLocaleString()} icon={Sparkles} />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList>
          <TabsTrigger value="workflows">Workflows</TabsTrigger>
          <TabsTrigger value="builder" disabled={!selected && !automations.length}>Builder</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="connectors">Connectors</TabsTrigger>
          <TabsTrigger value="runs">Run history</TabsTrigger>
          <TabsTrigger value="queue">Queue</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="deliveries">Webhook log</TabsTrigger>
        </TabsList>


        <TabsContent value="workflows" className="mt-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Search workflows…" className="h-9 pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as AutomationStatus | "all")}>
                <SelectTrigger className="h-9 w-[140px]"><Filter className="mr-1.5 h-3.5 w-3.5" /><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="live">Live</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {isLoading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto h-5 w-5 animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState onCreate={() => setTab("templates")} />
            ) : (
              filtered.map((a) => (
                <WorkflowRow
                  key={a.id}
                  automation={a}
                  onEdit={() => { setSelectedId(a.id); setTab("builder"); }}
                />
              ))
            )}
          </Card>
        </TabsContent>

        <TabsContent value="builder" className="mt-4">
          {selected ? (
            <BuilderPanel key={selected.id} automation={selected} />
          ) : (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              Select a workflow from the Workflows tab to edit, or start from a template.
            </Card>
          )}
        </TabsContent>

        <TabsContent value="templates" className="mt-4">
          <TemplatesGrid
            onUsed={(id) => { setSelectedId(id); setTab("builder"); }}
          />
        </TabsContent>

        <TabsContent value="connectors" className="mt-4">
          <ConnectorsPanel
            automations={automations}
            selectedId={selectedId}
            onSelect={(id: string) => setSelectedId(id)}
          />
        </TabsContent>

        <TabsContent value="runs" className="mt-4">
          <RunsPanel />
        </TabsContent>

        <TabsContent value="queue" className="mt-4">
          <QueuePanel />
        </TabsContent>

        <TabsContent value="analytics" className="mt-4">
          <AnalyticsPanel automations={automations} />
        </TabsContent>

        <TabsContent value="deliveries" className="mt-4">
          <DeliveriesPanel />
        </TabsContent>
      </Tabs>

    </PageShell>
  );
}

/* -------------------------- Sub-components -------------------------- */

function MetricCard({ label, value, icon: Icon, accent }: { label: string; value: number | string; icon: React.ComponentType<{ className?: string }>; accent?: "emerald" }) {
  return (
    <Card className="p-4">
      <div className={"grid h-9 w-9 place-items-center rounded-lg " + (accent === "emerald" ? "bg-emerald-500/10 text-emerald-600" : "bg-primary/10 text-primary")}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </Card>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="p-10 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary"><Zap className="h-5 w-5" /></div>
      <div className="mt-3 text-sm font-medium">No automations yet</div>
      <div className="mt-1 text-xs text-muted-foreground">Start from a template or build one from scratch.</div>
      <Button size="sm" className="mt-4" onClick={onCreate}>Browse templates</Button>
    </div>
  );
}

function WorkflowRow({ automation, onEdit }: { automation: { id: string; name: string; description: string | null; status: string; runs: number; trigger_type: string | null; graph: unknown; last_run_at: string | null }; onEdit: () => void }) {
  const update = useUpdateAutomation();
  const del = useDeleteAutomation();
  const dup = useDuplicateAutomation();
  const run = useRunAutomation();
  const publish = usePublishAutomation();
  const exportFn = useExportAutomation();
  const [confirmDel, setConfirmDel] = useState(false);

  const doExport = async () => {
    const data = await exportFn.mutateAsync(automation.id);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${automation.name.replace(/\s+/g, "-")}.json`; a.click();
    URL.revokeObjectURL(url);
  };


  const graph = (automation.graph as AutomationGraph) ?? { nodes: [] };
  const steps = graph.nodes?.length ?? 0;

  const toggle = () => {
    const next: AutomationStatus = automation.status === "live" ? "paused" : "live";
    update.mutate({ id: automation.id, patch: { status: next } });
  };

  return (
    <div className="flex items-center gap-4 border-t p-4">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary"><Zap className="h-4 w-4" /></div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{automation.name}</div>
        <div className="truncate text-xs text-muted-foreground">
          Trigger: {automation.trigger_type ?? "—"} · {steps} step{steps === 1 ? "" : "s"}
          {automation.last_run_at ? ` · last run ${new Date(automation.last_run_at).toLocaleString()}` : ""}
        </div>
      </div>
      <Badge variant={automation.status === "live" ? "default" : automation.status === "paused" ? "outline" : "secondary"} className="text-[10px] capitalize">{automation.status}</Badge>
      <div className="w-20 text-right text-xs text-muted-foreground">{(automation.runs ?? 0).toLocaleString()} runs</div>
      <Button size="sm" variant="outline" onClick={() => run.mutate({ id: automation.id, trigger_source: "manual" })} disabled={run.isPending}>
        {run.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
      </Button>
      <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="sm" variant="ghost">···</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={toggle}>
            {automation.status === "live" ? <><Pause className="mr-2 h-3.5 w-3.5" /> Pause</> : <><Play className="mr-2 h-3.5 w-3.5" /> Activate</>}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => publish.mutate(automation.id)}>
            <Send className="mr-2 h-3.5 w-3.5" /> Publish version
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => dup.mutate(automation.id)}><Copy className="mr-2 h-3.5 w-3.5" /> Duplicate</DropdownMenuItem>
          <DropdownMenuItem onClick={doExport}><Save className="mr-2 h-3.5 w-3.5" /> Export JSON</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onClick={() => setConfirmDel(true)}><Trash2 className="mr-2 h-3.5 w-3.5" /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this automation?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the workflow and its run history.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate(automation.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function NewAutomationButton({ onCreated }: { onCreated: (id: string) => void }) {
  const create = useCreateAutomation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [trigger, setTrigger] = useState(TRIGGERS[0].type);

  const submit = () => {
    if (!name.trim()) return;
    const triggerLabel = TRIGGERS.find((t) => t.type === trigger)?.label ?? trigger;
    create.mutate(
      {
        name: name.trim(),
        description: description.trim() || null,
        trigger_type: trigger,
        graph: { nodes: [{ id: "t", kind: "trigger", type: trigger, label: triggerLabel }], edges: [] },
      },
      {
        onSuccess: (row) => {
          setOpen(false);
          setName("");
          setDescription("");
          if (row?.id) onCreated(row.id);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5"><Plus className="h-4 w-4" /> New automation</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>New automation</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Welcome new signup" />
          </div>
          <div>
            <Label className="text-xs">Description</Label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this workflow do?" />
          </div>
          <div>
            <Label className="text-xs">Trigger</Label>
            <Select value={trigger} onValueChange={setTrigger}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TRIGGERS.map((t) => <SelectItem key={t.type} value={t.type}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending || !name.trim()}>
            {create.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------- Builder -------------------------- */

type BuilderEdge = { from: string; to: string; when?: "true" | "false" };
type InsertAt = { parentId: string; when?: "true" | "false" } | null;

function buildLinearEdges(nodes: AutomationNode[]): BuilderEdge[] {
  const es: BuilderEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i++) es.push({ from: nodes[i].id, to: nodes[i + 1].id });
  return es;
}

function BuilderPanel({ automation }: { automation: { id: string; name: string; description: string | null; status: string; graph: unknown; trigger_type: string | null } }) {
  const initialGraph = (automation.graph as AutomationGraph) ?? { nodes: [], edges: [] };
  const [name, setName] = useState(automation.name);
  const [description, setDescription] = useState(automation.description ?? "");
  const [status, setStatus] = useState<AutomationStatus>(automation.status as AutomationStatus);
  const [nodes, setNodes] = useState<AutomationNode[]>(initialGraph.nodes ?? []);
  const [edges, setEdges] = useState<BuilderEdge[]>(
    (initialGraph.edges as BuilderEdge[] | undefined)?.length
      ? (initialGraph.edges as BuilderEdge[])
      : buildLinearEdges(initialGraph.nodes ?? []),
  );
  const [insertAt, setInsertAt] = useState<InsertAt>(null);
  const update = useUpdateAutomation();
  const run = useRunAutomation();

  const dirty =
    name !== automation.name ||
    (description ?? "") !== (automation.description ?? "") ||
    status !== automation.status ||
    JSON.stringify(nodes) !== JSON.stringify(initialGraph.nodes ?? []) ||
    JSON.stringify(edges) !== JSON.stringify(initialGraph.edges ?? []);

  const trigger = nodes.find((n) => n.kind === "trigger");

  const findLeaf = (): string | null => {
    if (!trigger) return null;
    let cur = trigger.id;
    const visited = new Set<string>();
    while (!visited.has(cur)) {
      visited.add(cur);
      const next = edges.find((e) => e.from === cur);
      if (!next) return cur;
      cur = next.to;
    }
    return cur;
  };

  const addNode = (kind: AutomationNode["kind"], type: string, label: string) => {
    if (kind === "trigger") {
      setNodes((cur) => {
        if (cur.some((n) => n.kind === "trigger")) {
          return cur.map((n) => (n.kind === "trigger" ? { ...n, type, label } : n));
        }
        return [{ id: crypto.randomUUID().slice(0, 8), kind, type, label }, ...cur];
      });
      return;
    }
    const newId = crypto.randomUUID().slice(0, 8);
    const newNode: AutomationNode = { id: newId, kind, type, label };
    setNodes((cur) => [...cur, newNode]);

    const target: InsertAt = insertAt ?? (() => {
      const leaf = findLeaf();
      return leaf ? { parentId: leaf } : null;
    })();


    if (target) {
      setEdges((cur) => {
        const existing = cur.find(
          (e) => e.from === target.parentId && (e.when ?? undefined) === (target.when ?? undefined),
        );
        const next: BuilderEdge[] = cur.filter((e) => e !== existing);
        next.push({ from: target.parentId, to: newId, when: target.when });
        if (existing) next.push({ from: newId, to: existing.to });
        return next;
      });
    }
    setInsertAt(null);
  };

  const removeNode = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node || node.kind === "trigger") return;
    const incoming = edges.filter((e) => e.to === id);
    const outgoing = edges.filter((e) => e.from === id);
    // Reconnect each incoming edge to node's first (default / true-branch) child, if any.
    const child = outgoing.find((e) => !e.when || e.when === "true")?.to;
    setEdges((cur) => {
      let next = cur.filter((e) => e.from !== id && e.to !== id);
      if (child) {
        for (const inc of incoming) {
          next = next.filter((e) => !(e.from === inc.from && e.to === id && e.when === inc.when));
          next.push({ from: inc.from, to: child, when: inc.when });
        }
      }
      return next;
    });
    setNodes((cur) => cur.filter((n) => n.id !== id));
    setInsertAt(null);
  };

  const save = () => {
    update.mutate({
      id: automation.id,
      patch: {
        name,
        description: description.trim() || null,
        status,
        trigger_type: trigger?.type ?? null,
        graph: { nodes, edges },
      },
    });
  };

  const nodesById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const orphans = nodes.filter(
    (n) => n.kind !== "trigger" && !edges.some((e) => e.to === n.id),
  );

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[220px] flex-1 space-y-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-9 text-sm font-semibold" />
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Describe this workflow…" className="text-xs" />
        </div>
        <div className="flex items-center gap-2">
          <Select value={status} onValueChange={(v) => setStatus(v as AutomationStatus)}>
            <SelectTrigger className="h-9 w-[120px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="live">Live</SelectItem>
              <SelectItem value="paused">Paused</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={() => run.mutate({ id: automation.id, trigger_source: "manual" })} disabled={run.isPending} className="gap-1.5">
            {run.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Test run
          </Button>
          <Button size="sm" onClick={save} disabled={!dirty || update.isPending} className="gap-1.5">
            {update.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
          </Button>
        </div>
      </div>

      {insertAt && (
        <div className="mb-3 flex items-center justify-between rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-xs">
          <span>
            Inserting after <strong>{nodesById.get(insertAt.parentId)?.label ?? "step"}</strong>
            {insertAt.when && <> on the <strong>{insertAt.when.toUpperCase()}</strong> branch</>}. Pick a step from the palette.
          </span>
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setInsertAt(null)}>Cancel</Button>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <div className="space-y-3">
          <Palette title="Triggers" items={TRIGGERS} onPick={(i) => addNode("trigger", i.type, i.label)} />
          <Palette title="Conditions" items={CONDITIONS} onPick={(i) => addNode("condition", i.type, i.label)} />
          <Palette title="Actions" items={ACTIONS} onPick={(i) => addNode("action", i.type, i.label)} />
          <Palette title="Timing" items={[{ type: "wait_hours", label: "Wait hours" }, { type: "wait_days", label: "Wait days" }]} onPick={(i) => addNode("wait", i.type, i.label)} />
        </div>

        <div className="min-h-[420px] rounded-xl border border-dashed bg-secondary/30 p-6">
          {!trigger ? (
            <div className="grid h-full min-h-[360px] place-items-center text-center text-sm text-muted-foreground">
              <div>
                <GitBranch className="mx-auto h-6 w-6 opacity-60" />
                <div className="mt-2">Click a trigger on the left to get started.</div>
                <div className="mt-1 text-xs opacity-70">Use conditions to create if/else branches.</div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 overflow-x-auto">
              <BranchTree
                nodeId={trigger.id}
                nodesById={nodesById}
                edges={edges}
                onRemove={removeNode}
                insertAt={insertAt}
                setInsertAt={setInsertAt}
                visited={new Set()}
              />
            </div>
          )}

          {orphans.length > 0 && (
            <div className="mt-6 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="mb-2 text-xs font-semibold uppercase text-amber-700 dark:text-amber-400">Detached steps</div>
              <div className="flex flex-wrap gap-2">
                {orphans.map((n) => (
                  <div key={n.id} className="flex items-center gap-2 rounded border bg-card px-2 py-1 text-xs">
                    <span>{n.label}</span>
                    <Button size="icon" variant="ghost" className="h-5 w-5 text-destructive" onClick={() => removeNode(n.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">Not reachable from the trigger. Delete or rebuild the path.</div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function BranchTree({
  nodeId,
  nodesById,
  edges,
  onRemove,
  insertAt,
  setInsertAt,
  visited,
}: {
  nodeId: string;
  nodesById: Map<string, AutomationNode>;
  edges: BuilderEdge[];
  onRemove: (id: string) => void;
  insertAt: InsertAt;
  setInsertAt: (v: InsertAt) => void;
  visited: Set<string>;
}) {
  const node = nodesById.get(nodeId);
  if (!node || visited.has(nodeId)) return null;
  const nextVisited = new Set(visited);
  nextVisited.add(nodeId);

  const isCondition = node.kind === "condition";
  const trueChild = edges.find((e) => e.from === nodeId && e.when === "true");
  const falseChild = edges.find((e) => e.from === nodeId && e.when === "false");
  const defaultChild = edges.find((e) => e.from === nodeId && !e.when);

  return (
    <div className="flex flex-col items-center">
      <NodeCard
        node={node}
        onRemove={node.kind === "trigger" ? undefined : () => onRemove(node.id)}
      />

      {isCondition ? (
        <>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-start gap-8">
            <BranchColumn
              label="TRUE"
              tone="text-emerald-600 dark:text-emerald-400"
              parentId={node.id}
              when="true"
              child={trueChild?.to}
              nodesById={nodesById}
              edges={edges}
              onRemove={onRemove}
              insertAt={insertAt}
              setInsertAt={setInsertAt}
              visited={nextVisited}
            />
            <BranchColumn
              label="FALSE"
              tone="text-rose-600 dark:text-rose-400"
              parentId={node.id}
              when="false"
              child={falseChild?.to}
              nodesById={nodesById}
              edges={edges}
              onRemove={onRemove}
              insertAt={insertAt}
              setInsertAt={setInsertAt}
              visited={nextVisited}
            />
          </div>
        </>
      ) : (
        <>
          {defaultChild ? (
            <>
              <div className="h-4 w-px bg-border" />
              <BranchTree
                nodeId={defaultChild.to}
                nodesById={nodesById}
                edges={edges}
                onRemove={onRemove}
                insertAt={insertAt}
                setInsertAt={setInsertAt}
                visited={nextVisited}
              />
            </>
          ) : (
            <AddButton
              active={insertAt?.parentId === node.id && !insertAt.when}
              onClick={() => setInsertAt({ parentId: node.id })}
            />
          )}
        </>
      )}
    </div>
  );
}

function BranchColumn({
  label,
  tone,
  parentId,
  when,
  child,
  nodesById,
  edges,
  onRemove,
  insertAt,
  setInsertAt,
  visited,
}: {
  label: string;
  tone: string;
  parentId: string;
  when: "true" | "false";
  child: string | undefined;
  nodesById: Map<string, AutomationNode>;
  edges: BuilderEdge[];
  onRemove: (id: string) => void;
  insertAt: InsertAt;
  setInsertAt: (v: InsertAt) => void;
  visited: Set<string>;
}) {
  return (
    <div className="flex flex-col items-center">
      <div className={"text-[10px] font-bold tracking-wider " + tone}>{label}</div>
      <div className="h-3 w-px bg-border" />
      {child ? (
        <BranchTree
          nodeId={child}
          nodesById={nodesById}
          edges={edges}
          onRemove={onRemove}
          insertAt={insertAt}
          setInsertAt={setInsertAt}
          visited={visited}
        />
      ) : (
        <AddButton
          active={insertAt?.parentId === parentId && insertAt?.when === when}
          onClick={() => setInsertAt({ parentId, when })}
        />
      )}
    </div>
  );
}

function AddButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-[11px] transition " +
        (active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground")
      }
    >
      <Plus className="h-3 w-3" />
      {active ? "Pick from palette…" : "Add step"}
    </button>
  );
}

function NodeCard({ node, onRemove }: { node: AutomationNode; onRemove?: () => void }) {
  const tones: Record<AutomationNode["kind"], string> = {
    trigger: "border-amber-500/30 bg-amber-500/5",
    condition: "border-indigo-500/30 bg-indigo-500/5",
    action: "border-primary/30 bg-primary/5",
    wait: "border-slate-500/30 bg-slate-500/5",
  };
  return (
    <div className={"flex w-[220px] items-center gap-3 rounded-lg border p-3 shadow-soft " + tones[node.kind]}>
      <div className="flex-1">
        <div className="text-[10px] font-semibold uppercase text-muted-foreground">{node.kind}</div>
        <div className="mt-0.5 text-sm font-medium">{node.label}</div>
      </div>
      {onRemove && (
        <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={onRemove}>
          <Trash2 className="h-3 w-3" />
        </Button>
      )}
    </div>
  );
}

function Palette({ title, items, onPick }: { title: string; items: { type: string; label: string }[]; onPick: (i: { type: string; label: string }) => void }) {
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{title}</div>
      <div className="space-y-1.5">
        {items.map((i) => (
          <button
            key={i.type}
            type="button"
            onClick={() => onPick(i)}
            className="w-full rounded-md border bg-card px-3 py-2 text-left text-xs transition hover:border-primary/40 hover:bg-primary/5"
          >
            {i.label}
          </button>
        ))}
      </div>
    </div>
  );
}



/* -------------------------- Templates -------------------------- */

function TemplatesGrid({ onUsed }: { onUsed: (id: string) => void }) {
  const create = useCreateAutomation();
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("All");
  const items = cat === "All" ? TEMPLATES : TEMPLATES.filter((t) => t.category === cat);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <Button
            key={c}
            size="sm"
            variant={cat === c ? "default" : "outline"}
            className="h-7 rounded-full px-3 text-xs"
            onClick={() => setCat(c)}
          >
            {c}
            {c !== "All" && (
              <span className="ml-1.5 text-[10px] opacity-60">
                {TEMPLATES.filter((t) => t.category === c).length}
              </span>
            )}
          </Button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((t) => (
          <Card key={t.name} className="flex flex-col p-5">
            <div className="flex items-center justify-between">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary"><Sparkles className="h-4 w-4" /></div>
              <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
            </div>
            <div className="mt-3 text-sm font-semibold">{t.name}</div>
            <div className="mt-0.5 flex-1 text-xs text-muted-foreground">{t.description}</div>
            <div className="mt-3 flex items-center gap-1.5">
              <Badge variant="outline" className="text-[10px]">{t.trigger_type}</Badge>
              <Badge variant="secondary" className="text-[10px]">{t.graph.nodes.length} steps</Badge>
            </div>
            <Button
              size="sm"
              className="mt-4"
              disabled={create.isPending}
              onClick={() =>
                create.mutate(
                  { name: t.name, description: t.description, trigger_type: t.trigger_type, graph: t.graph, status: "draft" },
                  { onSuccess: (row) => row?.id && onUsed(row.id) },
                )
              }
            >
              Use template
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* -------------------------- Runs -------------------------- */

function RunsPanel() {
  const { data: runs = [], isLoading } = useAutomationRuns();
  const [openId, setOpenId] = useState<string | null>(null);
  if (isLoading) return <Card className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></Card>;
  if (!runs.length) return <Card className="p-10 text-center text-sm text-muted-foreground">No runs yet — hit "Test run" on any workflow.</Card>;
  return (
    <>
      <Card>
        {runs.map((r) => {
          const name = (r as { automations?: { name?: string } | null }).automations?.name ?? "Automation";
          const color = r.status === "failed" ? "bg-destructive" : r.status === "paused" ? "bg-amber-500" : "bg-emerald-500";
          return (
            <button key={r.id} onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-3 border-t p-3 text-left hover:bg-muted/40 first:border-0">
              <span className={"h-2 w-2 rounded-full " + color} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{name}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {r.trigger_source ?? "manual"} · {r.status} · {r.duration_ms ?? 0}ms
                  {r.error ? ` · ${r.error}` : ""}
                </div>
              </div>
              <span className="w-40 text-right text-xs text-muted-foreground">{new Date(r.started_at).toLocaleString()}</span>
            </button>
          );
        })}
      </Card>
      <RunDetailDialog runId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function RunDetailDialog({ runId, onClose }: { runId: string | null; onClose: () => void }) {
  const { data: run, isLoading } = useRunDetail(runId ?? undefined);
  const steps = ((run as { context?: { steps?: { label: string; status: string; error?: string; output?: unknown; duration_ms?: number }[] } } | null)?.context?.steps ?? []);
  return (
    <Dialog open={!!runId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Run detail</DialogTitle></DialogHeader>
        {isLoading || !run ? (
          <div className="p-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><span className="text-muted-foreground">Status:</span> {run.status}</div>
              <div><span className="text-muted-foreground">Duration:</span> {run.duration_ms ?? 0}ms</div>
              <div><span className="text-muted-foreground">Started:</span> {new Date(run.started_at).toLocaleString()}</div>
              <div><span className="text-muted-foreground">Attempt:</span> {(run as { attempt?: number }).attempt ?? 1}</div>
            </div>
            {run.error && <div className="rounded border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">{run.error}</div>}
            <div className="max-h-[420px] overflow-auto rounded border">
              {steps.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">No step logs.</div>
              ) : steps.map((s, i) => (
                <div key={i} className="border-t p-2 first:border-0">
                  <div className="flex items-center gap-2">
                    <span className={"h-1.5 w-1.5 rounded-full " + (s.status === "failed" ? "bg-destructive" : s.status === "skipped" ? "bg-muted-foreground" : "bg-emerald-500")} />
                    <span className="text-xs font-medium">{s.label}</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{s.duration_ms ?? 0}ms</span>
                  </div>
                  {s.error && <div className="mt-1 text-[11px] text-destructive">{s.error}</div>}
                  {s.output != null && <pre className="mt-1 overflow-auto rounded bg-muted/50 p-1.5 text-[10px]">{JSON.stringify(s.output, null, 2)}</pre>}
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function QueuePanel() {
  const { data: items = [], isLoading } = useAutomationQueue();
  const cancel = useCancelQueueItem();
  if (isLoading) return <Card className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></Card>;
  if (!items.length) return <Card className="p-10 text-center text-sm text-muted-foreground">Nothing waiting. Delays and retries will appear here.</Card>;
  return (
    <Card>
      {items.map((q) => {
        const name = (q as { automations?: { name?: string } | null }).automations?.name ?? "Automation";
        return (
          <div key={q.id} className="flex items-center gap-3 border-t p-3 first:border-0">
            <span className={"h-2 w-2 rounded-full " + (q.status === "pending" ? "bg-amber-500" : q.status === "cancelled" ? "bg-muted-foreground" : "bg-emerald-500")} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{name}</div>
              <div className="truncate text-xs text-muted-foreground">Resumes at {new Date(q.resume_at).toLocaleString()} · attempt {q.attempts ?? 1}</div>
            </div>
            <Badge variant="outline" className="text-xs">{q.status}</Badge>
            {q.status === "pending" && (
              <Button size="sm" variant="ghost" onClick={() => cancel.mutate(q.id)}>Cancel</Button>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function AnalyticsPanel({ automations }: { automations: { id: string; name: string }[] }) {
  const [aid, setAid] = useState<string | undefined>(undefined);
  const [days, setDays] = useState(14);
  const { data, isLoading } = useAutomationAnalytics(aid, days);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Select value={aid ?? "all"} onValueChange={(v) => setAid(v === "all" ? undefined : v)}>
          <SelectTrigger className="h-9 w-[220px]"><SelectValue placeholder="All workflows" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All workflows</SelectItem>
            {automations.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="h-9 w-[140px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {isLoading || !data ? (
        <div className="p-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded border p-3"><div className="text-xs text-muted-foreground">Total runs</div><div className="mt-1 text-xl font-semibold">{data.total}</div></div>
            <div className="rounded border p-3"><div className="text-xs text-muted-foreground">Success rate</div><div className="mt-1 text-xl font-semibold">{data.success_rate}%</div></div>
            <div className="rounded border p-3"><div className="text-xs text-muted-foreground">Failed</div><div className="mt-1 text-xl font-semibold">{data.failed}</div></div>
            <div className="rounded border p-3"><div className="text-xs text-muted-foreground">Avg duration</div><div className="mt-1 text-xl font-semibold">{data.avg_duration_ms}ms</div></div>
          </div>
          <div className="mt-5">
            <div className="mb-2 text-xs font-medium text-muted-foreground">Daily runs</div>
            <div className="flex h-24 items-end gap-1">
              {data.daily.map((d) => {
                const h = data.daily.reduce((m, x) => Math.max(m, x.total), 1);
                return (
                  <div key={d.day} className="flex-1" title={`${d.day}: ${d.total} runs (${d.success} ok / ${d.failed} failed)`}>
                    <div className="mx-auto w-full rounded-t bg-primary/70" style={{ height: `${(d.total / h) * 100}%` }} />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-5">
            <div className="mb-2 text-xs font-medium text-muted-foreground">Step funnel</div>
            {data.step_funnel.length === 0 ? (
              <div className="text-xs text-muted-foreground">No step data yet.</div>
            ) : (
              <div className="space-y-1.5">
                {data.step_funnel.map((s) => {
                  const total = s.success + s.failed + s.skipped;
                  const pct = total ? Math.round((s.success / total) * 100) : 0;
                  return (
                    <div key={s.label}>
                      <div className="flex justify-between text-xs"><span>{s.label}</span><span className="text-muted-foreground">{s.success}/{total} · {pct}%</span></div>
                      <div className="h-1.5 rounded bg-muted overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

/* -------------------------- Connectors (Webhooks) -------------------------- */

function webhookUrl(slug: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/api/public/webhooks/automation/${slug}`;
}

function CopyBtn({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-8 gap-1.5"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
      {label ?? (copied ? "Copied" : "Copy")}
    </Button>
  );
}

function ConnectorsPanel({
  automations,
  selectedId,
  onSelect,
}: {
  automations: { id: string; name: string }[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const effectiveId = selectedId ?? automations[0]?.id ?? null;
  const [testUrl, setTestUrl] = useState("");
  const [testSecret, setTestSecret] = useState("");
  const [testPayload, setTestPayload] = useState('{\n  "example": true\n}');
  const send = useSendOutboundWebhook();

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold"><Webhook className="h-4 w-4 text-primary" /> Inbound triggers</div>
            <div className="text-xs text-muted-foreground">External systems POST to a signed URL to fire an automation.</div>
          </div>
          {automations.length > 0 && (
            <Select value={effectiveId ?? undefined} onValueChange={onSelect}>
              <SelectTrigger className="h-9 w-[200px]"><SelectValue placeholder="Select automation" /></SelectTrigger>
              <SelectContent>
                {automations.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
        {effectiveId ? (
          <WebhookList automationId={effectiveId} />
        ) : (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Create an automation first, then attach webhook triggers here.
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><Send className="h-4 w-4 text-primary" /> Outbound webhook tester</div>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Destination URL</Label>
            <Input placeholder="https://example.com/hook" value={testUrl} onChange={(e) => setTestUrl(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Signing secret (optional)</Label>
            <Input placeholder="Shared secret for HMAC-SHA256" value={testSecret} onChange={(e) => setTestSecret(e.target.value)} />
            <div className="mt-1 text-[11px] text-muted-foreground">If set, sends <code>x-orbit-signature: sha256=…</code> over <code>{"{timestamp}.{body}"}</code>.</div>
          </div>
          <div>
            <Label className="text-xs">Payload (JSON)</Label>
            <Textarea rows={5} value={testPayload} onChange={(e) => setTestPayload(e.target.value)} className="font-mono text-xs" />
          </div>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!testUrl || send.isPending}
            onClick={() => {
              let payload: Record<string, unknown> = {};
              try { payload = JSON.parse(testPayload || "{}"); } catch { toast.error("Payload must be valid JSON"); return; }
              send.mutate({ url: testUrl, secret: testSecret || undefined, automationId: effectiveId ?? undefined, payload });
            }}
          >
            {send.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send test
          </Button>
        </div>
      </Card>
    </div>
  );
}

function WebhookList({ automationId }: { automationId: string }) {
  const { data: hooks = [], isLoading } = useWebhooks(automationId);
  const create = useCreateWebhook();
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" className="gap-1.5" onClick={() => create.mutate({ automationId })} disabled={create.isPending}>
          {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} New webhook
        </Button>
      </div>
      {isLoading ? (
        <div className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : hooks.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No webhook triggers yet. Create one to get a URL and signing secret.
        </div>
      ) : (
        hooks.map((h) => <WebhookRow key={h.id} hook={h} />)
      )}
    </div>
  );
}

function WebhookRow({ hook }: { hook: { id: string; slug: string; secret: string; is_active: boolean; label: string | null; last_triggered_at: string | null } }) {
  const rotate = useRotateWebhookSecret();
  const toggle = useToggleWebhook();
  const del = useDeleteWebhook();
  const [reveal, setReveal] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const url = webhookUrl(hook.slug);

  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <Badge variant={hook.is_active ? "default" : "outline"} className="text-[10px]">{hook.is_active ? "active" : "disabled"}</Badge>
        <div className="min-w-0 flex-1 truncate text-sm font-medium">{hook.label ?? "Webhook trigger"}</div>
        <Switch checked={hook.is_active} onCheckedChange={(v) => toggle.mutate({ id: hook.id, is_active: v })} />
        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setConfirmDel(true)}><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>
      <div className="mt-3 space-y-2 text-xs">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-muted-foreground"><Link2 className="h-3 w-3" /> Endpoint URL</div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-secondary/50 px-2 py-1.5 font-mono">{url}</code>
            <CopyBtn value={url} />
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-muted-foreground">
            <span>Signing secret</span>
            <button className="text-primary hover:underline" onClick={() => setReveal((v) => !v)}>
              {reveal ? <span className="inline-flex items-center gap-1"><EyeOff className="h-3 w-3" /> Hide</span> : <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" /> Reveal</span>}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-secondary/50 px-2 py-1.5 font-mono">
              {reveal ? hook.secret : "•".repeat(Math.min(32, hook.secret.length))}
            </code>
            <CopyBtn value={hook.secret} />
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => rotate.mutate(hook.id)} disabled={rotate.isPending}>
              {rotate.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Rotate
            </Button>
          </div>
        </div>
        {hook.last_triggered_at && (
          <div className="text-muted-foreground">Last triggered {new Date(hook.last_triggered_at).toLocaleString()}</div>
        )}
      </div>

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this webhook?</AlertDialogTitle>
            <AlertDialogDescription>The URL will immediately stop accepting requests. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate(hook.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DeliveriesPanel() {
  const { data: rows = [], isLoading } = useWebhookDeliveries();
  if (isLoading) return <Card className="p-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></Card>;
  if (!rows.length) return <Card className="p-10 text-center text-sm text-muted-foreground">No webhook deliveries yet.</Card>;
  return (
    <Card>
      {rows.map((r) => (
        <div key={r.id} className="flex items-start gap-3 border-t p-3 first:border-0">
          <span className={"mt-1.5 h-2 w-2 rounded-full " + (r.status === "failed" ? "bg-destructive" : "bg-emerald-500")} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm">
              <Badge variant="outline" className="text-[10px] capitalize">{r.direction}</Badge>
              <span className="font-medium">{r.direction === "inbound" ? "Webhook received" : r.target_url}</span>
              {r.status_code != null && <Badge variant="secondary" className="text-[10px]">HTTP {r.status_code}</Badge>}
              {r.signature_valid === false && <Badge variant="destructive" className="text-[10px]">bad signature</Badge>}
            </div>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">
              {r.duration_ms}ms{r.error ? ` · ${r.error}` : ""}
            </div>
          </div>
          <span className="w-40 shrink-0 text-right text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span>
        </div>
      ))}
    </Card>
  );
}


function ImportAutomationButton() {
  const imp = useImportAutomation();
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      imp.mutate(json);
    } catch {
      toast.error("Invalid automation JSON");
    } finally {
      e.target.value = "";
    }
  };
  return (
    <label className="inline-flex">
      <input type="file" accept="application/json" hidden onChange={onFile} />
      <Button size="sm" variant="outline" asChild><span className="cursor-pointer gap-1.5"><Save className="h-4 w-4" /> Import</span></Button>
    </label>
  );
}

// Silence unused-import warnings; these hooks are wired for future version drawer.
export const __automationVersionHooks = { useRestoreVersion, useAutomationVersions };
