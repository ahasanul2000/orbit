// [COMMON-REPLIES · Ahasanul] Common replies page: fixed answers to common
// questions that go out instantly instead of asking the AI.
import { useMemo, useState } from "react";
import { Bot, MessageSquareReply, Pencil, Plus, Sparkles, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAgents } from "@/hooks/use-agents";
import { cn } from "@/lib/utils";

import {
  useCommonReplies,
  useDeleteCommonReply,
  useSaveCommonReply,
  useToggleCommonReply,
  type ReplyFields,
} from "../hooks";
import {
  MAX_KEYWORD_LENGTH,
  MAX_KEYWORDS,
  MAX_REPLY_LENGTH,
  findMatch,
  parseKeywords,
  type CommonReply,
  type MatchMode,
} from "../match";

type Agent = { id: string; name: string };

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function CommonRepliesPage() {
  const { data: replies = [], isLoading } = useCommonReplies();
  const { data: agentRows } = useAgents();
  const agents: Agent[] = useMemo(
    () => ((agentRows ?? []) as Agent[]).map((a) => ({ id: a.id, name: a.name })),
    [agentRows],
  );
  const toggle = useToggleCommonReply();
  const remove = useDeleteCommonReply();

  const [editing, setEditing] = useState<CommonReply | "new" | null>(null);
  const [deleting, setDeleting] = useState<CommonReply | null>(null);

  const agentName = (id: string) => agents.find((a) => a.id === id)?.name ?? "Deleted agent";

  return (
    <PageShell
      title="Common replies"
      description="Fixed answers to common questions. When a customer's message matches a keyword, this answer goes out instantly instead of asking the AI, so it's always the same and costs nothing."
      actions={
        <Button className="gap-1.5" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> New reply
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
            ))
          ) : replies.length === 0 ? (
            <Card className="flex min-h-[260px] flex-col items-center justify-center gap-2 p-10 text-center">
              <MessageSquareReply className="h-8 w-8 text-muted-foreground" />
              <p className="font-medium">No common replies yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Add answers for questions customers ask all the time, like your showroom location,
                opening hours or EMI options.
              </p>
              <Button className="mt-2 gap-1.5" onClick={() => setEditing("new")}>
                <Plus className="h-4 w-4" /> New reply
              </Button>
            </Card>
          ) : (
            replies.map((r) => (
              <Card key={r.id} className={`p-4 ${r.is_enabled ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {r.keywords.map((k) => (
                        <Badge key={k} variant="secondary" className="font-normal">
                          {k}
                        </Badge>
                      ))}
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{r.reply}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Bot className="h-3.5 w-3.5" />
                        {r.agent_ids.length === 0
                          ? "All agents"
                          : r.agent_ids.map(agentName).join(", ")}
                      </span>
                      <span>
                        {r.match_mode === "short"
                          ? "Short messages only"
                          : "Whenever a keyword appears"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5" /> Used {r.use_count.toLocaleString()} times
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch
                      checked={r.is_enabled}
                      onCheckedChange={(on) =>
                        toggle.mutate(
                          { id: r.id, is_enabled: on },
                          { onError: (e) => toast.error(errorText(e, "Couldn't change it")) },
                        )
                      }
                      aria-label={r.is_enabled ? "Turn off" : "Turn on"}
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => setEditing(r)}
                      aria-label="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => setDeleting(r)}
                      aria-label="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>

        <TryIt replies={replies} agents={agents} />
      </div>

      <ReplyDialog
        key={editing === "new" ? "new" : (editing?.id ?? "closed")}
        editing={editing}
        agents={agents}
        onClose={() => setEditing(null)}
      />

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this reply?</AlertDialogTitle>
            <AlertDialogDescription>
              Messages with these keywords will be answered by the AI again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return;
                try {
                  await remove.mutateAsync(deleting.id);
                  toast.success("Reply deleted");
                } catch (e) {
                  toast.error(errorText(e, "Couldn't delete it"));
                } finally {
                  setDeleting(null);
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

/** Type a customer message and see what would answer it. */
function TryIt({ replies, agents }: { replies: CommonReply[]; agents: Agent[] }) {
  const [message, setMessage] = useState("");
  const [agentId, setAgentId] = useState<string>("");
  const effectiveAgent = agentId || agents[0]?.id || null;
  const match = message.trim() ? findMatch(replies, message, effectiveAgent) : null;

  return (
    <Card className="h-fit space-y-3 p-4 lg:sticky lg:top-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="h-4 w-4 text-primary" /> Try it
      </div>
      {agents.length > 1 && (
        <select
          value={effectiveAgent ?? ""}
          onChange={(e) => setAgentId(e.target.value)}
          className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          aria-label="Agent"
        >
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      <Input
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Type a customer message, e.g. showroom কোথায়?"
      />
      {message.trim() &&
        (match ? (
          <div className="space-y-1 rounded-lg border border-success/40 bg-success/10 p-3 text-sm">
            <p className="text-xs font-medium text-success">
              Common reply · matched “{match.keyword}” · instant, no AI
            </p>
            <p className="whitespace-pre-wrap">{match.reply.reply}</p>
          </div>
        ) : (
          <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            No common reply matches. The AI agent will answer this one.
          </p>
        ))}
    </Card>
  );
}

function ReplyDialog({
  editing,
  agents,
  onClose,
}: {
  editing: CommonReply | "new" | null;
  agents: Agent[];
  onClose: () => void;
}) {
  const existing = editing && editing !== "new" ? editing : null;
  const [keywords, setKeywords] = useState(existing ? existing.keywords.join(", ") : "");
  const [reply, setReply] = useState(existing?.reply ?? "");
  const [allAgents, setAllAgents] = useState(!existing || existing.agent_ids.length === 0);
  const [agentIds, setAgentIds] = useState<string[]>(existing?.agent_ids ?? []);
  const [mode, setMode] = useState<MatchMode>(existing?.match_mode ?? "short");
  const [enabled, setEnabled] = useState(existing?.is_enabled ?? true);
  const save = useSaveCommonReply();
  const keywordList = parseKeywords(keywords);
  const tooMany = keywordList.length > MAX_KEYWORDS;

  async function submit() {
    const fields: ReplyFields = {
      keywords: keywordList,
      reply: reply.trim(),
      agent_ids: allAgents ? [] : agentIds,
      match_mode: mode,
      is_enabled: enabled,
    };
    if (fields.keywords.length === 0) return toast.error("Add at least one keyword.");
    if (tooMany) return toast.error(`A reply can have at most ${MAX_KEYWORDS} keywords.`);
    if (fields.keywords.some((k) => k.length > MAX_KEYWORD_LENGTH))
      return toast.error(`A keyword can be at most ${MAX_KEYWORD_LENGTH} characters.`);
    if (!fields.reply) return toast.error("Write the reply.");
    if (!allAgents && agentIds.length === 0) return toast.error("Pick at least one agent.");
    try {
      await save.mutateAsync({ id: existing?.id ?? null, fields });
      toast.success(existing ? "Reply saved" : "Reply added");
      onClose();
    } catch (e) {
      toast.error(errorText(e, "Couldn't save the reply"));
    }
  }

  return (
    <Dialog open={!!editing} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? "Edit reply" : "New common reply"}</DialogTitle>
          <DialogDescription>
            When a customer's message contains one of the keywords, this reply is sent right away.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cr-keywords">Keywords</Label>
            <Input
              id="cr-keywords"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="location, showroom, ঠিকানা, কোথায়"
            />
            <p className="text-xs text-muted-foreground">
              Separate with commas. Add Bangla and English words customers use.{" "}
              <span className={cn("tabular-nums", tooMany && "font-medium text-destructive")}>
                {keywordList.length} / {MAX_KEYWORDS}
              </span>
            </p>
            {tooMany && (
              <p className="text-xs text-destructive">
                At most {MAX_KEYWORDS} keywords can be added. Remove{" "}
                {keywordList.length - MAX_KEYWORDS}, or put the rest in another reply.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cr-reply">Reply</Label>
            <Textarea
              id="cr-reply"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={5}
              maxLength={MAX_REPLY_LENGTH}
              placeholder="Our showroom: …, open 10am–8pm. Call 01…"
            />
          </div>

          <div className="space-y-2">
            <Label>Agents</Label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allAgents} onCheckedChange={(v) => setAllAgents(v === true)} />
              All agents
            </label>
            {!allAgents && (
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-md border p-2">
                {agents.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No agents yet. Create one in AI Agent.
                  </p>
                ) : (
                  agents.map((a) => (
                    <label key={a.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={agentIds.includes(a.id)}
                        onCheckedChange={(v) =>
                          setAgentIds((ids) =>
                            v === true ? [...ids, a.id] : ids.filter((x) => x !== a.id),
                          )
                        }
                      />
                      {a.name}
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>When to send</Label>
            <RadioGroup
              value={mode}
              onValueChange={(v) => setMode(v as MatchMode)}
              className="gap-2"
            >
              <label className="flex items-start gap-2 text-sm">
                <RadioGroupItem value="short" className="mt-0.5" />
                <span>
                  Short messages only <span className="text-muted-foreground">(recommended)</span>
                  <span className="block text-xs text-muted-foreground">
                    “showroom কোথায়?” gets this reply. A long question that only mentions the
                    keyword goes to the AI.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <RadioGroupItem value="anywhere" className="mt-0.5" />
                <span>
                  Whenever a keyword appears
                  <span className="block text-xs text-muted-foreground">
                    Any message with the keyword gets this reply, however long.
                  </span>
                </span>
              </label>
            </RadioGroup>
          </div>

          <label className="flex items-center justify-between text-sm">
            On
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending || tooMany}>
            {existing ? "Save" : "Add reply"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
