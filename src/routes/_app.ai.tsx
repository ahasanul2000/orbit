import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  Check,
  CreditCard,
  Headphones,
  Loader2,
  MoreHorizontal,
  Play,
  Plug,
  Plus,
  Send,
  Sparkles,
  StopCircle,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  useAvailableModels,
  AGENT_TEMPLATES,
  normalizeAgentModel,
  streamChat,
  useAgents,
  useCreateAgent,
  useDeleteAgent,
  useUpdateAgent,
  type AgentInput,
} from "@/hooks/use-agents";
import { useWorkspaceId } from "@/lib/orbit-context";
import { useAgentSources, useKnowledgeSources, useSetAgentSources } from "@/hooks/use-knowledge";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { modelLabel } from "@/lib/ai-models"; // [MODEL-BRANDS · Ahasanul]
import { ReplyWithPhotos } from "@/features/knowledge-images/components/reply-with-photos"; // [KNOWLEDGE-IMAGES · Ahasanul]
import { AiSourceSwitch } from "@/features/byok/components/ai-source-switch"; // [BYOK · Ahasanul]
// [AGENT-DEFAULTS · Ahasanul]
import { useHandoffStart, useNewAgentStart } from "@/features/agent-defaults/use-starting-values";
import { unfilledPlaceholders } from "@/features/agent-defaults/types";
import { HumanTouchSettings } from "@/features/human-touch/components/human-touch-settings"; // [HUMAN-TOUCH · Ahasanul]
import {
  useChannelIntegrations,
  useDeployments,
  useUpsertDeployment,
  useDeleteDeployment,
  useConfigureWebChatChatAgents,
  useDisableWebChatChatAgents,
  useWebChatChatAgentConfiguration,
  type DeploymentInput,
  type WebChatChatAgentKey,
} from "@/hooks/use-agent-deployments";
import { ChannelCommentSettings } from "@/components/orbit/channel-comment-settings";
import {
  useCommentAutomationSettings,
  useSaveCommentAutomationSettings,
  useToggleCommentAutomation,
} from "@/hooks/use-comments";
import {
  DEFAULT_COMMENT_AI_INSTRUCTIONS,
  DEFAULT_PUBLIC_DM_NOTICE,
  COMMENT_AI_MAX_CHARS,
} from "@/features/comment-automation/constants";

export const Route = createFileRoute("/_app/ai")({
  head: () => ({ meta: [{ title: "AI Agents — Orbit Chatbot" }] }),
  component: AIPage,
});

const EMPTY_AGENT: AgentInput = {
  name: "",
  role: "",
  description: "",
  model: "ollama/qwen2.5:3b",
  temperature: 0.7,
  system_prompt: "",
  memory_enabled: true,
  is_active: true,
  tools: [],
};

type ChatMessage = { role: "user" | "assistant"; text: string };

function AIPage() {
  const { data: agents = [], isLoading } = useAgents();
  const createMut = useCreateAgent();
  const deleteMut = useDeleteAgent();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && agents.length) setSelectedId(agents[0].id);
    if (selectedId && !agents.find((a) => a.id === selectedId)) {
      setSelectedId(agents[0]?.id ?? null);
    }
  }, [agents, selectedId]);

  const selected = agents.find((a) => a.id === selectedId) ?? null;

  return (
    <PageShell
      title="AI Agents"
      description="Design, train and deploy AI employees across your workspace."
      actions={
        <Button size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New agent
        </Button>
      }
    >
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="h-32 animate-pulse p-5" />
          ))}
        </div>
      ) : agents.length === 0 ? (
        <EmptyState onCreate={() => setCreateOpen(true)} />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {agents.map((a) => (
              <AgentCard
                key={a.id}
                agent={a}
                selected={a.id === selectedId}
                onSelect={() => setSelectedId(a.id)}
                onDelete={() => setDeleteId(a.id)}
              />
            ))}
          </div>

          {selected && (
            <div className="mt-6 grid gap-4 lg:grid-cols-5">
              <ConfigPanel key={selected.id} agent={selected} />
              <Playground agent={selected} />
            </div>
          )}
        </>
      )}

      <CreateAgentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={async (agent) => {
          try {
            const created = await createMut.mutateAsync(agent);
            setSelectedId(created.id);
            setCreateOpen(false);
            toast.success(`${created.name} created`);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed to create agent");
          }
        }}
        loading={createMut.isPending}
      />

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this agent?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Any conversations already handled by this agent are
              preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleteId) return;
                try {
                  await deleteMut.mutateAsync(deleteId);
                  toast.success("Agent deleted");
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Failed to delete");
                } finally {
                  setDeleteId(null);
                }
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

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
        <Bot className="h-6 w-6" />
      </div>
      <div className="text-lg font-semibold">No agents yet</div>
      <div className="max-w-sm text-sm text-muted-foreground">
        Spin up your first AI teammate to answer tickets, qualify leads, or onboard users — it takes
        less than a minute.
      </div>
      <Button className="mt-2 gap-1.5" onClick={onCreate}>
        <Plus className="h-4 w-4" /> Create your first agent
      </Button>
    </Card>
  );
}

