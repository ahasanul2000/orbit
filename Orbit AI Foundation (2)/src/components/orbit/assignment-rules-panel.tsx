import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Loader2, GripVertical, UserRound } from "lucide-react";
import { toast } from "sonner";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAssignableMembers,
  useAssignmentRules,
  useCreateAssignmentRule,
  useDeleteAssignmentRule,
  useReorderAssignmentRules,
  useUpdateAssignmentRule,
  type AssignmentRuleInput,
} from "@/hooks/use-assignment-rules";


const CHANNELS = ["whatsapp", "messenger", "instagram", "webchat", "email", "sms", "*"];
const EMPTY_RULES: NonNullable<ReturnType<typeof useAssignmentRules>["data"]> = [];

function csv(list: string[] | null | undefined) {
  return (list ?? []).join(", ");
}
function parseCsv(v: string) {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function AssignmentRulesPanel() {
  const { data, isLoading } = useAssignmentRules();
  const fetchedRules = data ?? EMPTY_RULES;
  const { data: members = [] } = useAssignableMembers();
  const createMut = useCreateAssignmentRule();
  const updateMut = useUpdateAssignmentRule();
  const deleteMut = useDeleteAssignmentRule();
  const reorderMut = useReorderAssignmentRules();
  const [draftOpen, setDraftOpen] = useState(false);

  // Local order for optimistic drag; synced when fetched rules change.
  const [order, setOrder] = useState<string[]>([]);
  useEffect(() => {
    const nextOrder = fetchedRules.map((r) => r.id);
    setOrder((current) => {
      if (current.length === nextOrder.length && current.every((id, index) => id === nextOrder[index])) {
        return current;
      }
      return nextOrder;
    });
  }, [fetchedRules]);

  const rules = useMemo(() => {
    const map = new Map(fetchedRules.map((r) => [r.id, r]));
    return order.map((id) => map.get(id)).filter(Boolean) as typeof fetchedRules;
  }, [fetchedRules, order]);

  const nextPriority = useMemo(
    () => (rules.length ? Math.max(...rules.map((r) => r.priority)) + 10 : 100),
    [rules],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = order.indexOf(String(active.id));
    const newIndex = order.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(order, oldIndex, newIndex);
    setOrder(next);
    reorderMut.mutate(next, {
      onError: () => {
        toast.error("Could not reorder");
        setOrder(fetchedRules.map((r) => r.id));
      },
    });
  }

  return (
    <Card className="p-4 space-y-3 border-border/50">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium">Handoff assignment rules</div>
          <div className="text-xs text-muted-foreground">
            Drag to reorder — rules are evaluated top-to-bottom and the first match wins.
          </div>
        </div>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setDraftOpen((v) => !v)}>
          <Plus className="h-3.5 w-3.5" /> New rule
        </Button>
      </div>

      {draftOpen && (
        <RuleEditor
          initial={{
            name: "",
            description: "",
            priority: nextPriority,
            is_enabled: true,
            match_all: false,
            keywords: [],
            contact_tags: [],
            business_unit: null,
            channels: [],
            assignee_id: null,
            queue_tag: null,
          }}
          members={members}
          busy={createMut.isPending}
          onCancel={() => setDraftOpen(false)}
          onSave={async (payload) => {
            await createMut.mutateAsync(payload);
            toast.success("Rule created");
            setDraftOpen(false);
          }}
        />
      )}

      {isLoading ? (
        <div className="text-xs text-muted-foreground py-4 flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> Loading rules…
        </div>
      ) : rules.length === 0 && !draftOpen ? (
        <div className="text-xs text-muted-foreground border border-dashed rounded-md p-4 text-center">
          No rules yet. The AI will fall back to the default handoff behaviour.
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={order} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {rules.map((r, idx) => (
                <RuleRow
                  key={r.id}
                  rank={idx + 1}
                  rule={r}
                  members={members}
                  onToggle={(v) => updateMut.mutate({ id: r.id, patch: { is_enabled: v } })}
                  onDelete={() =>
                    deleteMut.mutate(r.id, {
                      onSuccess: () => toast.success("Rule deleted"),
                    })
                  }
                  onSave={async (patch) => {
                    await updateMut.mutateAsync({ id: r.id, patch });
                    toast.success("Rule saved");
                  }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </Card>
  );
}


type Member = {
  user_id: string;
  full_name: string | null;
  email: string | null;
};

function RuleRow({
  rank,
  rule,
  members,
  onToggle,
  onDelete,
  onSave,
}: {
  rank: number;
  rule: {
    id: string;
    name: string;
    description: string | null;
    priority: number;
    is_enabled: boolean;
    match_all: boolean;
    keywords: string[] | null;
    contact_tags: string[] | null;
    business_unit: string | null;
    channels: string[] | null;
    assignee_id: string | null;
    queue_tag: string | null;
  };
  members: Member[];
  onToggle: (v: boolean) => void;
  onDelete: () => void;
  onSave: (patch: Partial<AssignmentRuleInput>) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const assignee = members.find((m) => m.user_id === rule.assignee_id);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: rule.id,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`border rounded-md bg-background ${isDragging ? "shadow-lg" : ""}`}
    >
      <div className="flex items-center gap-2 p-2.5">
        <button
          type="button"
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none"
          aria-label="Drag to reorder"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <Badge variant="outline" className="text-[10px] font-mono">
          #{rank}
        </Badge>
        <button
          type="button"
          className="flex-1 text-left"
          onClick={() => setExpanded((v) => !v)}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">{rule.name}</span>
            <Badge variant="outline" className="text-[10px]">
              {rule.match_all ? "match all" : "match any"}
            </Badge>

            {assignee && (
              <Badge variant="secondary" className="text-[10px] gap-1">
                <UserRound className="h-3 w-3" />
                {assignee.full_name || assignee.email}
              </Badge>
            )}
            {rule.queue_tag && (
              <Badge variant="secondary" className="text-[10px]">
                #{rule.queue_tag}
              </Badge>
            )}
          </div>
          {rule.description && (
            <div className="text-[11px] text-muted-foreground mt-0.5">{rule.description}</div>
          )}
        </button>
        <Switch checked={rule.is_enabled} onCheckedChange={onToggle} />
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      {expanded && (
        <div className="border-t p-3">
          <RuleEditor
            initial={{
              name: rule.name,
              description: rule.description ?? "",
              priority: rule.priority,
              is_enabled: rule.is_enabled,
              match_all: rule.match_all,
              keywords: rule.keywords ?? [],
              contact_tags: rule.contact_tags ?? [],
              business_unit: rule.business_unit,
              channels: rule.channels ?? [],
              assignee_id: rule.assignee_id,
              queue_tag: rule.queue_tag,
            }}
            members={members}
            busy={false}
            onCancel={() => setExpanded(false)}
            onSave={async (payload) => {
              await onSave(payload);
              setExpanded(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

function RuleEditor({
  initial,
  members,
  busy,
  onCancel,
  onSave,
}: {
  initial: AssignmentRuleInput;
  members: Member[];
  busy: boolean;
  onCancel: () => void;
  onSave: (payload: AssignmentRuleInput) => Promise<void>;
}) {
  const [form, setForm] = useState<AssignmentRuleInput>(initial);
  const set = <K extends keyof AssignmentRuleInput>(k: K, v: AssignmentRuleInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px]">Name</Label>
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="VIP escalations" />
        </div>
        <div>
          <Label className="text-[11px]">Priority (lower runs first)</Label>
          <Input
            type="number"
            value={form.priority}
            onChange={(e) => set("priority", Number(e.target.value) || 0)}
          />
        </div>
      </div>

      <div>
        <Label className="text-[11px]">Description</Label>
        <Textarea
          rows={2}
          value={form.description ?? ""}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What does this rule do?"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px]">Keywords (comma separated)</Label>
          <Input
            value={csv(form.keywords)}
            onChange={(e) => set("keywords", parseCsv(e.target.value))}
            placeholder="refund, cancel, angry"
          />
        </div>
        <div>
          <Label className="text-[11px]">Contact tags (comma separated)</Label>
          <Input
            value={csv(form.contact_tags)}
            onChange={(e) => set("contact_tags", parseCsv(e.target.value))}
            placeholder="vip, enterprise"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px]">Business unit</Label>
          <Input
            value={form.business_unit ?? ""}
            onChange={(e) => set("business_unit", e.target.value || null)}
            placeholder="sales, support…"
          />
        </div>
        <div>
          <Label className="text-[11px]">Channels (comma separated; * = any)</Label>
          <Input
            value={csv(form.channels)}
            onChange={(e) => set("channels", parseCsv(e.target.value))}
            placeholder={CHANNELS.join(", ")}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px]">Assign to</Label>
          <Select
            value={form.assignee_id ?? "none"}
            onValueChange={(v) => set("assignee_id", v === "none" ? null : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Unassigned queue" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned (queue only)</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.user_id} value={m.user_id}>
                  {m.full_name || m.email || m.user_id.slice(0, 8)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-[11px]">Queue tag</Label>
          <Input
            value={form.queue_tag ?? ""}
            onChange={(e) => set("queue_tag", e.target.value || null)}
            placeholder="tier-2, billing…"
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-xs">
          <Switch checked={form.match_all} onCheckedChange={(v) => set("match_all", v)} />
          Require ALL conditions to match
        </label>
        <label className="flex items-center gap-2 text-xs">
          <Switch checked={form.is_enabled} onCheckedChange={(v) => set("is_enabled", v)} />
          Enabled
        </label>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          className="gap-1.5"
          disabled={busy || !form.name.trim()}
          onClick={() => onSave(form)}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Save rule
        </Button>
      </div>
    </div>
  );
}
