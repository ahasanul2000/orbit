import { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useOrbit } from "@/lib/orbit-context";
import { channelMeta } from "@/components/orbit/channel-badge";
import { canAccessPath, getDefaultRouteForUser } from "@/features/users/permissions";
import type { HelperUserPermissions } from "@/features/users/types";

type RealtimePayload = {
  type: string;
  conversationId?: string;
  provider?: string;
  direction?: "inbound" | "outbound";
  senderName?: string;
  body?: string;
  isAi?: boolean;
  integrationId?: string;
  // Comment event fields
  postId?: string;
  commentId?: string;
  message?: string;
  platform?: string;
  isFromPage?: boolean;
  // User permission event fields
  userId?: string;
  memberId?: string;
  permissions?: Record<string, boolean>;
  assignedChannels?: string[];
  roleTitle?: string;
};

/**
 * App-wide real-time SSE listener for the current workspace.
 * Invalidates queries within milliseconds of arrival and shows toast notifications.
 * Also handles live comment events for the Comments page and live user permission updates.
 */
export function useInboxRealtime() {
  const { workspace, user, isOwner, assignedChannels, refresh, signOut } = useOrbit();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const lastEventTimeRef = useRef<number>(0);

  const userRef = useRef(user);
  userRef.current = user;
  const isOwnerRef = useRef(isOwner);
  isOwnerRef.current = isOwner;
  const assignedChannelsRef = useRef(assignedChannels);
  assignedChannelsRef.current = assignedChannels;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const locationRef = useRef(location);
  locationRef.current = location;

  useEffect(() => {
    if (!workspace?.id || typeof window === "undefined" || typeof EventSource === "undefined") return;
    const wsId = workspace.id;

    const isOtherChannel = (integrationId?: string) =>
      !isOwnerRef.current && !!integrationId && !(assignedChannelsRef.current ?? []).includes(integrationId);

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

            // ---- Handle live permission updates for helper users ----
            if (data.type === "user_permissions_updated") {
              // Invalidate workspace team & activity queries for all users viewing those tables
              qc.invalidateQueries({ queryKey: ["workspace_users"] });
              qc.invalidateQueries({ queryKey: ["workspace_activities"] });

              const currentUserId = userRef.current?.id;
              if (currentUserId && data.userId === currentUserId) {
                void (async () => {
                  try {
                    const updated = await refreshRef.current({ background: true, force: true });
                    qc.invalidateQueries();
                    toast.info("Your permissions have been updated by the workspace owner.", {
                      duration: 5000,
                    });

                    // Validate route accessibility under new permissions
                    const currentPath = locationRef.current.pathname;
                    const newPerms = (updated?.permissions ?? data.permissions ?? {}) as HelperUserPermissions;
                    const updatedIsOwner = updated?.role === "owner";
                    const canStillAccess = canAccessPath(
                      currentPath,
                      updatedIsOwner,
                      (perm) => Boolean(newPerms[perm]),
                    );

                    if (!canStillAccess) {
                      const fallbackRoute = getDefaultRouteForUser(
                        updatedIsOwner,
                        (perm) => Boolean(newPerms[perm]),
                      );
                      navigateRef.current({ to: fallbackRoute as any, replace: true });
                    }
                  } catch (err) {
                    console.error("[useInboxRealtime] Failed to refresh permissions:", err);
                  }
                })();
              }
              return;
            }

            // ---- Handle helper user account deletion ----
            if (data.type === "user_deleted") {
              qc.invalidateQueries({ queryKey: ["workspace_users"] });
              qc.invalidateQueries({ queryKey: ["workspace_activities"] });

              const currentUserId = userRef.current?.id;
              if (currentUserId && data.userId === currentUserId) {
                void (async () => {
                  try {
                    toast.error("Your account has been removed from this workspace.");
                    await signOutRef.current();
                    navigateRef.current({ to: "/auth" as any, replace: true });
                  } catch (err) {
                    console.error("[useInboxRealtime] Failed to sign out deleted user:", err);
                  }
                })();
              }
              return;
            }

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
              if (!data.isFromPage && data.message && !isOtherChannel(data.integrationId)) {
                const isOnComments = locationRef.current.pathname === "/comments";
                if (!isOnComments) {
                  const platformLabel = data.platform === "instagram" ? "Instagram" : "Facebook";
                  toast(`New ${platformLabel} comment from ${data.senderName || "User"}`, {
                    description: (data.message || "").slice(0, 140),
                    action: {
                      label: "View",
                      onClick: () => navigateRef.current({ to: "/comments" }),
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
              const currentPath = locationRef.current.pathname;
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
                      navigateRef.current({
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
  }, [workspace?.id, qc]);
}
