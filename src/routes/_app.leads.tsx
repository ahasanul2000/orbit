import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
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
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  FileSpreadsheet,
  MapPin,
  Building2,
  Tag,
  Pencil,
  Target,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChannelBadge } from "@/components/orbit/channel-badge";
import { useDailyLeads } from "@/hooks/use-leads";
import { useWorkspaceId } from "@/lib/orbit-context";
import { useServerFn } from "@tanstack/react-start";
import { listDailyLeads, updateLeadContactName } from "@/lib/leads.functions";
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

function formatDhakaDate(d: Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(d);
  } catch {
    return d.toISOString().split("T")[0];
  }
}

function getTodayDhaka(): string {
  return formatDhakaDate(new Date());
}

function formatDateTimeSafe(isoStr?: string | null): string {
  if (!isoStr) return "N/A";
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "N/A";
    return format(d, "dd/MM/yyyy (hh:mma)").toLowerCase();
  } catch {
    return "N/A";
  }
}

function formatRelativeTimeSafe(isoStr?: string | null): string {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    return formatDistanceToNowStrict(d, { addSuffix: true });
  } catch {
    return "";
  }
}

function formatTimeSafe(isoStr?: string | null): string {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    return format(d, "hh:mm a");
  } catch {
    return "";
  }
}

function formatMediumDateTimeSafe(isoStr?: string | null): string {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    return format(d, "MMM d, yyyy • hh:mm a");
  } catch {
    return "";
  }
}

