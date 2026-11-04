import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import {
  UserCheck,
  Users,
  MessageSquare,
  MessageCircle,
  Search,
  Calendar,
  Copy,
  Check,
  ExternalLink,
  Clock,
  Sparkles,
  Bot,
  User,
  RefreshCw,
  Mail,
  Phone,
  Tag,
  Flame,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Filter,
} from "lucide-react";
import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChannelBadge } from "@/components/orbit/channel-badge";
import { useDailyLeads } from "@/hooks/use-leads";
import type { DailyLead, LeadComment, LeadMessage } from "@/lib/leads.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/leads")({
  head: () => ({ meta: [{ title: "Leads Management — Orbit Chatbot" }] }),
  component: LeadsManagementPage,
});

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "C"
  );
}

function getTodayDhaka(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  } catch {
    return new Date().toISOString().split("T")[0];
  }
}

export function LeadsManagementPage() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDhaka);
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [selectedLead, setSelectedLead] = useState<DailyLead | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  /**
   * User Requirement:
   * History filter logic is fully implemented, but hidden from the UI for now.
   * To enable date browsing in production later, change this to true.
   */
  const SHOW_DATE_HISTORY_FILTER = false;

  const { data, isLoading, isError, error, isRefetching, refetch } = useDailyLeads({
    date: selectedDate,
    channel: channelFilter !== "all" ? channelFilter : undefined,
    search: searchQuery.trim() || undefined,
    page,
    pageSize,
  });

  const leads = data?.leads ?? [];
  const totalLeads = data?.totalLeads ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;

  const startItem = totalLeads === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalLeads, currentPage * pageSize);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <PageShell
      title="Leads Management"
      description={`Daily customer leads across connected channels (Messages & Comments). Click on any customer to inspect full interactions and Meta profile details.`}
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="px-2.5 py-1 text-xs gap-1.5 font-normal bg-background/50">
            <Calendar className="h-3.5 w-3.5 text-primary" />
            <span>Today: {selectedDate}</span>
          </Badge>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs h-8"
            onClick={() => refetch()}
            disabled={isRefetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin text-primary" : ""}`} />
            Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* KPI Overview Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="border bg-card/60 backdrop-blur-sm shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Today's Total Leads</p>
                <div className="text-2xl font-bold tracking-tight text-foreground">
                  {data?.totalLeads ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground">Unique active customers today</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <UserCheck className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-card/60 backdrop-blur-sm shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Inbox Message Leads</p>
                <div className="text-2xl font-bold tracking-tight text-sky-500">
                  {data?.messageLeadsCount ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground">Sent direct message in inbox</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-sky-500/10 flex items-center justify-center text-sky-500 shrink-0">
                <MessageCircle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-card/60 backdrop-blur-sm shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Social Comment Leads</p>
                <div className="text-2xl font-bold tracking-tight text-blue-500">
                  {data?.commentLeadsCount ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground">Commented on social posts</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                <MessageSquare className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-card/60 backdrop-blur-sm shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Multi-Channel Leads</p>
                <div className="text-2xl font-bold tracking-tight text-emerald-500">
                  {data?.bothLeadsCount ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground">Both commented & messaged</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500 shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Date History Filter (Hidden from UI for now as requested; ready to unhide anytime) */}
        {SHOW_DATE_HISTORY_FILTER && (
          <Card className="border border-primary/20 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                <span className="text-xs font-medium">History Date Filter:</span>
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-40 text-xs bg-background"
                />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => {
                    setSelectedDate(getTodayDhaka());
                    setPage(1);
                  }}
                >
                  Today
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - 1);
                    setSelectedDate(d.toISOString().split("T")[0]);
                    setPage(1);
                  }}
                >
                  Yesterday
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Search & Channel Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by customer name, phone, email, or message..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-muted/40 p-1 rounded-lg border">
            <Button
              type="button"
              variant={channelFilter === "all" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs px-2.5"
              onClick={() => {
                setChannelFilter("all");
                setPage(1);
              }}
            >
              All Channels ({totalLeads})
            </Button>
            <Button
              type="button"
              variant={channelFilter === "facebook" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5"
              onClick={() => {
                setChannelFilter("facebook");
                setPage(1);
              }}
            >
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Facebook
            </Button>
            <Button
              type="button"
              variant={channelFilter === "messenger" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5"
              onClick={() => {
                setChannelFilter("messenger");
                setPage(1);
              }}
            >
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              Messenger
            </Button>
            <Button
              type="button"
              variant={channelFilter === "instagram" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5"
              onClick={() => {
                setChannelFilter("instagram");
                setPage(1);
              }}
            >
              <span className="h-2 w-2 rounded-full bg-fuchsia-500" />
              Instagram
            </Button>
            <Button
              type="button"
              variant={channelFilter === "whatsapp" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs px-2.5 gap-1.5"
              onClick={() => {
                setChannelFilter("whatsapp");
                setPage(1);
              }}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              WhatsApp
            </Button>
          </div>
        </div>

        {/* Leads Table / List */}
        <div className="rounded-xl border bg-card/50 overflow-hidden shadow-xs">
          {isLoading ? (
            <div className="p-12 text-center text-sm text-muted-foreground flex flex-col items-center justify-center gap-2">
              <RefreshCw className="h-6 w-6 animate-spin text-primary" />
              <span>Loading today's leads...</span>
            </div>
          ) : isError ? (
            <div className="p-12 text-center text-sm text-destructive flex flex-col items-center justify-center gap-2">
              <AlertCircle className="h-8 w-8 text-destructive/80 mb-1" />
              <p className="font-medium text-foreground">Failed to load leads</p>
              <p className="text-xs text-muted-foreground max-w-md">
                {(error as Error)?.message || "An unexpected error occurred while fetching daily leads."}
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-2 h-8 text-xs">
                Retry
              </Button>
            </div>
          ) : leads.length === 0 ? (
            <div className="p-12 text-center text-sm text-muted-foreground flex flex-col items-center justify-center gap-2">
              <Users className="h-8 w-8 text-muted-foreground/40 mb-1" />
              <p className="font-medium text-foreground">No leads recorded for today yet.</p>
              <p className="text-xs text-muted-foreground max-w-md">
                When customers message your Facebook, Messenger, Instagram, or WhatsApp accounts, or comment on your posts, they will automatically appear here as unified leads.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {leads.map((lead) => {
                const latestComment = lead.comments[0];
                const latestMessage = lead.messages[0];
                const latestText = latestMessage?.body || latestComment?.message || "No message text";

                return (
                  <div
                    key={lead.id}
                    onClick={() => setSelectedLead(lead)}
                    className="p-4 sm:px-6 hover:bg-muted/40 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                  >
                    {/* Left: Avatar & Customer info */}
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <Avatar className="h-10 w-10 border shrink-0">
                        {lead.avatar ? (
                          <AvatarImage src={lead.avatar} alt={lead.name} />
                        ) : null}
                        <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                          {initialsOf(lead.name)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                            {lead.name}
                          </span>

                          {/* Channel Badges */}
                          {lead.channels.map((ch) => (
                            <ChannelBadge key={ch} channel={ch} />
                          ))}

                          {/* Multi-channel indicator */}
                          {lead.hasComment && lead.hasMessage && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-500/30 text-emerald-600 bg-emerald-500/10">
                              Comment + Inbox
                            </Badge>
                          )}
                        </div>

                        {/* Preview of latest interaction */}
                        <p className="text-xs text-muted-foreground truncate max-w-md sm:max-w-lg">
                          <span className="font-medium text-foreground/80">
                            {latestMessage ? "Last message: " : "Last comment: "}
                          </span>
                          "{latestText}"
                        </p>

                        {/* Integration/Page name */}
                        {lead.integrationNames.length > 0 && (
                          <p className="text-[11px] text-muted-foreground/70">
                            Via: {lead.integrationNames.join(", ")}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Right: Interaction Counts & Timestamps */}
                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 sm:pl-4">
                      <div className="flex items-center gap-2">
                        {lead.totalCommentsCount > 0 && (
                          <Badge variant="secondary" className="text-[11px] font-normal gap-1 bg-blue-500/10 text-blue-600 hover:bg-blue-500/15">
                            <MessageSquare className="h-3 w-3" />
                            {lead.totalCommentsCount} {lead.totalCommentsCount === 1 ? "comment" : "comments"}
                          </Badge>
                        )}
                        {lead.totalMessagesCount > 0 && (
                          <Badge variant="secondary" className="text-[11px] font-normal gap-1 bg-sky-500/10 text-sky-600 hover:bg-sky-500/15">
                            <MessageCircle className="h-3 w-3" />
                            {lead.totalMessagesCount} {lead.totalMessagesCount === 1 ? "message" : "messages"}
                          </Badge>
                        )}
                      </div>

                      <div className="text-right flex items-center gap-2">
                        <div className="hidden md:block">
                          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDistanceToNowStrict(new Date(lead.lastInteractionAt), { addSuffix: true })}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground group-hover:text-foreground"
                          title="View lead details"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Controls */}
          {totalLeads > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between p-3.5 sm:px-6 border-t bg-muted/20 gap-3">
              <div className="text-xs text-muted-foreground">
                Showing <span className="font-semibold text-foreground">{startItem}</span> to{" "}
                <span className="font-semibold text-foreground">{endItem}</span> of{" "}
                <span className="font-semibold text-foreground">{totalLeads}</span> leads
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                  <span>Rows per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-7 text-xs rounded-md border border-input bg-background px-2 py-0.5 text-foreground shadow-2xs focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs gap-1"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1 || isLoading}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>

                  <span className="text-xs px-2 text-muted-foreground">
                    Page <span className="font-medium text-foreground">{currentPage}</span> of{" "}
                    <span className="font-medium text-foreground">{totalPages}</span>
                  </span>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs gap-1"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages || isLoading}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Customer Detail Drawer / Sheet */}
      <Sheet open={Boolean(selectedLead)} onOpenChange={(open) => !open && setSelectedLead(null)}>
        <SheetContent className="w-full sm:max-w-xl p-0 flex flex-col h-full bg-background">
          {selectedLead && (
            <>
              {/* Drawer Header */}
              <SheetHeader className="p-5 border-b bg-muted/20 shrink-0">
                <div className="flex items-start gap-3.5">
                  <Avatar className="h-12 w-12 border shadow-xs shrink-0">
                    {selectedLead.avatar ? (
                      <AvatarImage src={selectedLead.avatar} alt={selectedLead.name} />
                    ) : null}
                    <AvatarFallback className="bg-primary/10 text-primary font-bold text-sm">
                      {initialsOf(selectedLead.name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <SheetTitle className="text-lg font-bold truncate">
                        {selectedLead.name}
                      </SheetTitle>
                      {selectedLead.hasComment && selectedLead.hasMessage && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-500/30 text-emerald-600 bg-emerald-500/10">
                          Omnichannel Lead
                        </Badge>
                      )}
                    </div>

                    <SheetDescription className="text-xs text-muted-foreground">
                      Active on {selectedLead.channels.join(", ")}
                    </SheetDescription>

                    {/* Meta ID & Quick copy */}
                    {selectedLead.metaSenderId && (
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] text-muted-foreground">Meta ID:</span>
                        <code className="text-[11px] bg-muted px-1.5 py-0.5 rounded font-mono text-foreground/80">
                          {selectedLead.metaSenderId}
                        </code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 text-muted-foreground hover:text-foreground"
                          onClick={() => copyToClipboard(selectedLead.metaSenderId!, "meta-id")}
                        >
                          {copiedId === "meta-id" ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick stats pills */}
                <div className="grid grid-cols-2 gap-2 mt-4">
                  <div className="bg-background rounded-lg border p-2 text-xs">
                    <span className="text-muted-foreground text-[10px] block">Total Comments</span>
                    <span className="font-semibold text-blue-600">
                      {selectedLead.totalCommentsCount} comment{selectedLead.totalCommentsCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="bg-background rounded-lg border p-2 text-xs">
                    <span className="text-muted-foreground text-[10px] block">Total Messages</span>
                    <span className="font-semibold text-sky-600">
                      {selectedLead.totalMessagesCount} message{selectedLead.totalMessagesCount === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              </SheetHeader>

              {/* Drawer Body with Tabs */}
              <Tabs defaultValue="all" className="flex-1 flex flex-col min-h-0">
                <div className="px-5 pt-3 border-b bg-background">
                  <TabsList className="h-8 p-0 bg-transparent gap-4">
                    <TabsTrigger
                      value="all"
                      className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-foreground text-xs rounded-none bg-transparent px-1 pb-2 shadow-none font-medium"
                    >
                      All Activity ({selectedLead.comments.length + selectedLead.messages.length})
                    </TabsTrigger>
                    <TabsTrigger
                      value="comments"
                      className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-foreground text-xs rounded-none bg-transparent px-1 pb-2 shadow-none font-medium"
                    >
                      Comments ({selectedLead.comments.length})
                    </TabsTrigger>
                    <TabsTrigger
                      value="messages"
                      className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-foreground text-xs rounded-none bg-transparent px-1 pb-2 shadow-none font-medium"
                    >
                      Messages ({selectedLead.messages.length})
                    </TabsTrigger>
                    <TabsTrigger
                      value="profile"
                      className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-foreground text-xs rounded-none bg-transparent px-1 pb-2 shadow-none font-medium"
                    >
                      Profile Info
                    </TabsTrigger>
                  </TabsList>
                </div>

                {/* Tab 1: All Activity (Chronological combined feed) */}
                <TabsContent value="all" className="flex-1 min-h-0 m-0">
                  <ScrollArea className="h-full p-5">
                    <div className="space-y-4">
                      {/* Combined & sorted chronological items */}
                      {(() => {
                        const allItems: Array<
                          | { type: "comment"; item: LeadComment; at: string }
                          | { type: "message"; item: LeadMessage; at: string }
                        > = [
                          ...selectedLead.comments.map((c) => ({
                            type: "comment" as const,
                            item: c,
                            at: c.createdAt,
                          })),
                          ...selectedLead.messages.map((m) => ({
                            type: "message" as const,
                            item: m,
                            at: m.createdAt,
                          })),
                        ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

                        return allItems.map((entry, idx) => {
                          if (entry.type === "comment") {
                            const c = entry.item;
                            return (
                              <div
                                key={`c-${c.id}-${idx}`}
                                className="rounded-lg border bg-card p-3.5 space-y-2.5 shadow-2xs"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-1.5">
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-blue-500/10 text-blue-600 border-blue-500/20 gap-1">
                                      <MessageSquare className="h-3 w-3" />
                                      Comment on {c.platform}
                                    </Badge>
                                    {c.integrationName && (
                                      <span className="text-[11px] text-muted-foreground">
                                        • {c.integrationName}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-muted-foreground">
                                    {format(new Date(c.createdAt), "hh:mm a")}
                                  </span>
                                </div>

                                {c.postCaption && (
                                  <p className="text-[11px] text-muted-foreground bg-muted/40 p-1.5 rounded line-clamp-1 italic">
                                    Post: "{c.postCaption}"
                                  </p>
                                )}

                                <p className="text-xs text-foreground font-medium bg-muted/20 p-2 rounded border">
                                  "{c.message}"
                                </p>

                                {c.aiReplyText && (
                                  <div className="text-xs bg-primary/5 border border-primary/20 rounded p-2 text-foreground space-y-1">
                                    <div className="flex items-center gap-1 text-[11px] font-semibold text-primary">
                                      <Bot className="h-3 w-3" /> AI Public Reply:
                                    </div>
                                    <p className="text-[11px]">{c.aiReplyText}</p>
                                  </div>
                                )}

                                {c.privateReplySent && (
                                  <div className="flex items-center gap-1 text-[10px] text-emerald-600 font-medium">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Private message (DM) sent to customer's inbox
                                  </div>
                                )}
                              </div>
                            );
                          }

                          const m = entry.item;
                          return (
                            <div
                              key={`m-${m.id}-${idx}`}
                              className={`rounded-lg border p-3.5 space-y-1.5 shadow-2xs ${
                                m.direction === "inbound"
                                  ? "bg-card border-border"
                                  : "bg-primary/5 border-primary/20 ml-4"
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={`text-[10px] px-1.5 py-0 ${
                                      m.direction === "inbound"
                                        ? "bg-sky-500/10 text-sky-600 border-sky-500/20"
                                        : "bg-muted text-muted-foreground"
                                    }`}
                                  >
                                    <MessageCircle className="h-3 w-3 mr-1" />
                                    {m.direction === "inbound" ? "Customer Message" : "Page Reply"}
                                  </Badge>
                                  <span className="text-[11px] text-muted-foreground capitalize">
                                    • {m.channel}
                                  </span>
                                </div>
                                <span className="text-[10px] text-muted-foreground">
                                  {format(new Date(m.createdAt), "hh:mm a")}
                                </span>
                              </div>

                              <p className="text-xs text-foreground leading-relaxed">
                                {m.body}
                              </p>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </ScrollArea>
                </TabsContent>

                {/* Tab 2: Comments Only */}
                <TabsContent value="comments" className="flex-1 min-h-0 m-0">
                  <ScrollArea className="h-full p-5">
                    {selectedLead.comments.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-8">
                        No comments from this customer today.
                      </p>
                    ) : (
                      <div className="space-y-3.5">
                        {selectedLead.comments.map((c) => (
                          <div key={c.id} className="rounded-lg border bg-card p-3.5 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-blue-600 text-[11px] uppercase tracking-wider">
                                {c.platform} Comment
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {format(new Date(c.createdAt), "MMM d, yyyy • hh:mm a")}
                              </span>
                            </div>

                            {c.postCaption && (
                              <p className="text-[11px] text-muted-foreground bg-muted/40 p-2 rounded border line-clamp-2">
                                Post Context: "{c.postCaption}"
                              </p>
                            )}

                            <div className="bg-muted/15 p-2.5 rounded border">
                              <span className="text-[10px] text-muted-foreground block mb-0.5">Customer Comment:</span>
                              <p className="text-xs font-medium text-foreground">"{c.message}"</p>
                            </div>

                            {c.aiReplyText && (
                              <div className="bg-primary/5 border border-primary/20 p-2.5 rounded space-y-1">
                                <div className="flex items-center gap-1 text-[11px] font-semibold text-primary">
                                  <Bot className="h-3 w-3" /> AI Public Reply:
                                </div>
                                <p className="text-[11px] text-foreground leading-relaxed">{c.aiReplyText}</p>
                              </div>
                            )}

                            {c.privateReplySent && (
                              <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Private Direct Message sent to customer's inbox.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </TabsContent>

                {/* Tab 3: Messages Only */}
                <TabsContent value="messages" className="flex-1 min-h-0 m-0">
                  <ScrollArea className="h-full p-5">
                    {selectedLead.messages.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-8">
                        No inbox messages from this customer today.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {selectedLead.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`p-3 rounded-lg border text-xs space-y-1 ${
                              m.direction === "inbound"
                                ? "bg-muted/20 border-border"
                                : "bg-primary/5 border-primary/20 ml-4"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                              <span className="font-semibold capitalize">
                                {m.direction === "inbound" ? "Customer" : "Page"} • {m.channel}
                              </span>
                              <span>{format(new Date(m.createdAt), "hh:mm a")}</span>
                            </div>
                            <p className="text-xs text-foreground">{m.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </TabsContent>

                {/* Tab 4: Profile Details */}
                <TabsContent value="profile" className="flex-1 min-h-0 m-0">
                  <ScrollArea className="h-full p-5">
                    <div className="space-y-4 text-xs">
                      <div className="rounded-lg border bg-card p-4 space-y-3">
                        <h4 className="font-semibold text-sm text-foreground flex items-center gap-2">
                          <User className="h-4 w-4 text-primary" /> Customer Information
                        </h4>

                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Full Name</span>
                            <span className="font-medium text-foreground">{selectedLead.name}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Meta Page-Scoped ID</span>
                            <span className="font-mono text-foreground">
                              {selectedLead.metaSenderId || "N/A"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Email</span>
                            <span className="font-medium text-foreground">
                              {selectedLead.email || "Not captured yet"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Phone</span>
                            <span className="font-medium text-foreground">
                              {selectedLead.phone || "Not captured yet"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">First Interaction Today</span>
                            <span className="text-foreground">
                              {format(new Date(selectedLead.firstInteractionAt), "hh:mm a")}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Last Interaction Today</span>
                            <span className="text-foreground">
                              {format(new Date(selectedLead.lastInteractionAt), "hh:mm a")}
                            </span>
                          </div>
                        </div>

                        {selectedLead.tags.length > 0 && (
                          <div className="pt-2 border-t">
                            <span className="text-[10px] text-muted-foreground block mb-1">Tags</span>
                            <div className="flex flex-wrap gap-1">
                              {selectedLead.tags.map((t) => (
                                <Badge key={t} variant="secondary" className="text-[10px] px-1.5 py-0">
                                  {t}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}

                        {selectedLead.notes && (
                          <div className="pt-2 border-t">
                            <span className="text-[10px] text-muted-foreground block mb-1">Notes</span>
                            <p className="text-xs text-muted-foreground italic bg-muted/30 p-2 rounded">
                              {selectedLead.notes}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Quick Navigation Action */}
                      <div className="rounded-lg border bg-muted/15 p-4 flex items-center justify-between">
                        <div>
                          <p className="font-semibold text-foreground text-xs">Jump to Workspace Inbox</p>
                          <p className="text-[11px] text-muted-foreground">View and continue conversation in live Inbox</p>
                        </div>
                        <Button size="sm" variant="outline" className="gap-1.5 text-xs h-8" asChild>
                          <Link to="/inbox">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open Inbox
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            </>
          )}
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}

