import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { orbit } from "@/integrations/orbit/client";
import { useOrbit } from "@/lib/orbit-context";

export type AppNotification = {
  id: string;
  workspace_id: string;
  user_id: string;
  type: "message" | "deal" | "task" | "system" | "mention";
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export function useNotifications() {
  const { user, workspace } = useOrbit();
  const qc = useQueryClient();
  const userId = user?.id;
  const workspaceId = workspace?.id;

  const queryKey = ["notifications", workspaceId, userId];

  const query = useQuery({
    queryKey,
    enabled: !!userId && !!workspaceId,
    queryFn: async (): Promise<AppNotification[]> => {
      if (!userId || !workspaceId) return [];
      const { data, error } = await orbit
        .from("notifications" as any)
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);

      if (error) {
        console.error("Error fetching notifications:", error);
        return [];
      }
      return (data as any) ?? [];
    },
    staleTime: 5000,
    refetchInterval: 5000,
  });

  // Realtime subscription for incoming notifications
  useEffect(() => {
    if (!userId || !workspaceId) return;

    const channel = orbit
      .channel(`user-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey });
        },
      )
      .subscribe();

    return () => {
      orbit.removeChannel(channel);
    };
  }, [userId, workspaceId, qc]);

  const markAsRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await orbit
        .from("notifications" as any)
        .update({ read_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
    },
  });

  const markAllAsRead = useMutation({
    mutationFn: async () => {
      if (!userId || !workspaceId) return;
      const { error } = await orbit
        .from("notifications" as any)
        .update({ read_at: new Date().toISOString() })
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
    },
  });

  const notifications = query.data ?? [];
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return {
    notifications,
    unreadCount,
    isLoading: query.isLoading,
    markAsRead: (id: string) => markAsRead.mutate(id),
    markAllAsRead: () => markAllAsRead.mutate(),
  };
}
