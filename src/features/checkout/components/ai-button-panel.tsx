// [CHECKOUT · Ahasanul] Orders → Customer messages: per Facebook Page, whether
// the AI sends the Order Now button when a customer asks to order. On by default;
// the owner can turn it off.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useWorkspaceId } from "@/lib/orbit-context";

import { listAiButtonPagesFn, setAiButtonFn } from "../checkout.functions";

export function AiButtonPanel({ isOwner }: { isOwner: boolean }) {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const key = ["checkout", "ai-pages", workspaceId];
  const list = useServerFn(listAiButtonPagesFn);
  const set = useServerFn(setAiButtonFn);
  const pages = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
  const toggle = useMutation({
    mutationFn: (v: { integrationId: string; on: boolean }) =>
      set({ data: { workspaceId: workspaceId!, ...v } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save"),
  });

  if (!pages.data?.length) return null;
  return (
    <Card className="grid gap-3 p-4 text-sm">
      <div className="grid gap-1">
        <h3 className="font-semibold">Order button from the AI (Messenger)</h3>
        <p className="text-muted-foreground">
          When a customer clearly asks to order ("অর্ডার করতে চাই", "order korbo", "I want to
          order"), the AI answers and then sends the Order Now / Cancel buttons, at most once a day
          per chat. Order Now opens a short form; the order then shows here. Agents can also send it
          from the inbox ("Order button").
        </p>
      </div>
      {pages.data.map((p) => (
        <label key={p.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
          <span className="truncate font-medium">{p.name}</span>
          <Switch
            checked={p.on}
            disabled={!isOwner || toggle.isPending}
            onCheckedChange={(on) => toggle.mutate({ integrationId: p.id, on })}
          />
        </label>
      ))}
      {!isOwner && (
        <p className="text-muted-foreground">Only the workspace owner can change this.</p>
      )}
    </Card>
  );
}
