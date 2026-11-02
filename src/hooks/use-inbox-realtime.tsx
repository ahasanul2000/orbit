import { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useOrbit } from "@/lib/orbit-context";
import { channelMeta } from "@/components/orbit/channel-badge";

type RealtimePayload = {
  type: string;
  conversationId?: string;
  provider?: string;
  direction?: "inbound" | "outbound";
  senderName?: string;
  body?: string;
  isAi?: boolean;
  // Comment event fields
  postId?: string;
  commentId?: string;
  message?: string;
  platform?: string;
  isFromPage?: boolean;
};

/**
 * App-wide real-time SSE listener for the current workspace.
 * Invalidates queries within milliseconds of arrival and shows toast notifications.
 * Also handles live comment events for the Comments page.
 */
export function useInboxRealtime() {
  const { workspace, isOwner, assignedChannels } = useOrbit(); // [ROLE-FIX · Ahasanul] isOwner, assignedChannels
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const lastEventTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!workspace?.id || typeof window === "undefined" || typeof EventSource === "undefined") return;
    const wsId = workspace.id;
    // [ROLE-FIX · Ahasanul]
    const isOtherChannel = (integrationId?: string) =>
      !isOwner && !!integrationId && !(assignedChannels ?? []).includes(integrationId);

    let es: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let destroyed = false;

    const connect = () => {
      if (destroyed) return;
      try {
        es = new EventSource(`/api/public/inbox/stream?workspaceId=${encodeURIComponent(wsId)}`);

        es.addEventListener("message", (e) => {
          try {
            const data: RealtimePayload = JSON.parse(e.data || "{}");
            const now = Date.now();
            lastEventTimeRef.current = now;

            // ---- Handle live comment events ----
            if (data.type === "comment") {
              qc.invalidateQueries({ queryKey: ["social-posts"] });
              if (data.postId) {
                qc.invalidateQueries({ queryKey: ["social-comments", data.postId] });
              }

              // Dispatch window event so comments page can highlight new post
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("orbit:comment-received", { detail: data }));
              }

              // Toast notification when user is not on comments page
              // [ROLE-FIX · Ahasanul] A helper's popups: own channels only.
              if (!data.isFromPage && data.message && !isOtherChannel(data.integrationId)) {
                const isOnComments = location.pathname === "/comments";
                if (!isOnComments) {
                  const platformLabel = data.platform === "instagram" ? "Instagram" : "Facebook";
                  toast(`New ${platformLabel} comment from ${data.senderName || "User"}`, {
                    description: (data.message || "").slice(0, 140),
                    action: {
                      label: "View",
                      onClick: () => navigate({ to: "/comments" }),
                    },
                    duration: 5000,
                  });
                }
              }
              return;
            }

            // ---- Handle inbox message events ----
            // Instantly invalidate inbox queries across the app
            qc.invalidateQueries({ queryKey: ["conversations"] });
            qc.invalidateQueries({ queryKey: ["inbox-threads", wsId] });
            if (data.conversationId) {
              qc.invalidateQueries({ queryKey: ["messages", data.conversationId] });
            }

            // Only toast for inbound messages if user is not already looking at this exact chat
            if (data.direction === "inbound" && data.body && !isOtherChannel(data.integrationId)) {
              const currentPath = location.pathname;
              const isLookingAtChat = currentPath === "/inbox";
              
              if (!isLookingAtChat) {
                const channelKey = (data.provider || "webchat") as any;
                const meta = channelMeta(channelKey);
                const preview = data.body.slice(0, 140);
                const Icon = meta.Icon;

                toast(`New ${meta.label} message from ${data.senderName || "Customer"}`, {
                  description: preview,
                  icon: (
                    <span className={`grid h-6 w-6 place-items-center rounded-full ${meta.className}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  ),
                  action: {
                    label: "Open",
                    onClick: () => {
                      navigate({
                        to: "/inbox",
                        search: {
                          c: data.conversationId,
                          channel: channelKey,
                        } as any,
                      });
                    },
                  },
                  duration: 5000,
                });
              }
            }
          } catch (err) {
            console.warn("[inbox realtime parse error]", err);
          }
        });

        es.onerror = () => {
          es?.close();
          if (!destroyed) {
            reconnectTimeout = setTimeout(connect, 3000);
          }
        };
      } catch (err) {
        console.warn("[inbox realtime connect error]", err);
      }
    };

    connect();

    return () => {
      destroyed = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      es?.close();
    };
  }, [workspace?.id, isOwner, assignedChannels, qc, navigate, location.pathname]);
}