export function LeadsManagementPage() {
  const workspaceId = useWorkspaceId();
  const listLeadsFn = useServerFn(listDailyLeads);
  const updateNameFn = useServerFn(updateLeadContactName);

  const [datePreset, setDatePreset] = useState<"today" | "yesterday" | "7d" | "30d" | "custom">("today");
  const [startDate, setStartDate] = useState<string>(getTodayDhaka);
  const [endDate, setEndDate] = useState<string>(getTodayDhaka);
  const [selectedPageId, setSelectedPageId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [leadFilter, setLeadFilter] = useState<"qualified" | "all" | "with_phone">("qualified");
  const [selectedLead, setSelectedLead] = useState<DailyLead | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [isExporting, setIsExporting] = useState(false);

  // Modal state for editing customer name
  const [editingLead, setEditingLead] = useState<{ id: string; contactId?: string | null; metaSenderId?: string | null; name: string } | null>(null);
  const [newNameInput, setNewNameInput] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);

  const { data, isLoading, isError, error, isRefetching, refetch } = useDailyLeads({
    startDate,
    endDate,
    integrationId: selectedPageId !== "all" ? selectedPageId : undefined,
    channel: channelFilter !== "all" ? channelFilter : undefined,
    search: searchQuery.trim() || undefined,
    leadFilter,
    page,
    pageSize,
  });

  const handleOpenEditName = (lead: DailyLead) => {
    setEditingLead({ id: lead.id, contactId: lead.contactId, metaSenderId: lead.metaSenderId, name: lead.name });
    setNewNameInput(lead.isPlaceholderName ? "" : lead.name);
  };

  const handleSaveContactName = async () => {
    if (!workspaceId || !editingLead) return;
    const trimmed = newNameInput.trim();
    if (!trimmed) {
      toast.error("Please enter a valid customer name");
      return;
    }
    try {
      setIsSavingName(true);
      await updateNameFn({
        data: {
          workspaceId,
          contactId: editingLead.contactId || undefined,
          metaSenderId: editingLead.metaSenderId || undefined,
          newName: trimmed,
        },
      });
      if (selectedLead && selectedLead.id === editingLead.id) {
        setSelectedLead((prev) => (prev ? { ...prev, name: trimmed, isPlaceholderName: false } : null));
      }
      toast.success("Customer name successfully saved!");
      setEditingLead(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update customer name");
    } finally {
      setIsSavingName(false);
    }
  };

  const leads = data?.leads ?? [];
  const availablePages = data?.availablePages ?? [];
  const totalLeads = data?.totalLeads ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;

  const startItem = totalLeads === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalLeads, currentPage * pageSize);

  const applyPreset = (preset: "today" | "yesterday" | "7d" | "30d" | "custom") => {
    setDatePreset(preset);
    setPage(1);
    const now = new Date();
    const today = formatDhakaDate(now);
    if (preset === "today") {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === "yesterday") {
      const d = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const y = formatDhakaDate(d);
      setStartDate(y);
      setEndDate(y);
    } else if (preset === "7d") {
      const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      setStartDate(formatDhakaDate(d));
      setEndDate(today);
    } else if (preset === "30d") {
      const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      setStartDate(formatDhakaDate(d));
      setEndDate(today);
    }
  };

  const handleExportExcel = async () => {
    if (!workspaceId) return;
    try {
      setIsExporting(true);
      toast.loading("Preparing Excel file...", { id: "export-leads" });

      const actualStart = startDate <= endDate ? startDate : endDate;
      const actualEnd = startDate <= endDate ? endDate : startDate;

      const res = await listLeadsFn({
        data: {
          workspaceId,
          startDate: actualStart,
          endDate: actualEnd,
          integrationId: selectedPageId !== "all" ? selectedPageId : undefined,
          channel: channelFilter !== "all" ? channelFilter : undefined,
          search: searchQuery.trim() || undefined,
          leadFilter,
          exportAll: true,
        },
      });

      const exportLeads = res?.leads ?? [];
      if (exportLeads.length === 0) {
        toast.error("No leads found to export for this filter.", { id: "export-leads" });
        return;
      }

      const rows = exportLeads.map((lead, idx) => ({
        "SL": idx + 1,
        "Customer Name": lead.name || "Customer",
        "Phone Number": lead.phone || "N/A",
        "Interested Product": lead.productName || "General Inquiry",
        "Lead Status": lead.isQualified ? "Qualified Lead" : "General Interaction",
        "Address / Location": lead.address || "N/A",
        "Email": lead.email || "N/A",
        "Facebook Page Name": (lead.integrationNames || []).join(", ") || "N/A",
        "Channel": (lead.channels || []).filter(Boolean).map((c) => String(c).toUpperCase()).join(", ") || "N/A",
        "Total Comments": lead.totalCommentsCount,
        "Total Messages": lead.totalMessagesCount,
        "First Interaction": formatDateTimeSafe(lead.firstInteractionAt),
        "Last Interaction": formatDateTimeSafe(lead.lastInteractionAt),
      }));

      const XLSX = await import("xlsx");
      const worksheet = XLSX.utils.json_to_sheet(rows);

      // Set custom column widths for clean readability
      worksheet["!cols"] = [
        { wch: 6 },  // SL
        { wch: 26 }, // Customer Name
        { wch: 18 }, // Phone Number
        { wch: 26 }, // Interested Product
        { wch: 20 }, // Lead Status
        { wch: 28 }, // Address
        { wch: 24 }, // Email
        { wch: 30 }, // Page Name
        { wch: 18 }, // Channel
        { wch: 16 }, // Comments
        { wch: 16 }, // Messages
        { wch: 24 }, // First Interaction
        { wch: 24 }, // Last Interaction
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Leads");

      const pageName = selectedPageId !== "all"
        ? (availablePages.find((p) => p.id === selectedPageId)?.name || "page")
        : "all_pages";
      const pageSlug = pageName
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, "_")
        .replace(/^_+|_+$/g, "") || "page";
      const filterSlug = leadFilter === "qualified" ? "qualified" : leadFilter === "with_phone" ? "with_phone" : "all";
      const filename = `leads_${filterSlug}_${pageSlug}_${actualStart}_to_${actualEnd}.xlsx`;

      XLSX.writeFile(workbook, filename);
      toast.success(`Successfully exported ${exportLeads.length} leads to Excel!`, { id: "export-leads" });
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Failed to export Excel. Please try again.", { id: "export-leads" });
    } finally {
      setIsExporting(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <PageShell
      title="Leads Management"
      description={`Customer leads across connected channels (Messages & Comments). Click on any customer to inspect full interactions and Meta profile details.`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {/* Export Excel Button */}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs h-8 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
            onClick={handleExportExcel}
            disabled={isExporting || totalLeads === 0}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {isExporting ? "Exporting..." : "Export Excel"}
          </Button>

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
                <p className="text-xs font-medium text-muted-foreground">Qualified Leads</p>
                <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                  {data?.qualifiedLeadsCount ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground truncate max-w-[140px]" title="Phone, address or commercial intent">
                  Phone, address or product intent
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Target className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-card/60 backdrop-blur-sm shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">With Phone Number</p>
                <div className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
                  {data?.withPhoneLeadsCount ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground">Verified mobile numbers</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Phone className="h-5 w-5" />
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
                <p className="text-[11px] text-muted-foreground">Sent direct inbox messages</p>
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
                <div className="text-2xl font-bold tracking-tight text-violet-500">
                  {data?.commentLeadsCount ?? 0}
                </div>
                <p className="text-[11px] text-muted-foreground">Commented on social posts</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-violet-500/10 flex items-center justify-center text-violet-500 shrink-0">
                <MessageSquare className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Date Range & Facebook Page Filter Toolbar */}
        <Card className="border bg-card/60 backdrop-blur-sm p-4 space-y-3.5 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Date Range Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground mr-1 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-primary" /> Date Range:
              </span>
              <Button
                type="button"
                size="sm"
                variant={datePreset === "today" ? "default" : "outline"}
                className="h-7 text-xs px-2.5"
                onClick={() => applyPreset("today")}
              >
                Today
              </Button>
              <Button
                type="button"
                size="sm"
                variant={datePreset === "yesterday" ? "default" : "outline"}
                className="h-7 text-xs px-2.5"
                onClick={() => applyPreset("yesterday")}
              >
                Yesterday
              </Button>
              <Button
                type="button"
                size="sm"
                variant={datePreset === "7d" ? "default" : "outline"}
                className="h-7 text-xs px-2.5"
                onClick={() => applyPreset("7d")}
              >
                Last 7 Days
              </Button>
              <Button
                type="button"
                size="sm"
                variant={datePreset === "30d" ? "default" : "outline"}
                className="h-7 text-xs px-2.5"
                onClick={() => applyPreset("30d")}
              >
                Last 30 Days
              </Button>
              <Button
                type="button"
                size="sm"
                variant={datePreset === "custom" ? "default" : "outline"}
                className="h-7 text-xs px-2.5"
                onClick={() => setDatePreset("custom")}
              >
                Custom Range
              </Button>
            </div>

            {/* Start and End Date Inputs */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground font-medium">From:</span>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setDatePreset("custom");
                    setPage(1);
                  }}
                  className="h-7 w-36 text-xs bg-background"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground font-medium">To:</span>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDatePreset("custom");
                    setPage(1);
                  }}
                  className="h-7 w-36 text-xs bg-background"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Page Filter Dropdown */}
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary shrink-0" />
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">Page Filter:</span>
              <select
                value={selectedPageId}
                onChange={(e) => {
                  setSelectedPageId(e.target.value);
                  setPage(1);
                }}
                className="h-8 text-xs rounded-md border border-input bg-background px-2.5 py-1 text-foreground shadow-2xs focus:outline-none focus:ring-1 focus:ring-ring w-full sm:w-64 truncate"
              >
                <option value="all">All Connected Pages ({availablePages.length})</option>
                {availablePages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({(p.channel || p.provider || "page").toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search name, phone, address, text..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="pl-8 h-8 text-xs bg-background"
              />
            </div>
          </div>
        </Card>

        {/* Lead Qualification & Channel Filter Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Qualification Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant={leadFilter === "qualified" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs px-3 font-semibold gap-1.5 shadow-2xs"
              onClick={() => {
                setLeadFilter("qualified");
                setPage(1);
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Qualified Leads ({data?.qualifiedLeadsCount ?? 0})
            </Button>
            <Button
              type="button"
              variant={leadFilter === "with_phone" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs px-3 font-medium gap-1.5"
              onClick={() => {
                setLeadFilter("with_phone");
                setPage(1);
              }}
            >
              <Phone className="h-3.5 w-3.5 text-emerald-600" />
              With Phone Number ({data?.withPhoneLeadsCount ?? 0})
            </Button>
            <Button
              type="button"
              variant={leadFilter === "all" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs px-3 font-medium gap-1.5"
              onClick={() => {
                setLeadFilter("all");
                setPage(1);
              }}
            >
              <Users className="h-3.5 w-3.5" />
              All Interactions ({data?.allLeadsCount ?? 0})
            </Button>
          </div>

          {/* Channel Filter Badges */}
          <div className="flex flex-wrap items-center gap-1 bg-muted/40 p-1 rounded-lg border w-fit">
            <Button
              type="button"
              variant={channelFilter === "all" ? "secondary" : "ghost"}
              size="sm"
              className="h-6 text-[11px] px-2"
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
              className="h-6 text-[11px] px-2 gap-1"
              onClick={() => {
                setChannelFilter("facebook");
                setPage(1);
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Facebook
            </Button>
            <Button
              type="button"
              variant={channelFilter === "messenger" ? "secondary" : "ghost"}
              size="sm"
              className="h-6 text-[11px] px-2 gap-1"
              onClick={() => {
                setChannelFilter("messenger");
                setPage(1);
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              Messenger
            </Button>
            <Button
              type="button"
              variant={channelFilter === "instagram" ? "secondary" : "ghost"}
              size="sm"
              className="h-6 text-[11px] px-2 gap-1"
              onClick={() => {
                setChannelFilter("instagram");
                setPage(1);
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-500" />
              Instagram
            </Button>
            <Button
              type="button"
              variant={channelFilter === "whatsapp" ? "secondary" : "ghost"}
              size="sm"
              className="h-6 text-[11px] px-2 gap-1"
              onClick={() => {
                setChannelFilter("whatsapp");
                setPage(1);
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              WhatsApp
            </Button>
          </div>
        </div>

        {/* Leads Table / List */}
        <div className="rounded-xl border bg-card/50 overflow-hidden shadow-xs">
          {isLoading ? (
            <div className="p-12 text-center text-sm text-muted-foreground flex flex-col items-center justify-center gap-2">
              <RefreshCw className="h-6 w-6 animate-spin text-primary" />
              <span>Loading leads...</span>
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
              <p className="font-medium text-foreground">No leads recorded for this filter.</p>
              <p className="text-xs text-muted-foreground max-w-md">
                Try selecting a different date range or connected Facebook page. When customers message your pages or comment on posts, they will automatically appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {leads.map((lead) => {
                const latestComment = lead.comments[0];
                const latestMessage = lead.messages[0];
                const isCommentNewer =
                  Boolean(latestComment) &&
                  (!latestMessage || new Date(latestComment.createdAt).getTime() > new Date(latestMessage.createdAt).getTime());
                const latestText = isCommentNewer
                  ? latestComment?.message
                  : latestMessage?.body || latestComment?.message || "No message text";
                const latestLabel = isCommentNewer ? "Last comment: " : latestMessage ? "Last message: " : "Last interaction: ";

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

                          {/* Edit button for placeholder IDs like messenger 6719 */}
                          {lead.isPlaceholderName && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEditName(lead);
                              }}
                              className="h-5 px-1.5 text-[10px] text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 rounded border border-amber-500/30 gap-1 font-medium"
                              title="Click to set customer's real name"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              Edit Name
                            </Button>
                          )}

                          {/* Interested Product Name Badge */}
                          {lead.productName && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 px-2 py-0.5 rounded shadow-2xs">
                              <Tag className="h-3 w-3 text-indigo-500 shrink-0" />
                              {lead.productName}
                            </span>
                          )}

                          {/* Qualified Lead Status Badge */}
                          {lead.isQualified && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-500/30 text-emerald-600 bg-emerald-500/10 gap-0.5">
                              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                              Qualified Lead
                            </Badge>
                          )}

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

                        {/* Phone & Address badges if detected */}
                        {(lead.phone || lead.address) && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {lead.phone && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                <Phone className="h-3 w-3" />
                                {lead.phone}
                              </span>
                            )}
                            {lead.address && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground bg-muted/60 px-2 py-0.5 rounded border truncate max-w-xs"
                                title={lead.address}
                              >
                                <MapPin className="h-3 w-3 text-primary shrink-0" />
                                <span className="truncate">{lead.address}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Preview of latest interaction */}
                        <p className="text-xs text-muted-foreground truncate max-w-md sm:max-w-lg">
                          <span className="font-medium text-foreground/80">
                            {latestLabel}
                          </span>
                          "{latestText}"
                        </p>

                        {/* Integration/Page name */}
                        {lead.integrationNames.length > 0 && (
                          <p className="text-[11px] text-muted-foreground/70 flex items-center gap-1">
                            <Building2 className="h-3 w-3 text-muted-foreground/60" />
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
                            {formatRelativeTimeSafe(lead.lastInteractionAt)}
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
                    <div className="flex flex-wrap items-center gap-2">
                      <SheetTitle className="text-lg font-bold truncate">
                        {selectedLead.name}
                      </SheetTitle>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleOpenEditName(selectedLead)}
                        className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground gap-1"
                        title="Edit Customer Name"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit Name
                      </Button>
                      {selectedLead.productName && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 px-2 py-0.5 rounded shadow-2xs">
                          <Tag className="h-3 w-3 text-indigo-500 shrink-0" />
                          {selectedLead.productName}
                        </span>
                      )}
                      {selectedLead.isQualified && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-500/30 text-emerald-600 bg-emerald-500/10 gap-0.5">
                          <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                          Qualified Lead
                        </Badge>
                      )}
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
                                    {formatTimeSafe(c.createdAt)}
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
                              className={`rounded-lg border p-3.5 space-y-1.5 shadow-2xs ${m.direction === "inbound"
                                  ? "bg-card border-border"
                                  : "bg-primary/5 border-primary/20 ml-4"
                                }`}
                            >
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={`text-[10px] px-1.5 py-0 ${m.direction === "inbound"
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
                                  {formatTimeSafe(m.createdAt)}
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
                                {formatMediumDateTimeSafe(c.createdAt)}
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
                            className={`p-3 rounded-lg border text-xs space-y-1 ${m.direction === "inbound"
                                ? "bg-muted/20 border-border"
                                : "bg-primary/5 border-primary/20 ml-4"
                              }`}
                          >
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                              <span className="font-semibold capitalize">
                                {m.direction === "inbound" ? "Customer" : "Page"} • {m.channel}
                              </span>
                              <span>{formatTimeSafe(m.createdAt)}</span>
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

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Full Name</span>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground text-sm">{selectedLead.name}</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenEditName(selectedLead)}
                                className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground gap-1"
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                Edit
                              </Button>
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Interested Product</span>
                            <span className="font-semibold text-indigo-700 dark:text-indigo-300 text-sm flex items-center gap-1">
                              <Tag className="h-3.5 w-3.5 text-indigo-500" />
                              {selectedLead.productName || "General Inquiry"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Lead Status</span>
                            <span className={`font-semibold text-xs inline-flex items-center gap-1 ${selectedLead.isQualified ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                              {selectedLead.isQualified ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                  Qualified Lead
                                </>
                              ) : (
                                "General Interaction"
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block">Meta Page-Scoped ID</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-foreground text-xs">
                                {selectedLead.metaSenderId || "N/A"}
                              </span>
                              {selectedLead.metaSenderId && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 text-muted-foreground hover:text-foreground"
                                  onClick={() => copyToClipboard(selectedLead.metaSenderId!, "profile-psid")}
                                  title="Copy Meta PSID"
                                >
                                  {copiedId === "profile-psid" ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted-foreground block">Phone Number</span>
                            <div className="flex items-center gap-1.5">
                              <span className={`font-semibold text-xs ${selectedLead.phone ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                                {selectedLead.phone || "Not detected in conversation"}
                              </span>
                              {selectedLead.phone && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 text-muted-foreground hover:text-foreground"
                                  onClick={() => copyToClipboard(selectedLead.phone!, "profile-phone")}
                                  title="Copy phone number"
                                >
                                  {copiedId === "profile-phone" ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted-foreground block">Address / Location</span>
                            <div className="flex items-center gap-1.5">
                              <span className={`font-medium text-xs ${selectedLead.address ? "text-foreground" : "text-muted-foreground"}`}>
                                {selectedLead.address || "Not detected in conversation"}
                              </span>
                              {selectedLead.address && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 text-muted-foreground hover:text-foreground"
                                  onClick={() => copyToClipboard(selectedLead.address!, "profile-address")}
                                  title="Copy address"
                                >
                                  {copiedId === "profile-address" ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted-foreground block">Email</span>
                            <div className="flex items-center gap-1.5">
                              <span className={`font-medium text-xs ${selectedLead.email ? "text-foreground" : "text-muted-foreground"}`}>
                                {selectedLead.email || "Not detected in conversation"}
                              </span>
                              {selectedLead.email && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 text-muted-foreground hover:text-foreground"
                                  onClick={() => copyToClipboard(selectedLead.email!, "profile-email")}
                                  title="Copy email"
                                >
                                  {copiedId === "profile-email" ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted-foreground block">Connected Facebook Page</span>
                            <span className="text-foreground text-xs font-medium">
                              {selectedLead.integrationNames.join(", ") || "N/A"}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted-foreground block">First Interaction</span>
                            <span className="text-foreground text-xs font-mono">
                              {formatDateTimeSafe(selectedLead.firstInteractionAt)}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted-foreground block">Last Interaction</span>
                            <span className="text-foreground text-xs font-mono">
                              {formatDateTimeSafe(selectedLead.lastInteractionAt)}
                            </span>
                          </div>
                        </div>

                        {/* Meta Privacy Rule Note */}
                        <div className="p-3 bg-muted/30 border rounded-md text-[11px] text-muted-foreground leading-relaxed">
                          <span className="font-semibold text-foreground">💡 Meta Privacy Compliance:</span>{" "}
                          Meta Graph API does not provide customer personal phone numbers or private addresses directly via webhooks. Orbit Chatbot automatically extracts phone numbers and addresses shared by customers in their inbox messages and comments.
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

      {/* Edit Customer Name Dialog */}
      <Dialog open={Boolean(editingLead)} onOpenChange={(open) => !open && setEditingLead(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Customer Name</DialogTitle>
            <DialogDescription>
              Set customer's real name. This updates the contact record across leads and inbox.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Customer Full Name</label>
              <Input
                placeholder="e.g. Farid Ahmed, তানভীর হোসেন"
                value={newNameInput}
                onChange={(e) => setNewNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleSaveContactName();
                  }
                }}
                autoFocus
              />
              {editingLead?.name && /^(messenger|instagram|whatsapp|tiktok)\s+\S{1,6}$/i.test(editingLead.name) && (
                <p className="text-[11px] text-muted-foreground">
                  Current placeholder ID: <code className="bg-muted px-1 py-0.5 rounded text-foreground/80">{editingLead.name}</code>. Enter customer's real name above.
                </p>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setEditingLead(null)} disabled={isSavingName}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveContactName} disabled={isSavingName || !newNameInput.trim()}>
              {isSavingName ? "Saving..." : "Save Name"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