function AgentCard({
  agent,
  selected,
  onSelect,
  onDelete,
}: {
  agent: { id: string; name: string; role: string | null; model: string; is_active: boolean };
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <Card
      onClick={onSelect}
      className={cn(
        "cursor-pointer p-5 transition hover:shadow-elevated",
        selected && "ring-2 ring-primary",
      )}
    >
      <div className="flex items-center justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
          <Bot className="h-4 w-4" />
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={agent.is_active ? "default" : "secondary"} className="text-[10px]">
            {agent.is_active ? "Live" : "Paused"}
          </Badge>
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button size="icon" variant="ghost" className="h-7 w-7">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="text-destructive" onSelect={() => onDelete()}>
                <Trash2 className="mr-2 h-4 w-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="mt-3 text-sm font-semibold">{agent.name}</div>
      <div className="line-clamp-1 text-xs text-muted-foreground">
        {agent.role || "No role set"}
      </div>
      <div className="mt-3 text-[11px] text-muted-foreground">
        {/* [MODEL-BRANDS · Ahasanul] The brand, not the model behind it. */}
        {modelLabel(agent.model)}
      </div>
    </Card>
  );
}

function ConfigPanel({
  agent,
}: {
  agent: {
    id: string;
    name: string;
    role: string | null;
    description: string | null;
    model: string;
    temperature: number;
    system_prompt: string;
    memory_enabled: boolean;
    is_active: boolean;
    tools: unknown;
  };
}) {
  const agentModels = useAvailableModels();
  const updateMut = useUpdateAgent();
  const [form, setForm] = useState<AgentInput>({
    name: agent.name,
    role: agent.role,
    description: agent.description,
    model: normalizeAgentModel(agent.model),
    temperature: Number(agent.temperature ?? 0.7),
    system_prompt: agent.system_prompt,
    memory_enabled: agent.memory_enabled,
    is_active: agent.is_active,
    tools: [],
  });

  const dirty = useMemo(
    () =>
      JSON.stringify(form) !==
      JSON.stringify({
        name: agent.name,
        role: agent.role,
        description: agent.description,
        model: normalizeAgentModel(agent.model),
        temperature: Number(agent.temperature ?? 0.7),
        system_prompt: agent.system_prompt,
        memory_enabled: agent.memory_enabled,
        is_active: agent.is_active,
        tools: [],
      }),
    [form, agent],
  );

  async function save() {
    try {
      await updateMut.mutateAsync({ id: agent.id, agent: form });
      toast.success("Agent saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  return (
    <Card className="p-5 lg:col-span-3">
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm font-semibold">{agent.name} — Configuration</div>
        <div className="flex items-center gap-2">
          <Label htmlFor={`active-${agent.id}`} className="text-xs text-muted-foreground">
            {form.is_active ? "Live" : "Paused"}
          </Label>
          <Switch
            id={`active-${agent.id}`}
            checked={form.is_active}
            onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div>
            <Label>Role</Label>
            <Input
              value={form.role ?? ""}
              placeholder="e.g. Support Agent"
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            />
          </div>
        </div>

        <div>
          <Label>Model</Label>
          {/* [BYOK · Ahasanul] Own API keys or Orbit AI; the list below follows it. */}
          <AiSourceSwitch className="my-1.5" />
          <Select value={form.model} onValueChange={(v) => setForm((f) => ({ ...f, model: v }))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {agentModels.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* [MODEL-BRANDS · Ahasanul] A brand that can't answer right now (key
              removed, OpenRouter off) still replies, on Gemini or the free model. */}
          {!agentModels.some((m) => m.value === form.model) && (
            <p className="mt-1.5 text-xs text-warning">
              {modelLabel(form.model)} isn't available right now. Replies use{" "}
              {form.model !== "brand/gemini" && agentModels.some((m) => m.value === "brand/gemini")
                ? "Gemini"
                : modelLabel("ollama/")}{" "}
              until it is.
            </p>
          )}
        </div>




        <div>
          <Label>System prompt</Label>
          <Textarea
            value={form.system_prompt}
            onChange={(e) => setForm((f) => ({ ...f, system_prompt: e.target.value }))}
            className="min-h-32 font-mono text-xs"
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <div className="text-sm font-medium">Memory</div>
            <div className="text-xs text-muted-foreground">
              Remember context across sessions per contact
            </div>
          </div>
          <Switch
            checked={form.memory_enabled}
            onCheckedChange={(v) => setForm((f) => ({ ...f, memory_enabled: v }))}
          />
        </div>

        {/* [HUMAN-TOUCH · Ahasanul] Sir/Ma'am, typing pause, short messages. */}
        <HumanTouchSettings agentId={agent.id} />

        <KnowledgePicker agentId={agent.id} />

        <DeploymentPicker agentId={agent.id} />

        <div className="flex gap-2">
          <Button className="gap-1.5" onClick={save} disabled={!dirty || updateMut.isPending}>
            {updateMut.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Save changes
          </Button>
          <Button
            variant="outline"
            disabled={!dirty || updateMut.isPending}
            onClick={() =>
              setForm({
                name: agent.name,
                role: agent.role,
                description: agent.description,
                model: normalizeAgentModel(agent.model),
                temperature: Number(agent.temperature ?? 0.7),
                system_prompt: agent.system_prompt,
                memory_enabled: agent.memory_enabled,
                is_active: agent.is_active,
                tools: [],
              })
            }
          >
            Discard
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Playground({
  agent,
}: {
  agent: { id: string; model: string; temperature: number; system_prompt: string };
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi! I'm your AI agent. Ask me anything — I'll use the configured prompt to reply.",
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  // Reset chat when switching agents
  useEffect(() => {
    setMessages([
      {
        role: "assistant",
        text: "Hi! I'm your AI agent. Ask me anything — I'll use the configured prompt to reply.",
      },
    ]);
  }, [agent.id]);

  async function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    const nextHistory: ChatMessage[] = [...messages, { role: "user", text }];
    setMessages([...nextHistory, { role: "assistant", text: "" }]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChat(
        {
          model: agent.model,
          temperature: Number(agent.temperature),
          workspaceId: workspaceId ?? undefined,
          agentId: agent.id,
          messages: [
            { role: "system", content: agent.system_prompt || "You are a helpful assistant." },
            ...nextHistory.map((m) => ({
              role: m.role,
              content: m.text,
            })),
          ],
        },
        (delta) => {
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last?.role === "assistant") {
              copy[copy.length - 1] = { role: "assistant", text: last.text + delta };
            }
            return copy;
          });
        },
        controller.signal,
      );
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const message = e instanceof Error ? e.message : "Chat failed";
      toast.error(message);
      setMessages((prev) => {
        const copy = [...prev];
        const last = copy[copy.length - 1];
        if (last?.role === "assistant" && !last.text) {
          copy[copy.length - 1] = { role: "assistant", text: `⚠️ ${message}` };
        }
        return copy;
      });
    } finally {
      setStreaming(false);
      abortRef.current = null;
      qc.invalidateQueries({ queryKey: ["billing", "usage", workspaceId] });
    }
  }

  function stop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  return (
    <Card className="flex flex-col lg:col-span-2">
      <div className="flex items-center gap-2 border-b p-4 text-sm font-semibold">
        <Play className="h-3.5 w-3.5 text-primary" /> Test playground
        <Badge variant="secondary" className="ml-auto text-[10px]">
          {/* [MODEL-BRANDS · Ahasanul] */}
          {modelLabel(agent.model)}
        </Badge>
      </div>
      <ScrollArea className="flex-1">
        <div ref={scrollRef} className="max-h-[520px] space-y-3 p-4">
          {messages.map((m, i) => (
            <div
              key={i}
              className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm",
                  m.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "border bg-secondary/40",
                )}
              >
                {/* [KNOWLEDGE-IMAGES · Ahasanul] with the photos a reply sends */}
                {m.text ? (
                  m.role === "assistant" ? (
                    <ReplyWithPhotos text={m.text} />
                  ) : (
                    m.text
                  )
                ) : streaming && i === messages.length - 1 ? (
                  "…"
                ) : (
                  ""
                )}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
      <div className="border-t p-3">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Ask something…"
            disabled={streaming}
          />
          {streaming ? (
            <Button size="icon" variant="outline" onClick={stop}>
              <StopCircle className="h-4 w-4" />
            </Button>
          ) : (
            <Button size="icon" onClick={send} disabled={!input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function CreateAgentDialog({
  open,
  onOpenChange,
  onCreate,
  loading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (a: AgentInput) => void;
  loading: boolean;
}) {
  const agentModels = useAvailableModels();
  const [form, setForm] = useState<AgentInput>(EMPTY_AGENT);

  useEffect(() => {
    if (open) setForm(EMPTY_AGENT);
  }, [open]);

  // [AGENT-DEFAULTS · Ahasanul] A new agent starts with the platform's default
  // model, temperature and prompt, all editable. Applied once per opening.
  const start = useNewAgentStart(agentModels.map((m) => m.value));
  const startApplied = useRef(false);
  const modelApplied = useRef(false);
  useEffect(() => {
    if (!open) {
      startApplied.current = false;
      modelApplied.current = false;
      return;
    }
    if (!start) return;
    if (!startApplied.current) {
      startApplied.current = true;
      setForm((f) => ({
        ...f,
        temperature: start.temperature,
        system_prompt: f.system_prompt || start.system_prompt,
      }));
    }
    // The model list can arrive later; switch only if the user hasn't picked one.
    if (start.model && !modelApplied.current) {
      modelApplied.current = true;
      setForm((f) => (f.model === EMPTY_AGENT.model ? { ...f, model: start.model } : f));
    }
  }, [open, start]);
  const unfilled = unfilledPlaceholders(form.system_prompt);

  function applyTemplate(key: string) {
    const t = AGENT_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    setForm((f) => ({
      ...f,
      name: t.name,
      role: t.role,
      description: t.description,
      system_prompt: t.system_prompt,
    }));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Create AI agent</DialogTitle>
          <DialogDescription>
            Pick a template to get started, then customize the prompt and model.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Start from a template</Label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {AGENT_TEMPLATES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => applyTemplate(t.key)}
                  className="rounded-lg border p-2 text-left text-xs transition hover:border-primary hover:bg-primary/5"
                >
                  <div className="font-semibold">{t.name}</div>
                  <div className="mt-0.5 line-clamp-2 text-muted-foreground">{t.role}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label>Name</Label>
            <Input
              value={form.name}
              placeholder="Support Agent"
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>

          <div>
            <Label>Role</Label>
            <Input
              value={form.role ?? ""}
              placeholder="Answers L1 support tickets"
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            />
          </div>

          <div>
            <Label>Model</Label>
            {/* [BYOK · Ahasanul] Own API keys or Orbit AI; the list below follows it. */}
            <AiSourceSwitch className="my-1.5" />
            <Select value={form.model} onValueChange={(v) => setForm((f) => ({ ...f, model: v }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {agentModels.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>System prompt</Label>
            <Textarea
              value={form.system_prompt}
              onChange={(e) => setForm((f) => ({ ...f, system_prompt: e.target.value }))}
              className="min-h-24 font-mono text-xs"
              placeholder="You are a helpful assistant…"
            />
            {/* [AGENT-DEFAULTS · Ahasanul] */}
            {unfilled.length > 0 && (
              <p className="mt-1 text-xs text-amber-600">
                Replace {unfilled.join(", ")} in the prompt with your own details.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={() => onCreate(form)}
            disabled={loading || !form.name.trim() || !form.system_prompt.trim()}
          >
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Create agent
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function KnowledgePicker({ agentId }: { agentId: string }) {
  const { data: sources = [] } = useKnowledgeSources();
  const { data: linked = [], isSuccess: linkedLoaded } = useAgentSources(agentId);
  const setMut = useSetAgentSources();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // [AGENT-KNOWLEDGE · Ahasanul] The ticks used to be set once from the empty list
  // shown while the saved links were still loading, so a reload showed none ticked,
  // and "Save sources" then removed them all. Now they follow the saved links once
  // loaded, and again when those change (e.g. a new source), unless you've edited.
  const [synced, setSynced] = useState<{ agentId: string; key: string } | null>(null);

  const linkedKey = [...linked].sort().join(",");
  const selectedKey = [...selected].sort().join(",");
  const dirty = linkedKey !== selectedKey;

  useEffect(() => {
    if (!linkedLoaded) return;
    if (synced?.agentId === agentId && synced.key === linkedKey) return;
    const untouched = synced?.agentId !== agentId || synced.key === selectedKey;
    if (untouched) setSelected(new Set(linked));
    setSynced({ agentId, key: linkedKey });
  }, [linkedLoaded, agentId, linkedKey, selectedKey, synced, linked]);

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    try {
      await setMut.mutateAsync({ agentId, sourceIds: [...selected] });
      toast.success("Knowledge sources updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          <BookOpen className="h-3.5 w-3.5" /> Knowledge sources
          <Badge variant="secondary" className="ml-1 text-[10px]">
            {selected.size}
          </Badge>
        </div>
        <Link to="/knowledge" className="text-xs text-primary hover:underline">
          Manage →
        </Link>
      </div>
      {sources.length === 0 ? (
        <div className="text-xs text-muted-foreground">
          No sources yet. Add one in the Knowledge Base to ground this agent in your content.
        </div>
      ) : (
        <div className="max-h-48 space-y-1 overflow-y-auto">
          {sources.map((s) => {
            const on = selected.has(s.id);
            return (
              <button
                type="button"
                key={s.id}
                onClick={() => toggle(s.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition",
                  on ? "border-primary bg-primary/5" : "hover:bg-secondary/40",
                )}
              >
                <div
                  className={cn(
                    "grid h-4 w-4 flex-shrink-0 place-items-center rounded border",
                    on && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {on && <Check className="h-3 w-3" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{s.title}</div>
                  <div className="truncate text-[10px] text-muted-foreground">
                    {s.kind} · {s.chunk_count} chunks · {s.status}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {dirty && (
        <div className="mt-2 flex justify-end">
          <Button size="sm" onClick={save} disabled={setMut.isPending || !linkedLoaded /* [AGENT-KNOWLEDGE · Ahasanul] */}>
            {setMut.isPending && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
            Save sources
          </Button>
        </div>
      )}
    </div>
  );
}




function DeploymentPicker({ agentId }: { agentId: string }) {
  const { data: integrations = [] } = useChannelIntegrations();
  const { data: deployments = [] } = useDeployments();
  const upsertMut = useUpsertDeployment();
  const deleteMut = useDeleteDeployment();

  const channelIntegs = integrations.filter((i) => i.status === "connected");

  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 flex items-center gap-1.5 text-sm font-medium">
        <Plug className="h-3.5 w-3.5" /> Channel configuration
        <span className="ml-auto text-[11px] font-normal text-muted-foreground">
          Auto-reply on connected channels
        </span>
      </div>
      {channelIntegs.length === 0 ? (
        <div className="text-xs text-muted-foreground">
          No connected channels yet.{" "}
          <Link to="/settings" className="text-primary hover:underline">
            Connect one →
          </Link>
        </div>
      ) : (
        <div className="space-y-1.5">
          {channelIntegs.map((integ) => {
            const dep = deployments.find((d) => d.integration_id === integ.id);
            const deployedHere = dep?.agent_id === agentId && dep?.is_enabled;
            const takenByOther = dep && dep.agent_id !== agentId && dep.is_enabled;
            if (integ.provider === "webchat") {
              return (
                <WebChatDeploymentRow
                  key={integ.id}
                  integ={integ}
                  dep={dep ?? null}
                  agentId={agentId}
                  deployedHere={!!deployedHere}
                  takenByOther={!!takenByOther}
                />
              );
            }
            return (
              <DeploymentRow
                key={integ.id}
                integ={integ}
                dep={dep ?? null}
                agentId={agentId}
                deployedHere={!!deployedHere}
                takenByOther={!!takenByOther}
                onSave={(payload) =>
                  upsertMut.mutateAsync(payload).then(
                    () => toast.success("Deployment saved"),
                    (e) => toast.error(e instanceof Error ? e.message : "Save failed"),
                  )
                }
                onDelete={() =>
                  dep &&
                  deleteMut.mutateAsync(dep.id).then(
                    () => toast.success("Deployment removed"),
                    (e) => toast.error(e instanceof Error ? e.message : "Delete failed"),
                  )
                }
                busy={upsertMut.isPending || deleteMut.isPending}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function DeploymentRow({
  integ,
  dep,
  agentId,
  deployedHere,
  takenByOther,
  onSave,
  onDelete,
  busy,
}: {
  integ: { id: string; provider: string; external_account_id: string | null; metadata: unknown };
  dep: {
    id: string;
    agent_id: string;
    is_enabled: boolean;
    business_hours: unknown;
    handoff_keywords: string[];
    handoff_message: string;
    out_of_hours_message: string;
    updated_at?: string;
  } | null;
  agentId: string;
  deployedHere: boolean;
  takenByOther: boolean;
  onSave: (payload: DeploymentInput) => Promise<unknown>;
  onDelete: () => void;
  busy: boolean;
}) {
  const workspaceId = useWorkspaceId();
  const [open, setOpen] = useState(false);
  const meta = (integ.metadata as { display_name?: string } | null) ?? {};
  const label = meta.display_name || integ.external_account_id || integ.provider;

  const isMeta = integ.provider === "messenger" || integ.provider === "instagram";
  const commentSettingsQuery = useCommentAutomationSettings(isMeta ? integ.id : null);
  const saveCommentMutation = useSaveCommentAutomationSettings();
  const toggleCommentMutation = useToggleCommentAutomation();

  const [commentEnabled, setCommentEnabled] = useState<boolean>(true);
  const [commentInstructions, setCommentInstructions] = useState<string>(DEFAULT_COMMENT_AI_INSTRUCTIONS);
  const commentLoadedRef = useRef(false);

  useEffect(() => {
    if (!isMeta) return;
    if (commentSettingsQuery.data) {
      setCommentEnabled(commentSettingsQuery.data.is_enabled !== false);
      if (!commentLoadedRef.current) {
        setCommentInstructions(
          commentSettingsQuery.data.custom_instructions?.trim() || DEFAULT_COMMENT_AI_INSTRUCTIONS,
        );
        commentLoadedRef.current = true;
      }
    } else if (commentSettingsQuery.isSuccess && !commentLoadedRef.current) {
      setCommentEnabled(true);
      setCommentInstructions(DEFAULT_COMMENT_AI_INSTRUCTIONS);
      commentLoadedRef.current = true;
    }
  }, [isMeta, commentSettingsQuery.data, commentSettingsQuery.isSuccess]);

  async function handleCommentToggle(nextVal: boolean) {
    setCommentEnabled(nextVal);
    if (!isMeta || !workspaceId) return;
    try {
      await toggleCommentMutation.mutateAsync({
        workspaceId,
        integrationId: integ.id,
        isEnabled: nextVal,
        agentId,
      });
    } catch {
      setCommentEnabled(!nextVal);
    }
  }

  const [handoffKws, setHandoffKws] = useState<string>(
    (dep?.handoff_keywords ?? ["human", "agent", "representative"]).join(", "),
  );
  const [handoffMsg, setHandoffMsg] = useState(
    dep?.handoff_message ?? "A human teammate will take it from here — hang tight!",
  );
  // [AGENT-DEFAULTS · Ahasanul] A channel not deployed yet starts with the
  // platform's default handoff keywords and message.
  const handoffStart = useHandoffStart();
  const handoffStartApplied = useRef(false);
  useEffect(() => {
    if (dep || !handoffStart || handoffStartApplied.current) return;
    handoffStartApplied.current = true;
    setHandoffKws(handoffStart.keywords);
    setHandoffMsg(handoffStart.message);
  }, [dep, handoffStart]);
  const [oohMsg, setOohMsg] = useState(
    dep?.out_of_hours_message ?? "Thanks for reaching out! We'll reply during business hours.",
  );
  const [alwaysOn, setAlwaysOn] = useState<boolean>(
    ((dep?.business_hours as { always?: boolean } | null)?.always ?? true) !== false,
  );

  useEffect(() => {
    if (!dep) return;
    setHandoffKws((dep.handoff_keywords ?? []).join(", "));
    setHandoffMsg(dep.handoff_message);
    setOohMsg(dep.out_of_hours_message);
    setAlwaysOn(((dep.business_hours as { always?: boolean } | null)?.always ?? true) !== false);
  }, [dep]);

  async function handleAlwaysOnToggle(val: boolean) {
    setAlwaysOn(val);
    if (dep && deployedHere) {
      try {
        await onSave({
          agent_id: agentId,
          integration_id: integ.id,
          is_enabled: true,
          business_hours: val ? { always: true, tz: "UTC" } : buildDefaultHours(),
          handoff_keywords: parseKeywords(handoffKws),
          handoff_message: handoffMsg,
          out_of_hours_message: oohMsg,
        });
        toast.success(val ? "Always available enabled" : "Business hours schedule enabled");
      } catch {
        setAlwaysOn(!val);
        toast.error("Failed to update availability schedule");
      }
    }
  }

  async function toggleDeploy(enable: boolean) {
    await onSave({
      agent_id: agentId,
      integration_id: integ.id,
      is_enabled: enable,
      business_hours: alwaysOn ? { always: true, tz: "UTC" } : buildDefaultHours(),
      handoff_keywords: parseKeywords(handoffKws),
      handoff_message: handoffMsg,
      out_of_hours_message: oohMsg,
    });

    if (isMeta && workspaceId) {
      try {
        await saveCommentMutation.mutateAsync({
          workspaceId,
          integrationId: integ.id,
          // [FEATURE · Ahasanul] Channel off → comments off; channel turned on → comments on;
          // saving a channel that is already on keeps the comment switch as it is.
          isEnabled: !enable
            ? false
            : !deployedHere
              ? true
              : commentSettingsQuery.data
                ? commentSettingsQuery.data.is_enabled !== false
                : commentEnabled,
          agentId,
          customInstructions: (commentInstructions.trim() || DEFAULT_COMMENT_AI_INSTRUCTIONS).slice(
            0,
            COMMENT_AI_MAX_CHARS,
          ),
          mode: "private_dm",
          sendPublicDmNotice: true,
          publicDmNotice: DEFAULT_PUBLIC_DM_NOTICE,
          delaySeconds: 5,
        });
      } catch (err) {
        console.warn("Failed to sync comment automation settings:", err);
      }
    }
  }

  return (
    <div
      className={cn("rounded-md border transition", deployedHere && "border-primary bg-primary/5")}
    >
      <div className="flex items-center gap-2 p-2">
        <Badge variant="outline" className="text-[10px] uppercase">
          {integ.provider}
        </Badge>
        <div className="min-w-0 flex-1 truncate text-xs font-medium">{label}</div>
        {takenByOther ? (
          <Badge variant="secondary" className="text-[10px]">
            Deployed to another agent
          </Badge>
        ) : deployedHere && isMeta && commentEnabled ? (
          <Badge variant="outline" className="text-[10px] text-primary border-primary/30 bg-primary/5">
            Comments AI
          </Badge>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-[11px]"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Close" : "Configure"}
        </Button>
        <Switch
          checked={deployedHere}
          disabled={busy || (takenByOther && !deployedHere)}
          onCheckedChange={(v) => toggleDeploy(v)}
        />
      </div>
      {open && (
        <div className="space-y-3 border-t p-2 pt-2">
          <div className="flex items-center justify-between rounded border p-2">
            <div>
              <div className="text-xs font-medium">Always available</div>
              <div className="text-[10px] text-muted-foreground">
                Turn off to send an out-of-hours message on weekends
              </div>
            </div>
            <Switch checked={alwaysOn} onCheckedChange={handleAlwaysOnToggle} />
          </div>
          <div>
            <Label className="text-[11px]">Handoff keywords (comma separated)</Label>
            <Input
              value={handoffKws}
              onChange={(e) => setHandoffKws(e.target.value)}
              className="mt-1 h-8 text-xs"
              placeholder="human, agent, representative"
            />
          </div>
          <div>
            <Label className="text-[11px]">Handoff message</Label>
            <Textarea
              value={handoffMsg}
              onChange={(e) => setHandoffMsg(e.target.value)}
              className="mt-1 min-h-14 text-xs"
            />
          </div>
          {!alwaysOn && (
            <div>
              <Label className="text-[11px]">Out-of-hours message</Label>
              <Textarea
                value={oohMsg}
                onChange={(e) => setOohMsg(e.target.value)}
                className="mt-1 min-h-14 text-xs"
              />
            </div>
          )}

          {isMeta && (
            <ChannelCommentSettings
              channelLabel={label}
              channelProvider={integ.provider}
              isEnabled={commentEnabled}
              onEnabledChange={handleCommentToggle}
              instructions={commentInstructions}
              onInstructionsChange={setCommentInstructions}
              isPending={toggleCommentMutation.isPending}
              channelOff={!deployedHere} // [FEATURE · Ahasanul]
            />
          )}
          <div className="flex justify-end gap-2">
            {dep && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                onClick={onDelete}
                disabled={busy}
              >
                Remove
              </Button>
            )}
            <Button
              size="sm"
              className="h-7 gap-1 text-[11px]"
              onClick={() => toggleDeploy(true)}
              disabled={busy || takenByOther}
            >
              <UserRound className="h-3 w-3" /> Save & deploy
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

type WebChatProfileDraft = Record<WebChatChatAgentKey, { selected: boolean; instructions: string }>;

const DEFAULT_SUPPORT_CHAT_INSTRUCTIONS =
  "Help visitors with product questions, setup guidance, troubleshooting, and support requests. Ask concise follow-up questions when more information is needed.";

const DEFAULT_CUSTOMER_CHAT_INSTRUCTIONS =
  "Assist visitors with general inquiries, company services, account guidance, and customer care.";

const DEFAULT_BILLING_CHAT_INSTRUCTIONS =
  "Answer questions regarding pricing plans, invoices, payment options, renewals, and billing policies.";

const DEFAULT_CHAT_AGENT_INSTRUCTIONS: Record<WebChatChatAgentKey, string> = {
  support: DEFAULT_SUPPORT_CHAT_INSTRUCTIONS,
  customer: DEFAULT_CUSTOMER_CHAT_INSTRUCTIONS,
  billing: DEFAULT_BILLING_CHAT_INSTRUCTIONS,
};

const EMPTY_WEBCHAT_PROFILE_DRAFT: WebChatProfileDraft = {
  support: { selected: true, instructions: DEFAULT_SUPPORT_CHAT_INSTRUCTIONS },
  customer: { selected: false, instructions: DEFAULT_CUSTOMER_CHAT_INSTRUCTIONS },
  billing: { selected: false, instructions: DEFAULT_BILLING_CHAT_INSTRUCTIONS },
};

const WEBCHAT_PROFILE_ICONS = {
  support: Headphones,
  customer: Users,
  billing: CreditCard,
} satisfies Record<WebChatChatAgentKey, typeof Bot>;

function WebChatDeploymentRow({
  integ,
  dep,
  agentId,
  deployedHere,
  takenByOther,
}: {
  integ: { id: string; provider: string; external_account_id: string | null; metadata: unknown };
  dep: {
    id: string;
    agent_id: string;
    is_enabled: boolean;
    business_hours: unknown;
    handoff_keywords: string[];
    handoff_message: string;
    out_of_hours_message: string;
  } | null;
  agentId: string;
  deployedHere: boolean;
  takenByOther: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<WebChatProfileDraft>(EMPTY_WEBCHAT_PROFILE_DRAFT);
  const [handoffKws, setHandoffKws] = useState(
    (dep?.handoff_keywords ?? ["human", "agent", "representative"]).join(", "),
  );
  const [handoffMsg, setHandoffMsg] = useState(
    dep?.handoff_message ?? "A human teammate will take it from here — hang tight!",
  );
  // [AGENT-DEFAULTS · Ahasanul] A channel not deployed yet starts with the
  // platform's default handoff keywords and message.
  const handoffStart = useHandoffStart();
  const handoffStartApplied = useRef(false);
  useEffect(() => {
    if (dep || !handoffStart || handoffStartApplied.current) return;
    handoffStartApplied.current = true;
    setHandoffKws(handoffStart.keywords);
    setHandoffMsg(handoffStart.message);
  }, [dep, handoffStart]);
  const [oohMsg, setOohMsg] = useState(
    dep?.out_of_hours_message ?? "Thanks for reaching out! We'll reply during business hours.",
  );
  const [alwaysOn, setAlwaysOn] = useState(
    ((dep?.business_hours as { always?: boolean } | null)?.always ?? true) !== false,
  );
  const configuration = useWebChatChatAgentConfiguration(integ.id, agentId);
  const configure = useConfigureWebChatChatAgents(integ.id, agentId);
  const disable = useDisableWebChatChatAgents(integ.id, agentId);
  const meta = (integ.metadata as { display_name?: string } | null) ?? {};
  const label = meta.display_name || integ.external_account_id || "Web Chat";

  useEffect(() => {
    if (!dialogOpen || !configuration.data) return;
    const next: WebChatProfileDraft = {
      support: { ...EMPTY_WEBCHAT_PROFILE_DRAFT.support },
      customer: { ...EMPTY_WEBCHAT_PROFILE_DRAFT.customer },
      billing: { ...EMPTY_WEBCHAT_PROFILE_DRAFT.billing },
    };
    const hasSavedProfiles = configuration.data.chatAgents.some((profile) => profile.selected);
    if (hasSavedProfiles) {
      for (const profile of configuration.data.chatAgents) {
        next[profile.agentKey] = {
          selected: profile.selected,
          instructions: profile.instructions,
        };
      }
    }
    setDraft(next);
  }, [dialogOpen, configuration.data]);

  useEffect(() => {
    if (!dep || dep.agent_id !== agentId) return;
    setHandoffKws((dep.handoff_keywords ?? []).join(", "));
    setHandoffMsg(dep.handoff_message);
    setOohMsg(dep.out_of_hours_message);
    setAlwaysOn(((dep.business_hours as { always?: boolean } | null)?.always ?? true) !== false);
  }, [agentId, dep]);

  const selectedCount = Object.values(draft).filter((profile) => profile.selected).length;
  const missingInstructions = Object.values(draft).some(
    (profile) => profile.selected && !profile.instructions.trim(),
  );
  const busy = configure.isPending || disable.isPending;

  async function saveAndEnable() {
    const chatAgents = Object.entries(draft)
      .filter(([, profile]) => profile.selected)
      .map(([agentKey, profile]) => ({
        agentKey: agentKey as WebChatChatAgentKey,
        instructions: profile.instructions.trim(),
      }));
    try {
      await configure.mutateAsync({
        chatAgents,
        business_hours: alwaysOn ? { always: true, tz: "UTC" } : buildDefaultHours(),
        handoff_keywords: parseKeywords(handoffKws),
        handoff_message: handoffMsg,
        out_of_hours_message: oohMsg,
      });
      toast.success("Web Chat deployed with Chat Agents");
      setDialogOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Web Chat deployment failed");
    }
  }

  async function turnOff() {
    try {
      await disable.mutateAsync();
      toast.success("Web Chat deployment turned off");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Web Chat could not be turned off");
    }
  }

  return (
    <>
      <div
        className={cn(
          "rounded-md border transition",
          deployedHere && "border-primary bg-primary/5",
        )}
      >
        <div className="flex items-center gap-2 p-2">
          <Badge variant="outline" className="text-[10px] uppercase">
            webchat
          </Badge>
          <div className="min-w-0 flex-1 truncate text-xs font-medium">{label}</div>
          {takenByOther ? (
            <Badge variant="secondary" className="text-[10px]">
              Deployed to another AI agent
            </Badge>
          ) : deployedHere ? (
            <Badge variant="secondary" className="text-[10px]">
              Chat Agents enabled
            </Badge>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-[11px]"
            disabled={busy || takenByOther || deployedHere}
            onClick={() => setDialogOpen(true)}
          >
            {deployedHere ? "Turn off to edit" : "Configure"}
          </Button>
          <Switch
            checked={deployedHere}
            disabled={busy || (takenByOther && !deployedHere) || configuration.isLoading}
            onCheckedChange={(checked) => {
              if (checked) setDialogOpen(true);
              else void turnOff();
            }}
            aria-label="Configure Web Chat deployment"
          />
        </div>
        {configuration.isError ? (
          <div className="border-t px-2 py-1.5 text-[10px] text-destructive">
            {configuration.error.message}
          </div>
        ) : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Configure Web Chat Chat Agents</DialogTitle>
            <DialogDescription>
              This AI Agent supplies the model, knowledge, tools, and main instructions. Select the
              Chat Agent roles visitors can choose and add instructions for each role.
            </DialogDescription>
          </DialogHeader>

          {configuration.isLoading ? (
            <div className="grid min-h-48 place-items-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="space-y-3">
                {configuration.data?.chatAgents.map((profile) => {
                  const Icon = WEBCHAT_PROFILE_ICONS[profile.agentKey];
                  const current = draft[profile.agentKey];
                  return (
                    <div
                      key={profile.agentKey}
                      className={cn(
                        "rounded-xl border p-4",
                        current.selected && "border-primary/40 bg-primary/5",
                      )}
                    >
                      <label className="flex cursor-pointer items-start gap-3">
                        <Checkbox
                          checked={current.selected}
                          onCheckedChange={(checked) =>
                            setDraft((existing) => ({
                              ...existing,
                              [profile.agentKey]: {
                                ...existing[profile.agentKey],
                                selected: checked === true,
                                instructions:
                                  existing[profile.agentKey].instructions.trim() ||
                                  DEFAULT_CHAT_AGENT_INSTRUCTIONS[profile.agentKey],
                              },
                            }))
                          }
                          className="mt-1"
                        />
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="text-sm font-semibold">{profile.name}</span>
                          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                            {profile.description}
                          </span>
                        </span>
                      </label>
                      {current.selected ? (
                        <div className="mt-4 sm:pl-12">
                          <Label htmlFor={`chat-agent-${profile.agentKey}`} className="text-xs">
                            Chat instructions
                          </Label>
                          <Textarea
                            id={`chat-agent-${profile.agentKey}`}
                            value={current.instructions}
                            onChange={(event) =>
                              setDraft((existing) => ({
                                ...existing,
                                [profile.agentKey]: {
                                  ...existing[profile.agentKey],
                                  instructions: event.target.value,
                                },
                              }))
                            }
                            maxLength={4000}
                            className="mt-1 min-h-24 text-sm"
                            placeholder={`Describe how ${profile.name} should handle website chats.`}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3 rounded-xl border p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Availability & human handoff
                </div>
                <div className="flex items-center justify-between rounded border p-2">
                  <div>
                    <div className="text-xs font-medium">Always available</div>
                    <div className="text-[10px] text-muted-foreground">
                      Turn off to use weekday business hours
                    </div>
                  </div>
                  <Switch checked={alwaysOn} onCheckedChange={setAlwaysOn} />
                </div>
                <div>
                  <Label className="text-[11px]">Handoff keywords (comma separated)</Label>
                  <Input
                    value={handoffKws}
                    onChange={(event) => setHandoffKws(event.target.value)}
                    className="mt-1 h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-[11px]">Handoff message</Label>
                  <Textarea
                    value={handoffMsg}
                    onChange={(event) => setHandoffMsg(event.target.value)}
                    className="mt-1 min-h-14 text-xs"
                    maxLength={500}
                  />
                </div>
                {!alwaysOn ? (
                  <div>
                    <Label className="text-[11px]">Out-of-hours message</Label>
                    <Textarea
                      value={oohMsg}
                      onChange={(event) => setOohMsg(event.target.value)}
                      className="mt-1 min-h-14 text-xs"
                      maxLength={500}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              onClick={() => void saveAndEnable()}
              disabled={
                busy ||
                configuration.isLoading ||
                configuration.isError ||
                selectedCount < 1 ||
                missingInstructions ||
                !handoffMsg.trim() ||
                !oohMsg.trim()
              }
            >
              {configure.isPending ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
              Save & deploy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function parseKeywords(v: string): string[] {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function buildDefaultHours() {
  const days: Record<string, { start: string; end: string }> = {};
  for (const d of ["mon", "tue", "wed", "thu", "fri"]) days[d] = { start: "09:00", end: "18:00" };
  return { always: false, tz: "UTC", days };
}
