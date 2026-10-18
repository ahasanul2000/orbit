// [AGENT-DEFAULTS · Ahasanul] Admin → Agent defaults: what every new agent
// starts with (prompt, model, temperature), what a new channel starts with
// (handoff keywords and message), and the common replies a workspace gets
// with its first new agent. Saved agents, channels and replies never change.
import { useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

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
import { Textarea } from "@/components/ui/textarea";
import { BRAND_OPTIONS, LOCAL_MODEL_OPTION } from "@/lib/ai-models";

import { useAgentDefaults, useSaveAgentDefaults } from "../hooks";
import { BUILTIN_DEFAULTS, MAX_PROMPT_LENGTH, type AgentDefaults } from "../types";

const MODELS = [...BRAND_OPTIONS, LOCAL_MODEL_OPTION];

type ReplyDraft = { keywords: string; reply: string; match_mode: "short" | "anywhere" };
type Draft = Omit<AgentDefaults, "handoff_keywords" | "common_replies" | "temperature"> & {
  temperature: string;
  handoff_keywords: string;
  common_replies: ReplyDraft[];
};

const splitWords = (s: string) =>
  s
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);

function toDraft(d: AgentDefaults): Draft {
  return {
    ...d,
    temperature: String(d.temperature),
    handoff_keywords: d.handoff_keywords.join(", "),
    common_replies: d.common_replies.map((r) => ({ ...r, keywords: r.keywords.join(", ") })),
  };
}

function fromDraft(d: Draft): AgentDefaults {
  return {
    ...d,
    temperature: Number(d.temperature),
    handoff_keywords: splitWords(d.handoff_keywords),
    common_replies: d.common_replies
      .map((r) => ({ ...r, keywords: splitWords(r.keywords), reply: r.reply.trim() }))
      .filter((r) => r.keywords.length && r.reply),
  };
}

export function AgentDefaultsTab() {
  const { data, isLoading } = useAgentDefaults();
  const save = useSaveAgentDefaults();
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (data) setDraft(toDraft(data));
  }, [data]);

  if (isLoading || !draft) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setReply = (i: number, patch: Partial<ReplyDraft>) =>
    set({
      common_replies: draft.common_replies.map((r, j) => (j === i ? { ...r, ...patch } : r)),
    });

  const temperature = Number(draft.temperature);
  const tooLong = draft.system_prompt.length > MAX_PROMPT_LENGTH;
  const invalid =
    !draft.system_prompt.trim() ||
    tooLong ||
    !draft.handoff_message.trim() ||
    !Number.isFinite(temperature) ||
    temperature < 0 ||
    temperature > 2;

  async function onSave() {
    if (!draft) return;
    try {
      await save.mutateAsync(fromDraft(draft));
      toast.success("Agent defaults saved. New agents start with these.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Agent defaults</h2>
        <p className="text-sm text-muted-foreground">
          What a new agent starts with. Users can change all of it; saved agents are never changed.
        </p>
      </div>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold">New agent</h3>
        <div>
          <Label>System prompt</Label>
          <Textarea
            value={draft.system_prompt}
            onChange={(e) => set({ system_prompt: e.target.value })}
            className="mt-1 min-h-64 font-mono text-xs"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {"{{business_name}}"} is filled with the workspace name. {"{{phone}}"} stays for the
            user to replace, and they are reminded to.
          </p>
          <p className={`mt-1 text-xs ${tooLong ? "text-destructive" : "text-muted-foreground"}`}>
            {draft.system_prompt.length.toLocaleString()} / {MAX_PROMPT_LENGTH.toLocaleString()}{" "}
            characters{tooLong && " — shorten it, agents can't be created with a longer prompt"}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Model</Label>
            <Select value={draft.model} onValueChange={(v) => set({ model: v })}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Used when the workspace can pick it; otherwise the agent starts on the free model.
            </p>
          </div>
          <div>
            <Label>Temperature (0–2)</Label>
            <Input
              className="mt-1"
              type="number"
              step="0.1"
              min={0}
              max={2}
              value={draft.temperature}
              onChange={(e) => set({ temperature: e.target.value })}
            />
          </div>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold">Handoff to a human (new channels)</h3>
        <div>
          <Label>Keywords, comma separated</Label>
          <Input
            className="mt-1"
            value={draft.handoff_keywords}
            onChange={(e) => set({ handoff_keywords: e.target.value })}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Matched anywhere in a message, so avoid short common words such as "agent".
          </p>
        </div>
        <div>
          <Label>Message</Label>
          <Textarea
            className="mt-1 min-h-16"
            value={draft.handoff_message}
            onChange={(e) => set({ handoff_message: e.target.value })}
          />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Common replies</h3>
            <p className="text-xs text-muted-foreground">
              Added once to a workspace, for all its agents, when it creates its first new agent.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              set({
                common_replies: [
                  ...draft.common_replies,
                  { keywords: "", reply: "", match_mode: "short" },
                ],
              })
            }
          >
            <Plus className="mr-1 h-4 w-4" /> Add reply
          </Button>
        </div>
        {draft.common_replies.length === 0 && (
          <p className="text-xs text-muted-foreground">No common replies.</p>
        )}
        {draft.common_replies.map((r, i) => (
          <div
            key={i}
            className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_1.4fr_auto_auto]"
          >
            <Input
              placeholder="Keywords, comma separated"
              value={r.keywords}
              onChange={(e) => setReply(i, { keywords: e.target.value })}
            />
            <Input
              placeholder="Reply"
              value={r.reply}
              onChange={(e) => setReply(i, { reply: e.target.value })}
            />
            <Select
              value={r.match_mode}
              onValueChange={(v) => setReply(i, { match_mode: v as ReplyDraft["match_mode"] })}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="short">Short messages</SelectItem>
                <SelectItem value="anywhere">Anywhere</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Remove reply"
              onClick={() =>
                set({ common_replies: draft.common_replies.filter((_, j) => j !== i) })
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setDraft(toDraft(BUILTIN_DEFAULTS))}>
          <RotateCcw className="mr-1 h-4 w-4" /> Built-in defaults
        </Button>
        <Button onClick={onSave} disabled={invalid || save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save
        </Button>
      </div>
    </div>
  );
}
