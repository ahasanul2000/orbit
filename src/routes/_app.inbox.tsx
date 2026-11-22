import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDot,
  ExternalLink,
  Info,
  Inbox as InboxIcon,
  Loader2,
  MailOpen,
  MoreHorizontal,
  Paperclip,
  Pin,
  Plus,
  Search,
  Send,
  Smile,
  Sparkles,
  RefreshCw,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";

import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ChannelBadge, ChannelIcon, channelMeta } from "@/components/orbit/channel-badge";
import { QUICK_EMOJIS, SAVED_REPLIES, timeAgo } from "@/lib/demo";
import { useDeployments } from "@/hooks/use-agent-deployments";
import {
  listInboxThreads,
  sendInboxReply,
  syncMetaInbox,
  updateInboxConversation,
  type InboxConversationDTO,
  type InboxMessageDTO,
} from "@/lib/inbox.functions";
import { listIntegrations } from "@/lib/integrations.functions";
import { useWorkspaceId } from "@/lib/orbit-context";
import { cn } from "@/lib/utils";
// [ORDERS · Ahasanul]
import { CreateOrderButton } from "@/features/orders/components/create-order-button";
// [CHECKOUT · Ahasanul]
import { SendOrderButton } from "@/features/checkout/components/send-order-button";

export const Route = createFileRoute("/_app/inbox")({
  head: () => ({ meta: [{ title: "Inbox — Orbit Chatbot" }] }),
  component: InboxPage,
});

type ConvState = {
  id: string;
  channel: "whatsapp" | "messenger" | "instagram" | "tiktok" | "email" | "webchat";
  status: "open" | "pending" | "resolved";
  preview: string;
  unread: number;
  lastAt: Date;
  tags: string[];
  assignee: string;
  aiReplyEnabled: boolean;
  selectedAgent: InboxConversationDTO["selectedAgent"];
  selectedChatAgent: InboxConversationDTO["selectedChatAgent"];
  starred: boolean;
  pinned: boolean;
  contact: InboxConversationDTO["contact"];
  integrationId: string | null;
  pageId: string | null;
};

type MsgAttachment = { type: string; url: string; name?: string; mime?: string };

type DemoMessage = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  at: Date;
  sender: string;
  isAi?: boolean;
  status?: "sent" | "delivered" | "read";
  attachments?: MsgAttachment[];
};
type DemoConversation = ConvState;

type ThreadMap = Record<string, DemoMessage[]>;

const STATUS_OPTIONS = ["all", "open", "pending", "resolved"] as const;
const CHANNEL_OPTIONS = [
  "all",
  "messenger",
  "whatsapp",
  "instagram",
  "webchat",
  "tiktok",
] as const;

function toConvState(c: InboxConversationDTO): ConvState {
  return {
    id: c.id,
    channel: c.channel,
    status: c.status,
    preview: c.preview,
    unread: c.unread,
    lastAt: new Date(c.lastAtISO),
    tags: c.tags,
    assignee: c.assignee,
    aiReplyEnabled: c.aiReplyEnabled ?? true,
    selectedAgent: c.selectedAgent,
    selectedChatAgent: c.selectedChatAgent,
    starred: false,
    pinned: false,
    contact: c.contact,
    integrationId: c.integrationId ?? null,
    pageId: c.pageId ?? null,
  };
}

function fbTimestamp(d: Date) {
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}
function toMsg(m: InboxMessageDTO): DemoMessage {
  return {
    id: m.id,
    direction: m.direction,
    body: m.body,
    at: new Date(m.atISO),
    sender: m.sender,
    isAi: m.isAi,
    status: m.status ?? undefined,
    attachments: Array.isArray(m.attachments) ? m.attachments : [],
  };
}

function ExpandableBadge({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Badge
      variant="outline"
      onClick={(e) => {
        e.stopPropagation();
        setExpanded((prev) => !prev);
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        setExpanded(true);
      }}
      onMouseUp={(e) => {
        e.stopPropagation();
        setExpanded(false);
      }}
      onMouseLeave={() => setExpanded(false)}
      onTouchStart={(e) => {
        e.stopPropagation();
        setExpanded(true);
      }}
      onTouchEnd={(e) => {
        e.stopPropagation();
        setExpanded(false);
      }}
      className={cn(
        "cursor-pointer select-none transition-all duration-150",
        expanded
          ? "max-w-none whitespace-normal z-10 shadow-sm ring-1 ring-primary/40"
          : "max-w-28 truncate",
        className,
      )}
      title={expanded ? "Click or release to collapse" : `${text} (Click or hold to expand)`}
    >
      {text}
    </Badge>
  );
}

