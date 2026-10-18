// [HUMAN-TOUCH · Ahasanul] The "Reply like a person" switches on an agent.
// Each switch saves at once, apart from the agent's Save button.
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";

import { useHumanTouch, useSaveHumanTouch } from "../hooks";
import { DEFAULT_HUMAN_TOUCH, type HumanTouch } from "../types";

const OPTIONS: { key: keyof HumanTouch; title: string; hint: string }[] = [
  {
    key: "address_by_name",
    title: "Sir / Ma'am by name",
    hint: "Reads the customer's name and calls them Sir or Ma'am; neither if unsure",
  },
  {
    key: "typing_delay",
    title: "Typing… and a natural pause",
    hint: "Shows typing while it writes, and doesn't answer in a split second",
  },
  {
    key: "split_messages",
    title: "Short messages",
    hint: "Sends a long reply as 2–3 short messages (Messenger, Instagram, WhatsApp)",
  },
];

export function HumanTouchSettings({ agentId }: { agentId: string }) {
  const { data = DEFAULT_HUMAN_TOUCH } = useHumanTouch(agentId);
  const save = useSaveHumanTouch(agentId);

  function toggle(key: keyof HumanTouch, value: boolean) {
    save.mutate(
      { ...data, [key]: value },
      { onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save") },
    );
  }

  return (
    <div className="rounded-lg border p-3">
      <div className="text-sm font-medium">Reply like a person</div>
      <div className="mt-2 space-y-2.5">
        {OPTIONS.map((o) => (
          <div key={o.key} className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium">{o.title}</div>
              <div className="text-xs text-muted-foreground">{o.hint}</div>
            </div>
            <Switch checked={data[o.key]} onCheckedChange={(v) => toggle(o.key, v)} />
          </div>
        ))}
      </div>
    </div>
  );
}
