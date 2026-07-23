import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useOrbit } from "@/lib/orbit-context";
import { channelMeta } from "@/components/orbit/channel-badge";

type MessageRow = {
  id: string;
  workspace_id: string;
  conversation_id: string;
  body: string;
  direction: "inbound" | "outbound";
  is_ai: boolean;
  created_at: string;
};

type ConversationRow = {
  id: string;
  workspace_id: string;
  channel: string;
  contact_id: string | null;
};

/**
 * App-wide realtime subscription for the current workspace.
 * Toasts inbound messages with a per-channel colored icon so users can
 * instantly tell WhatsApp / Messenger / Instagram / Email / SMS apart.
 */
export function useInboxRealtime() {
  const { workspace, user } = useOrbit();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const convCache = useRef<Map<string, ConversationRow>>(new Map());

  useEffect(() => {
    if (!workspace?.id) return;
    const wsId = workspace.id;
    convCache.current = new Map();

    const refreshInbox = (conversationId?: string) => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["inbox-threads", wsId] });
      void qc.refetchQueries({ queryKey: ["inbox-threads", wsId], type: "active" });
      if (conversationId) {
        qc.invalidateQueries({ queryKey: ["messages", conversationId] });
      }
    };

    const channel = supabase
      .channel(`inbox:${wsId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `workspace_id=eq.${wsId}` },
        async (payload) => {
          const msg = payload.new as MessageRow;
          refreshInbox(msg.conversation_id);

          if (msg.direction !== "inbound") return;

          let conv = convCache.current.get(msg.conversation_id) ?? null;
          if (!conv) {
            const { data } = await supabase
              .from("conversations")
              .select("id, workspace_id, channel, contact_id")
              .eq("id", msg.conversation_id)
              .maybeSingle();
            if (data) {
              conv = data as ConversationRow;
              convCache.current.set(conv.id, conv);
            }
          }

          const channelKey = conv?.channel ?? "webchat";
          const meta = channelMeta(channelKey);
          const preview = msg.body?.slice(0, 140) ?? "New message";
          const Icon = meta.Icon;

          toast(`New ${meta.label} message`, {
            description: preview,
            icon: (
              <span className={`grid h-6 w-6 place-items-center rounded-full ${meta.className}`}>
                <Icon className="h-3.5 w-3.5" />
              </span>
            ),
            action: {
              label: "Open",
              onClick: () => navigate({ to: "/inbox" }),
            },
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations", filter: `workspace_id=eq.${wsId}` },
        (payload) => {
          const conv = (payload.new ?? payload.old) as ConversationRow;
          if (conv) convCache.current.set(conv.id, conv);
          refreshInbox(conv?.id);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `workspace_id=eq.${wsId}` },
        (payload) => {
          const msg = payload.new as MessageRow;
          refreshInbox(msg.conversation_id);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [workspace?.id, user?.id, qc, navigate]);
}