function EmptyInbox({ onSync, isSyncing }: { onSync: () => void; isSyncing: boolean }) {
  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full items-center justify-center bg-secondary/20 p-8">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border bg-card">
          <InboxIcon className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-lg font-semibold">No conversations yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Connect WhatsApp, Messenger or Instagram in Settings → Integrations, then message your
          connected page/number. Incoming messages appear here in real time.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={onSync}
            disabled={isSyncing}
          >
            {isSyncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Sync messages
          </Button>
          <Link to="/settings" search={{ tab: "integrations" }}>
            <Button size="sm" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Connect a channel
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

function InboxPage() {
  const workspaceId = useWorkspaceId();
  const listFn = useServerFn(listInboxThreads);
  const sendFn = useServerFn(sendInboxReply);
  const updateFn = useServerFn(updateInboxConversation);
  const syncFn = useServerFn(syncMetaInbox);
  const listIntegrationsFn = useServerFn(listIntegrations);
  const qc = useQueryClient();
  const { data: deployments = [] } = useDeployments();
  const [customTagInput, setCustomTagInput] = useState("");
  const [isUpdatingAi, setIsUpdatingAi] = useState(false);

  const { data: integrationsData } = useQuery({
    queryKey: ["integrations", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listIntegrationsFn({ data: { workspace_id: workspaceId! } }),
  });

  const connectedIntegrations = useMemo(() => {
    return (integrationsData ?? []).filter((r: any) => r.status === "connected");
  }, [integrationsData]);

  const integrationMap = useMemo(() => {
    return new Map<string, any>(connectedIntegrations.map((i: any) => [i.id, i]));
  }, [connectedIntegrations]);

  const getAccountsForChannel = (ch: string) => {
    return connectedIntegrations.filter((i: any) => i.provider === ch);
  };

  const { data, isLoading } = useQuery({
    queryKey: ["inbox-threads", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => listFn({ data: { workspaceId: workspaceId! } }),
    refetchInterval: () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return 8_000;
      }
      return 2_000;
    },
    refetchOnWindowFocus: true,
  });

  const [conversations, setConversations] = useState<ConvState[]>([]);
  const [threads, setThreads] = useState<ThreadMap>({});
  const [activeId, setActiveId] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);
  const [autoSynced, setAutoSynced] = useState(false);
  const syncInFlightRef = useRef(false);
  const [syncStatus, setSyncStatus] = useState<{
    at: Date | null;
    ok: boolean | null;
    inserted: number;
    error: string | null;
    source: "manual" | "auto" | null;
  }>({ at: null, ok: null, inserted: 0, error: null, source: null });

  function recordSyncResult(result: Awaited<ReturnType<typeof syncFn>>, source: "manual" | "auto") {
    const failed = result.providers.find((p) => !p.ok);
    setSyncStatus({
      at: new Date(),
      ok: !failed && result.checkedProviders > 0,
      inserted: result.insertedMessages,
      error: failed?.error ?? (result.checkedProviders === 0 ? "No Meta channel connected" : null),
      source,
    });
  }

  const syncMutation = useMutation({
    mutationFn: () => syncFn({ data: { workspaceId: workspaceId! } }),
    onSuccess: (result) => {
      recordSyncResult(result, "manual");
      if (result.insertedMessages > 0) {
        toast.success(
          `${result.insertedMessages} message${result.insertedMessages === 1 ? "" : "s"} synced`,
        );
      } else if (result.checkedProviders === 0) {
        toast.error("No Messenger or Instagram channel is connected yet.");
      } else {
        const failed = result.providers.find((provider) => !provider.ok);
        toast(failed ? "Sync could not read Meta inbox" : "No new messages found", {
          description:
            failed?.error ??
            "If you just sent a message, confirm it was sent to the connected Page.",
        });
      }
      qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error: Error) => {
      setSyncStatus({
        at: new Date(),
        ok: false,
        inserted: 0,
        error: error.message,
        source: "manual",
      });
      toast.error(error.message);
    },
  });

  function runSync() {
    if (!workspaceId || syncMutation.isPending) return;
    qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
    qc.invalidateQueries({ queryKey: ["conversations"] });
    syncMutation.mutate();
  }

  useEffect(() => {
    if (!data) return;
    const rawConvs = data.conversations.map((c) => toConvState(c));
    const convs: ConvState[] = [];
    const seenKeys = new Set<string>();
    for (const c of rawConvs) {
      const key = c.id;
      const contentKey = `${c.contact?.name || ""}|${c.preview}|${c.lastAt.getTime()}`;
      if (!seenKeys.has(key) && !seenKeys.has(contentKey)) {
        seenKeys.add(key);
        seenKeys.add(contentKey);
        convs.push(c);
      }
    }

    const map: ThreadMap = {};
    for (const [cid, list] of Object.entries(data.messagesByConv)) {
      map[cid] = list.map(toMsg);
    }
    setConversations((prevList) => {
      const prevMap = new Map(prevList.map((p) => [p.id, p]));
      return convs.map((c) => {
        const prev = prevMap.get(c.id);
        if (!prev) return c;
        return {
          ...c,
          starred: prev.starred,
          pinned: prev.pinned,
          aiReplyEnabled: isUpdatingAi && c.id === activeId ? prev.aiReplyEnabled : c.aiReplyEnabled,
        };
      });
    });
    setThreads(map);
    setActiveId((prev) => (prev && convs.some((c) => c.id === prev) ? prev : (convs[0]?.id ?? "")));
    setHydrated(true);
  }, [data]);

  // Auto-sync immediately whenever entering inbox
  useEffect(() => {
    if (!workspaceId) return;
    syncMutation.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId || !hydrated) return;
    let cancelled = false;

    const syncLatest = async () => {
      if (cancelled || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      try {
        const result = await syncFn({ data: { workspaceId } });
        if (cancelled) return;
        recordSyncResult(result, "auto");
        if (result.insertedMessages > 0) {
          qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
          qc.invalidateQueries({ queryKey: ["conversations"] });
        }
      } catch (err) {
        if (!cancelled) {
          setSyncStatus({
            at: new Date(),
            ok: false,
            inserted: 0,
            error: err instanceof Error ? err.message : String(err),
            source: "auto",
          });
        }
      } finally {
        syncInFlightRef.current = false;
      }
    };

    // Run once immediately on mount, then interval
    void syncLatest();
    const timer = window.setInterval(syncLatest, 4_000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void syncLatest();
        void qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [workspaceId, hydrated, syncFn, qc]);

  // Real-time SSE stream for instant message arrival (<50ms)
  useEffect(() => {
    if (!workspaceId || typeof window === "undefined" || typeof EventSource === "undefined") return;
    let es: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let isCancelled = false;

    const connect = () => {
      if (isCancelled) return;
      try {
        es = new EventSource(`/api/public/inbox/stream?workspaceId=${encodeURIComponent(workspaceId)}`);
        es.addEventListener("message", () => {
          void qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
        });
        es.onerror = () => {
          es?.close();
          if (!isCancelled) {
            reconnectTimeout = setTimeout(connect, 3000);
          }
        };
      } catch (err) {
        console.warn("[inbox sse connect error]", err);
      }
    };

    connect();

    return () => {
      isCancelled = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      es?.close();
    };
  }, [workspaceId, qc]);

  // ---- ui state ----------------------------------------------------------
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_OPTIONS)[number]>("all");
  const [channelFilter, setChannelFilter] = useState<(typeof CHANNEL_OPTIONS)[number]>("all");
  const [selectedIntegrationId, setSelectedIntegrationId] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<{ name: string; size: string }[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const draftRef = useRef<HTMLTextAreaElement | null>(null);

  // Set of all connected integration IDs and external account / Page IDs
  const allConnectedIntegrationIds = useMemo(() => {
    return new Set(connectedIntegrations.map((i: any) => i.id));
  }, [connectedIntegrations]);

  const allConnectedPageIds = useMemo(() => {
    return new Set(
      connectedIntegrations
        .map((i: any) => (i.external_account_id ? String(i.external_account_id) : null))
        .filter(Boolean),
    );
  }, [connectedIntegrations]);

  // ---- derived list ------------------------------------------------------
  const filtered = useMemo(() => {
    const integrationsLoaded = integrationsData !== undefined;
    const selectedAccount = selectedIntegrationId ? integrationMap.get(selectedIntegrationId) : null;
    const selectedPageId = selectedAccount?.external_account_id
      ? String(selectedAccount.external_account_id)
      : null;

    const channelAccounts = channelFilter !== "all" ? getAccountsForChannel(channelFilter) : [];
    const channelConnectedIntegrationIds = new Set(channelAccounts.map((a: any) => a.id));
    const channelConnectedPageIds = new Set(
      channelAccounts
        .map((a: any) => (a.external_account_id ? String(a.external_account_id) : null))
        .filter(Boolean),
    );

    const isWebchatConnected = connectedIntegrations.some((i: any) => i.provider === "webchat");

    return conversations
      .filter((c) => {
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
        if (channelFilter !== "all" && c.channel !== channelFilter) return false;

        // Disconnected channels must NEVER be shown in inbox.
        // If integrationsData is still loading, server-side listInboxThreads has already filtered
        // by currently connected channels, so do not prematurely prune on empty client state.
        if (integrationsLoaded) {
          if (c.channel === "webchat") {
            if (!isWebchatConnected) return false;
          } else {
            const matchesAnyConnectedAccount =
              Boolean(c.integrationId && allConnectedIntegrationIds.has(c.integrationId)) ||
              Boolean(c.pageId && allConnectedPageIds.has(String(c.pageId)));

            if (!matchesAnyConnectedAccount) return false;
          }
        }

        if (selectedIntegrationId) {
          const matchIntegration = c.integrationId === selectedIntegrationId;
          const matchPage = Boolean(selectedPageId && c.pageId && String(c.pageId) === selectedPageId);
          if (!matchIntegration && !matchPage) return false;
        } else if (channelFilter !== "all") {
          if (channelFilter === "webchat") {
            if (integrationsLoaded && !isWebchatConnected) return false;
          } else if (integrationsLoaded) {
            const matchChannelInteg = Boolean(c.integrationId && channelConnectedIntegrationIds.has(c.integrationId));
            const matchChannelPage = Boolean(c.pageId && channelConnectedPageIds.has(String(c.pageId)));
            if (!matchChannelInteg && !matchChannelPage) return false;
          }
        }

        if (unreadOnly && c.unread === 0) return false;
        if (query) {
          const q = query.toLowerCase();
          if (
            !c.contact.name.toLowerCase().includes(q) &&
            !c.contact.company.toLowerCase().includes(q) &&
            !c.preview.toLowerCase().includes(q)
          )
            return false;
        }
        return true;
      })
      .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
  }, [
    conversations,
    statusFilter,
    channelFilter,
    selectedIntegrationId,
    integrationMap,
    connectedIntegrations,
    allConnectedIntegrationIds,
    allConnectedPageIds,
    unreadOnly,
    query,
    integrationsData,
  ]);

  const active = useMemo(() => {
    if (!filtered || filtered.length === 0) return null;
    return filtered.find((c) => c.id === activeId) ?? filtered[0];
  }, [filtered, activeId]);

  const activeMatchedInteg = useMemo(() => {
    if (!active) return null;
    return (
      (active.integrationId ? integrationMap.get(active.integrationId) : null) ||
      (active.pageId
        ? connectedIntegrations.find(
            (i: any) => String(i.external_account_id) === String(active.pageId),
          )
        : null)
    );
  }, [active, integrationMap, connectedIntegrations]);
  const activePageDisplayName = activeMatchedInteg?.metadata?.display_name;

  const messages = active ? (threads[active.id] ?? []) : [];

  const isMetaChannel = active?.channel === "messenger" || active?.channel === "instagram";

  const lastInboundMsg = useMemo(() => {
    if (!messages || messages.length === 0) return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].direction === "inbound") {
        return messages[i];
      }
    }
    return null;
  }, [messages]);

  // Use the most recent timestamp between last inbound message and conversation's latest activity
  const lastCustomerDate = useMemo(() => {
    const inboundTime = lastInboundMsg?.at ? new Date(lastInboundMsg.at).getTime() : 0;
    const convTime = active?.lastAt ? new Date(active.lastAt).getTime() : 0;
    const maxTime = Math.max(inboundTime, convTime);
    return maxTime > 0 ? new Date(maxTime) : null;
  }, [lastInboundMsg, active?.lastAt]);

  const { isPastSevenDays, isBetween24hAnd7d } = useMemo(() => {
    if (!isMetaChannel || !lastCustomerDate) {
      return { isPastSevenDays: false, isBetween24hAnd7d: false };
    }
    const elapsed = Date.now() - new Date(lastCustomerDate).getTime();
    const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
    const ONE_DAY = 24 * 60 * 60 * 1000;
    return {
      isPastSevenDays: elapsed > SEVEN_DAYS,
      isBetween24hAnd7d: elapsed > ONE_DAY && elapsed <= SEVEN_DAYS,
    };
  }, [isMetaChannel, lastCustomerDate]);

  const totalUnread = useMemo(() => {
    return filtered.reduce((a, c) => a + c.unread, 0);
  }, [filtered]);

  const isChannelAiEnabled = useMemo(() => {
    if (!active) return false;
    const integId = activeMatchedInteg?.id || active.integrationId;
    return (deployments as any[]).some((d: any) =>
      d.is_enabled &&
      (
        (integId && d.integration_id === integId) ||
        (active.channel === "webchat" && (!d.integration_id || d.integration_id === integId)) ||
        (activeMatchedInteg && d.integration_id === activeMatchedInteg.id) ||
        (active.channel && connectedIntegrations.some((i: any) => i.id === d.integration_id && i.provider === active.channel))
      )
    );
  }, [active, activeMatchedInteg, deployments, connectedIntegrations]);

  const isConvAiOn = active ? active.aiReplyEnabled !== false : true;

  const SUGGESTED_TAGS = useMemo(
    () => ["VIP", "Lead", "Customer", "Urgent", "Follow-Up", "Support", "Trial", "Champion"],
    [],
  );

  // ---- effects -----------------------------------------------------------
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, activeId, isTyping]);

  useEffect(() => {
    if (filtered.length > 0 && !filtered.some((c) => c.id === activeId)) {
      setActiveId(filtered[0].id);
    }
  }, [filtered, activeId]);

  // mark active conversation as read when opened
  useEffect(() => {
    if (!activeId || !workspaceId) return;
    const c = conversations.find((x) => x.id === activeId);
    if (!c || c.unread === 0) return;
    setConversations((cs) => cs.map((x) => (x.id === activeId ? { ...x, unread: 0 } : x)));
    void updateFn({
      data: { workspaceId, conversationId: activeId, patch: { unread_count: 0 } },
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  if (isLoading && !hydrated) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] w-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (hydrated && filtered.length === 0 && conversations.length === 0)
    return <EmptyInbox onSync={runSync} isSyncing={syncMutation.isPending} />;

  // ---- mutations ---------------------------------------------------------
  function patchConv(id: string, patch: Partial<ConvState>) {
    setConversations((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  async function handleToggleAi(enabled: boolean) {
    if (!workspaceId || !active || !isChannelAiEnabled || isUpdatingAi) return;
    setIsUpdatingAi(true);
    patchConv(active.id, { aiReplyEnabled: enabled });
    try {
      await updateFn({
        data: {
          workspaceId,
          conversationId: active.id,
          patch: { ai_reply_enabled: enabled },
        },
      });
      toast.success(
        enabled
          ? "AI auto-reply enabled for this conversation"
          : "AI auto-reply paused for this conversation",
      );
      qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
    } catch (err) {
      patchConv(active.id, { aiReplyEnabled: !enabled });
      toast.error(err instanceof Error ? err.message : "Failed to update AI setting");
    } finally {
      setIsUpdatingAi(false);
    }
  }

  async function handleAddTag(tag: string) {
    const clean = tag.trim();
    if (!clean || !workspaceId || !active) return;
    if (active.tags.includes(clean)) {
      toast.error(`"${clean}" is already added`);
      return;
    }
    const nextTags = [...active.tags, clean];
    patchConv(active.id, { tags: nextTags });
    setCustomTagInput("");
    try {
      await updateFn({
        data: {
          workspaceId,
          conversationId: active.id,
          patch: { tags: nextTags },
        },
      });
      toast.success(`Tagged "${clean}"`);
      qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
    } catch (err) {
      patchConv(active.id, { tags: active.tags });
      toast.error(err instanceof Error ? err.message : "Failed to add tag");
    }
  }

  async function handleRemoveTag(tag: string) {
    if (!workspaceId || !active) return;
    const nextTags = active.tags.filter((t) => t !== tag);
    patchConv(active.id, { tags: nextTags });
    try {
      await updateFn({
        data: {
          workspaceId,
          conversationId: active.id,
          patch: { tags: nextTags },
        },
      });
      toast.success(`Removed tag "${tag}"`);
      qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
    } catch (err) {
      patchConv(active.id, { tags: active.tags });
      toast.error(err instanceof Error ? err.message : "Failed to remove tag");
    }
  }

  function appendMessage(convId: string, msg: DemoMessage) {
    setThreads((t) => ({ ...t, [convId]: [...(t[convId] ?? []), msg] }));
    patchConv(convId, { preview: msg.body, lastAt: msg.at });
  }

  async function sendReply() {
    if (isPastSevenDays) {
      toast.error("Cannot send reply: Meta's 7-day messaging window has expired for this conversation.");
      return;
    }
    const body = draft.trim();
    if (!body || sending || !workspaceId || !active) return;
    const now = new Date();
    const tempId = `tmp-${now.getTime()}`;
    const optimistic: DemoMessage = {
      id: tempId,
      direction: "outbound",
      body,
      at: now,
      sender: "You",
      status: "sent",
    };
    appendMessage(active.id, optimistic);
    setDraft("");
    setAttachments([]);
    setSending(true);
    try {
      const res = await sendFn({
        data: { workspaceId, conversationId: active.id, text: body },
      });
      setThreads((t) => ({
        ...t,
        [active.id]: (t[active.id] ?? []).map((m) =>
          m.id === tempId
            ? {
                ...m,
                id: res.id,
                at: new Date(res.createdAt),
                status: res.deliveryStatus === "failed" ? undefined : "sent",
              }
            : m,
        ),
      }));
      if (res.deliveryStatus === "failed") {
        toast.error("Provider delivery failed — message saved as failed.");
      }
      qc.invalidateQueries({ queryKey: ["inbox-threads", workspaceId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Send failed");
      setThreads((t) => ({
        ...t,
        [active.id]: (t[active.id] ?? []).filter((m) => m.id !== tempId),
      }));
    } finally {
      setSending(false);
    }
  }

  function insertSnippet(text: string) {
    setDraft((d) => (d ? `${d} ${text}` : text));
    draftRef.current?.focus();
  }

  function generateAiReply() {
    toast("AI reply", {
      description:
        "Deploy an AI Agent on this channel from AI Agents → Deployments to auto-draft replies.",
    });
  }

  function onDraftKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void sendReply();
    }
    // slash-command autocomplete: type "/x " → paste snippet
    if (e.key === " " && draft.startsWith("/")) {
      const match = SAVED_REPLIES.find((r) => r.shortcut === draft.trim());
      if (match) {
        e.preventDefault();
        setDraft(match.body);
      }
    }
  }

  function attachFile() {
    toast("Attachments", { description: "File attachments in outbound replies are coming soon." });
  }

  // ---- render ------------------------------------------------------------
  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full">
      {/* ============ Conversation list ============ */}
      <aside
        className={cn(
          "w-full shrink-0 flex-col border-r bg-card md:flex md:w-80",
          mobileOpen ? "hidden md:flex" : "flex",
        )}
      >
        <div className="border-b p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <InboxIcon className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Inbox</h2>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-[10px]">
                {totalUnread} unread
              </Badge>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={runSync} disabled={syncMutation.isPending}>
                    {syncMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-2 h-4 w-4" />
                    )}
                    Sync latest Meta messages
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setConversations((cs) => cs.map((c) => ({ ...c, unread: 0 })))}
                  >
                    <MailOpen className="mr-2 h-4 w-4" /> Mark all read
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      setConversations((cs) =>
                        cs.map((c) => ({ ...c, status: "resolved" as const })),
                      )
                    }
                  >
                    <Check className="mr-2 h-4 w-4" /> Resolve all
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Sync status bar */}
          <button
            type="button"
            onClick={runSync}
            disabled={syncMutation.isPending}
            className={cn(
              "mb-2 flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-[11px] transition-colors",
              syncMutation.isPending
                ? "border-border bg-muted/50 text-muted-foreground"
                : syncStatus.ok === false
                  ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
                  : syncStatus.ok === true
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400"
                    : "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
            )}
            title={syncStatus.error ?? undefined}
          >
            <span className="flex items-center gap-1.5 truncate">
              {syncMutation.isPending ? (
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
              ) : syncStatus.ok === false ? (
                <AlertCircle className="h-3 w-3 shrink-0" />
              ) : syncStatus.ok === true ? (
                <CheckCircle2 className="h-3 w-3 shrink-0" />
              ) : (
                <RefreshCw className="h-3 w-3 shrink-0" />
              )}
              <span className="truncate">
                {syncMutation.isPending
                  ? channelFilter === "all"
                    ? "Syncing all channels…"
                    : `Syncing ${channelMeta(channelFilter).label} inbox…`
                  : syncStatus.at
                    ? syncStatus.ok
                      ? `Synced ${formatDistanceToNowStrict(syncStatus.at, { addSuffix: true })}${
                          syncStatus.inserted > 0 ? ` · +${syncStatus.inserted} new` : ""
                        }`
                      : `Sync failed: ${syncStatus.error ?? "unknown error"}`
                    : "Not synced yet — click to sync"}
              </span>
            </span>
            <span className="shrink-0 text-[10px] opacity-70">
              {syncStatus.source === "auto"
                ? "auto"
                : syncStatus.source === "manual"
                  ? "manual"
                  : ""}
            </span>
          </button>

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations…"
              className="h-9 pl-8"
            />
          </div>

          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
            className="mt-3"
          >
            <TabsList className="h-8 w-full">
              {STATUS_OPTIONS.map((s) => (
                <TabsTrigger key={s} value={s} className="h-7 text-xs capitalize">
                  {s}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {CHANNEL_OPTIONS.map((ch) => {
              const active = channelFilter === ch;
              const label = ch === "all" ? "All channels" : channelMeta(ch).label;

              if (ch === "all") {
                return (
                  <button
                    key={ch}
                    onClick={() => {
                      setChannelFilter("all");
                      setSelectedIntegrationId(null);
                    }}
                    className={cn(
                      "flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition select-none",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-transparent text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              }

              const channelAccounts = getAccountsForChannel(ch);
              const hasMultipleAccounts = channelAccounts.length > 1;

              if (hasMultipleAccounts) {
                const selectedAccount = selectedIntegrationId ? integrationMap.get(selectedIntegrationId) : null;
                const activeLabel =
                  active && selectedAccount?.metadata?.display_name
                    ? `${channelMeta(ch).label}: ${selectedAccount.metadata.display_name}`
                    : channelMeta(ch).label;

                return (
                  <DropdownMenu key={ch}>
                    <DropdownMenuTrigger asChild>
                      <button
                        className={cn(
                          "flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition select-none",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-transparent text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                        )}
                      >
                        <ChannelIcon channel={ch} className="h-3.5 w-3.5" />
                        <span className="max-w-[130px] truncate">{activeLabel}</span>
                        <ChevronDown className="h-3 w-3 opacity-60" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                      <DropdownMenuLabel className="text-xs text-muted-foreground">
                        Select {channelMeta(ch).label} Page
                      </DropdownMenuLabel>
                      <DropdownMenuItem
                        onClick={() => {
                          setChannelFilter(ch);
                          setSelectedIntegrationId(null);
                        }}
                        className="text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span>All {channelMeta(ch).label} Pages</span>
                        {active && selectedIntegrationId === null && (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {channelAccounts.map((acct: any) => {
                        const name = acct.metadata?.display_name || `${channelMeta(ch).label} Page`;
                        const isSelected = active && selectedIntegrationId === acct.id;
                        return (
                          <DropdownMenuItem
                            key={acct.id}
                            onClick={() => {
                              setChannelFilter(ch);
                              setSelectedIntegrationId(acct.id);
                            }}
                            className="text-xs flex items-center justify-between cursor-pointer"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="truncate font-medium">{name}</div>
                              {acct.external_account_id && (
                                <div className="truncate text-[10px] text-muted-foreground font-mono">
                                  ID: {acct.external_account_id}
                                </div>
                              )}
                            </div>
                            {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              }

              return (
                <button
                  key={ch}
                  onClick={() => {
                    setChannelFilter(ch);
                    setSelectedIntegrationId(null);
                  }}
                  className={cn(
                    "flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition select-none",
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-transparent text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                  )}
                >
                  <ChannelIcon channel={ch} className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
            <button
              onClick={() => setUnreadOnly((v) => !v)}
              className={cn(
                "ml-1 flex h-7 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition select-none",
                unreadOnly
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
              )}
            >
              Unread only
            </button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No conversations match these filters.
            </div>
          ) : (
            filtered.map((c) => {
              const matchedInteg =
                (c.integrationId ? integrationMap.get(c.integrationId) : null) ||
                (c.pageId
                  ? connectedIntegrations.find(
                      (i: any) => String(i.external_account_id) === String(c.pageId),
                    )
                  : null);
              const pageDisplayName = matchedInteg?.metadata?.display_name;

              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setActiveId(c.id);
                    setMobileOpen(true);
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 border-b p-3 text-left transition hover:bg-secondary/40",
                    activeId === c.id && "bg-secondary/60",
                  )}
                >
                  <div className="relative">
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="text-[11px]">{c.contact.initials}</AvatarFallback>
                    </Avatar>
                    <ChannelIcon
                      channel={c.channel}
                      className="absolute -bottom-1 -right-1 h-4 w-4 ring-2 ring-card"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "truncate text-sm",
                          c.unread > 0 ? "font-semibold" : "font-medium",
                        )}
                      >
                        {c.contact.name}
                      </span>
                      {c.pinned && <Pin className="h-3 w-3 shrink-0 text-primary" />}
                      {c.starred && (
                        <Star className="h-3 w-3 shrink-0 fill-yellow-400 text-yellow-400" />
                      )}
                      <span className="ml-auto text-[10px] text-muted-foreground">
                        {fbTimestamp(c.lastAt)}
                      </span>
                    </div>
                    <div
                      className={cn(
                        "line-clamp-2 text-xs",
                        c.unread > 0 ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {c.preview}
                    </div>
                    <div className="mt-1 flex items-center gap-1 flex-wrap">
                      <StatusDot status={c.status} />
                      <span className="text-[9px] capitalize text-muted-foreground">{c.status}</span>
                      {pageDisplayName && (
                        <ExpandableBadge
                          text={pageDisplayName}
                          className="border-primary/30 bg-primary/5 text-primary text-[9px]"
                        />
                      )}
                      {c.selectedChatAgent && (
                        <Badge variant="secondary" className="max-w-28 truncate text-[9px]">
                          {c.selectedChatAgent.name}
                        </Badge>
                      )}
                      {c.aiReplyEnabled === false && (
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1 py-0 border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10 font-medium"
                        >
                          AI Off
                        </Badge>
                      )}
                      {c.tags.map((t) => (
                        <Badge key={t} variant="outline" className="text-[9px]">
                          {t}
                        </Badge>
                      ))}
                      {c.unread > 0 && (
                        <span className="ml-auto grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </ScrollArea>
      </aside>

      {!active ? (
        <div className="hidden flex-1 items-center justify-center p-8 text-center md:flex bg-secondary/10">
          <div className="max-w-sm text-muted-foreground">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border bg-card text-muted-foreground">
              <InboxIcon className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">No conversation selected</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Conversations from disconnected accounts are hidden. Reconnect your account in Settings → Integrations to view them.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* ============ Chat window ============ */}
          <section className={cn("flex flex-1 flex-col", mobileOpen ? "flex" : "hidden md:flex")}>
        <header className="flex h-14 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur md:px-4">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 md:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="relative">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="text-[10px]">{active.contact.initials}</AvatarFallback>
            </Avatar>
            <ChannelIcon
              channel={active.channel}
              className="absolute -bottom-1 -right-1 h-3.5 w-3.5 ring-2 ring-background"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium">{active.contact.name}</span>
              <ChannelBadge channel={active.channel} />
              {activePageDisplayName && (
                <ExpandableBadge
                  text={activePageDisplayName}
                  className="border-primary/30 bg-primary/5 text-primary text-[10px]"
                />
              )}
              {active.selectedChatAgent && (
                <Badge variant="secondary" className="max-w-40 truncate text-[10px]">
                  {active.selectedChatAgent.name}
                </Badge>
              )}
              {active.tags.map((t) => (
                <Badge
                  key={t}
                  variant="outline"
                  className="hidden sm:inline-flex items-center gap-1 text-[10px] px-1.5 py-0 border-primary/30 bg-primary/5 text-foreground"
                >
                  {t}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRemoveTag(t);
                    }}
                    className="text-muted-foreground hover:text-destructive"
                    title={`Remove ${t}`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {active.contact.title} · {active.contact.company}
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title={active.starred ? "Unstar" : "Star"}
            onClick={() => patchConv(active.id, { starred: !active.starred })}
          >
            <Star className={cn("h-4 w-4", active.starred && "fill-yellow-400 text-yellow-400")} />
          </Button>

          {/* AI Auto-reply Switch */}
          <div
            className={cn(
              "flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors",
              !isChannelAiEnabled
                ? "border-border/60 bg-muted/40 opacity-70 text-muted-foreground cursor-not-allowed"
                : isConvAiOn
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-border bg-muted/50 text-muted-foreground"
            )}
            title={
              !isChannelAiEnabled
                ? "AI agent is disabled for this channel in AI Agents > Channel configuration"
                : isConvAiOn
                  ? "AI Auto-reply is ON. Click to pause AI for this conversation."
                  : "AI Auto-reply is OFF. Click to resume automated AI replies."
            }
          >
            <Bot
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                !isChannelAiEnabled
                  ? "text-muted-foreground/60"
                  : isConvAiOn
                    ? "text-primary"
                    : "text-muted-foreground"
              )}
            />
            <span className="font-medium text-[11px] select-none">
              AI {isChannelAiEnabled ? (isConvAiOn ? "ON" : "OFF") : "OFF"}
            </span>
            <Switch
              checked={isChannelAiEnabled && isConvAiOn}
              disabled={!isChannelAiEnabled || isUpdatingAi}
              onCheckedChange={handleToggleAi}
              className="scale-75 data-[state=checked]:bg-primary"
              aria-label="Toggle AI reply for this conversation"
            />
          </div>

          {/* Tag */}
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="hidden gap-1.5 md:inline-flex h-8 text-xs">
                <Tag className="h-3.5 w-3.5" /> Tag
                {active.tags.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-primary/10 text-primary px-1.5 py-0.2 text-[10px] font-semibold">
                    {active.tags.length}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Conversation Tags</span>
                {active.tags.length > 0 && (
                  <span className="text-[10px] text-muted-foreground">{active.tags.length} active</span>
                )}
              </div>

              {/* Active tags */}
              {active.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {active.tags.map((t) => (
                    <Badge key={t} variant="secondary" className="text-[11px] gap-1 pl-2 pr-1 py-0.5">
                      {t}
                      <button
                        type="button"
                        onClick={() => void handleRemoveTag(t)}
                        className="text-muted-foreground hover:text-destructive"
                        title="Remove tag"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">No tags assigned to this chat yet.</p>
              )}

              {/* Add custom tag */}
              <div className="flex gap-1.5">
                <Input
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddTag(customTagInput);
                    }
                  }}
                  placeholder="Type a new tag..."
                  className="h-7 text-xs"
                />
                <Button
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => void handleAddTag(customTagInput)}
                  disabled={!customTagInput.trim()}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>

              {/* Quick suggestions */}
              <div>
                <div className="mb-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                  Quick tags
                </div>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_TAGS.map((t) => {
                    const applied = active.tags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={applied}
                        onClick={() => void handleAddTag(t)}
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] transition-colors",
                          applied
                            ? "opacity-40 cursor-default bg-muted"
                            : "hover:bg-primary/10 hover:border-primary/50 text-foreground cursor-pointer"
                        )}
                      >
                        {applied ? `✓ ${t}` : `+ ${t}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </PopoverContent>
          </Popover>

          {/* [ORDERS · Ahasanul] Create order from this chat */}
          <CreateOrderButton conversationId={active.id} />
          {/* [CHECKOUT · Ahasanul] Order Now / Cancel buttons to the customer */}
          <SendOrderButton conversationId={active.id} channel={active.channel} />

          {/* Status */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="gap-1.5">
                {active.status === "resolved" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <CircleDot className="h-3.5 w-3.5" />
                )}
                <span className="capitalize">{active.status}</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => {
                  patchConv(active.id, { status: "open" });
                  void updateFn({
                    data: {
                      workspaceId: workspaceId!,
                      conversationId: active.id,
                      patch: { status: "open" },
                    },
                  });
                  toast("Reopened");
                }}
              >
                <CircleDot className="mr-2 h-4 w-4" /> Open
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  patchConv(active.id, { status: "pending" });
                  void updateFn({
                    data: {
                      workspaceId: workspaceId!,
                      conversationId: active.id,
                      patch: { status: "pending" },
                    },
                  });
                  toast("Marked pending");
                }}
              >
                <Circle className="mr-2 h-4 w-4" /> Pending
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  patchConv(active.id, { status: "resolved" });
                  void updateFn({
                    data: {
                      workspaceId: workspaceId!,
                      conversationId: active.id,
                      patch: { status: "resolved" },
                    },
                  });
                  toast("Resolved");
                }}
              >
                <Check className="mr-2 h-4 w-4" /> Resolved
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  const next = active.unread > 0 ? 0 : 1;
                  patchConv(active.id, { unread: next });
                  void updateFn({
                    data: {
                      workspaceId: workspaceId!,
                      conversationId: active.id,
                      patch: { unread_count: next },
                    },
                  });
                }}
              >
                <MailOpen className="mr-2 h-4 w-4" />
                {active.unread > 0 ? "Mark read" : "Mark unread"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-secondary/20 p-4">
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const showDay = !prev || sameDay(prev.at, m.at) === false;
            return (
              <div key={m.id}>
                {showDay && (
                  <div className="my-3 flex items-center gap-3 text-[10px] uppercase text-muted-foreground">
                    <div className="h-px flex-1 bg-border" />
                    {dayLabel(m.at)}
                    <div className="h-px flex-1 bg-border" />
                  </div>
                )}
                <MessageBubble m={m} />
              </div>
            );
          })}
          {isTyping && (
            <div className="flex justify-start">
              <div className="rounded-2xl border bg-card px-3 py-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Dot delay={0} /> <Dot delay={150} /> <Dot delay={300} />
                  <span className="ml-2">{active.contact.name.split(" ")[0]} is typing…</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <footer className="border-t bg-background p-3">
          {isPastSevenDays ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      7-Day Messaging Window Expired
                    </span>
                    <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300 text-[10px]">
                      Replies Blocked by Meta Policy
                    </Badge>
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    Meta policy strictly restricts API replies to within 7 days of the customer's last incoming message. Direct API replies from this inbox are currently paused until the customer sends a new message.
                  </p>
                  <div className="rounded-lg border border-amber-500/20 bg-background/60 p-3 space-y-1.5">
                    <div className="font-medium text-foreground text-xs flex items-center gap-1.5">
                      <Info className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      How to reactivate this conversation:
                    </div>
                    <p className="leading-relaxed text-muted-foreground text-[11px]">
                      To re-activate the messaging window, send a message to this customer directly from <strong>Meta Business Suite</strong>, <strong>Facebook Page Inbox</strong>, or the official <strong>Facebook / Messenger mobile or web app</strong>.
                    </p>
                    <p className="leading-relaxed text-muted-foreground text-[11px]">
                      Once the customer replies back to your message, the messaging window will automatically become valid again, and you can resume chatting directly from this inbox.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {isBetween24hAnd7d && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-[11px] text-blue-700 dark:text-blue-300">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Human Agent Window Active: Customer messaged over 24 hours ago. Your reply will be sent using Meta's 7-day <strong>HUMAN_AGENT</strong> tag.
                  </span>
                </div>
              )}
              {attachments.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {attachments.map((a, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 rounded-md border bg-card px-2 py-1 text-xs"
                    >
                      <Paperclip className="h-3 w-3 text-muted-foreground" />
                      <span className="max-w-[180px] truncate">{a.name}</span>
                      <span className="text-muted-foreground">{a.size}</span>
                      <button
                        onClick={() => setAttachments((arr) => arr.filter((_, k) => k !== i))}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border bg-card p-2">
                <Textarea
                  ref={draftRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onDraftKey}
                  placeholder={`Reply to ${active.contact.name.split(" ")[0]} on ${channelMeta(active.channel).label}…  (⌘/Ctrl+Enter to send)`}
                  className="min-h-[70px] resize-none border-0 shadow-none focus-visible:ring-0"
                />
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={attachFile}
                    title="Attach"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>

                  <Popover>
                    <PopoverTrigger asChild>
                      <Button size="icon" variant="ghost" className="h-8 w-8" title="Emoji">
                        <Smile className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-56">
                      <div className="mb-1 text-xs font-medium">Quick emoji</div>
                      <div className="grid grid-cols-5 gap-1">
                        {QUICK_EMOJIS.map((e) => (
                          <button
                            key={e}
                            onClick={() => insertSnippet(e)}
                            className="rounded-md p-1 text-lg hover:bg-secondary"
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 gap-1.5 text-xs"
                    onClick={generateAiReply}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-primary" /> AI reply
                  </Button>

                  <Popover>
                    <PopoverTrigger asChild>
                      <Button size="sm" variant="ghost" className="h-8 text-xs">
                        Saved replies
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-72">
                      <div className="mb-1 text-xs font-medium">Insert a saved reply</div>
                      <div className="space-y-1">
                        {SAVED_REPLIES.map((r) => (
                          <button
                            key={r.shortcut}
                            onClick={() => setDraft(r.body)}
                            className="w-full rounded-md border p-2 text-left text-xs hover:bg-secondary"
                          >
                            <span className="font-medium text-primary">{r.shortcut}</span>
                            <div className="mt-0.5 line-clamp-2 text-muted-foreground">{r.body}</div>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <div className="flex-1" />

                  <span className="hidden text-[10px] text-muted-foreground md:inline">
                    {draft.length} chars
                  </span>
                  <Button
                    size="sm"
                    className="gap-1.5"
                    onClick={sendReply}
                    disabled={(!draft.trim() && attachments.length === 0) || sending}
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}{" "}
                    Send
                  </Button>
                </div>
              </div>
            </>
          )}
        </footer>
      </section>

      {/* ============ Customer profile side panel ============ */}
      <aside className="hidden w-72 shrink-0 flex-col border-l bg-card lg:flex">
        <ScrollArea className="flex-1">
          <div className="flex flex-col items-center border-b p-6 text-center">
            <Avatar className="h-14 w-14">
              <AvatarFallback>{active.contact.initials}</AvatarFallback>
            </Avatar>
            <div className="mt-3 text-sm font-semibold">{active.contact.name}</div>
            <div className="text-xs text-muted-foreground">
              {active.contact.title} · {active.contact.company}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-1">
              <Badge variant="secondary" className="text-[10px]">
                Score {active.contact.score}
              </Badge>
              {active.contact.tags.map((t) => (
                <Badge key={t} variant="outline" className="text-[10px]">
                  {t}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-4 p-4 text-xs">
            <section>
              <div className="mb-1 font-semibold text-foreground">Contact</div>
              <div className="text-muted-foreground">{active.contact.email}</div>
              <div className="text-muted-foreground">{active.contact.phone}</div>
              <div className="mt-1 flex items-center gap-1 text-muted-foreground">
                <ChannelIcon channel={active.channel} className="h-3.5 w-3.5" />
                via {channelMeta(active.channel).label}
              </div>
            </section>
            <Separator />
            <section>
              <div className="mb-1 font-semibold text-foreground">Assignment</div>
              <div className="text-muted-foreground">{active.assignee}</div>
            </section>
            <Separator />
            <section className="flex items-start gap-2 rounded-md border bg-primary/5 p-2 text-primary">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="text-[11px]">
                Messages sync automatically every 8 seconds from Meta. Connect WhatsApp, Messenger
                or Instagram in Settings → Integrations to see real conversations.
              </div>
            </section>
          </div>
        </ScrollArea>
      </aside>
    </>
  )}
</div>
  );
}

// ------------ small subcomponents / helpers -------------------------------

function StatusDot({ status }: { status: DemoConversation["status"] }) {
  const map = {
    open: "bg-emerald-500",
    pending: "bg-amber-500",
    resolved: "bg-muted-foreground",
  } as const;
  return <span className={cn("h-1.5 w-1.5 rounded-full", map[status])} />;
}

const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/gi;

function LinkifiedText({ text, outbound }: { text: string; outbound: boolean }) {
  const parts = text.split(URL_RE);
  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((p, i) => {
        if (i % 2 === 1) {
          return (
            <a
              key={i}
              href={p}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={cn(
                "underline break-all",
                outbound ? "text-primary-foreground" : "text-primary",
              )}
            >
              {p}
            </a>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </span>
  );
}

function AttachmentView({ a, outbound }: { a: MsgAttachment; outbound: boolean }) {
  const isImage = a.type === "image" || (a.mime?.startsWith("image/") ?? false);
  const isVideo = a.type === "video" || (a.mime?.startsWith("video/") ?? false);
  const isAudio = a.type === "audio" || (a.mime?.startsWith("audio/") ?? false);
  const filename = a.name || a.url.split("/").pop()?.split("?")[0] || "attachment";
  if (isImage) {
    return (
      <a
        href={a.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block overflow-hidden rounded-lg"
      >
        <img
          src={a.url}
          alt={filename}
          className="max-h-64 max-w-xs rounded-lg object-cover"
          loading="lazy"
        />
      </a>
    );
  }
  if (isVideo) {
    return <video src={a.url} controls className="max-h-64 max-w-xs rounded-lg" />;
  }
  if (isAudio) {
    return <audio src={a.url} controls className="max-w-xs" />;
  }
  return (
    <a
      href={a.url}
      target="_blank"
      rel="noopener noreferrer"
      download={filename}
      className={cn(
        "inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs underline",
        outbound
          ? "border-primary-foreground/30 text-primary-foreground"
          : "border-border text-foreground",
      )}
    >
      📎 {filename}
    </a>
  );
}

function MessageBubble({ m }: { m: DemoMessage }) {
  const out = m.direction === "outbound";
  // Filter duplicate attachments with the same URL to prevent rendering identical images twice
  const atts = (m.attachments ?? []).filter(
    (a, idx, arr) => !a?.url || arr.findIndex((x) => x.url === a.url) === idx
  );
  // A message sent as media alone has no words of its own, so a placeholder
  // like "[photo]" or sticker text ("👍", "❤️") is stored to label it in the conversation list.
  // Once the attachment itself is on screen that label is only noise, so hide a body
  // that is nothing but placeholders or sticker fallbacks when an attachment is rendered.
  const isPlaceholderOnly = /^(\[[^\]]*\]\s*)+$/.test(m.body ?? "");
  const isStickerFallback = (isPlaceholderOnly || m.body === "👍" || m.body === "❤️") && atts.length > 0;
  const showBody = Boolean(m.body && !isStickerFallback);
  return (
    <div className={cn("flex", out ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-md rounded-2xl px-4 py-2.5 text-sm shadow-sm",
          out ? "bg-primary text-primary-foreground" : "border bg-card",
        )}
      >
        {m.isAi && (
          <div className="mb-1 flex items-center gap-1 text-[10px] uppercase opacity-80">
            <Bot className="h-3 w-3" /> AI reply
          </div>
        )}
        {showBody && <LinkifiedText text={m.body} outbound={out} />}
        {atts.length > 0 && (
          <div className={cn("flex flex-col gap-1.5", showBody && "mt-2")}>
            {atts.map((a, i) => (
              <AttachmentView key={i} a={a} outbound={out} />
            ))}
          </div>
        )}
        <div
          className={cn(
            "mt-1 flex items-center gap-1 text-[10px]",
            out ? "text-primary-foreground/70 justify-end" : "text-muted-foreground",
          )}
        >
          <span>{m.sender}</span>
          <span>·</span>
          <span>{timeAgo(m.at)}</span>
          {out && m.status && (
            <span className="ml-1 inline-flex items-center">
              {m.status === "sent" && <Check className="h-3 w-3" />}
              {m.status === "delivered" && <CheckCheck className="h-3 w-3" />}
              {m.status === "read" && <CheckCheck className="h-3 w-3 text-sky-300" />}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: number }) {
  return (
    <span
      className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground"
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
function dayLabel(d: Date) {
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, y)) return "Yesterday";
  return formatDistanceToNowStrict(d, { addSuffix: true });
}
