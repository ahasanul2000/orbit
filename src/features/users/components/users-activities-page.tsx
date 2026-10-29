import { useMemo, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import {
  Activity,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  History,
  KeyRound,
  Loader2,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useWorkspaceActivities, useWorkspaceUsers } from "../hooks";

function initials(name?: string | null, email?: string | null) {
  const src = name || email || "?";
  return src
    .split(/[\s@.]+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function actionBadge(action: string) {
  switch (action) {
    case "user.created":
      return (
        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 gap-1 text-[11px]">
          <UserPlus className="h-3 w-3" /> User Created
        </Badge>
      );
    case "user.updated":
      return (
        <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 gap-1 text-[11px]">
          <UserCheck className="h-3 w-3" /> User Updated
        </Badge>
      );
    case "user.deleted":
    case "user.self_deleted":
      return (
        <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 gap-1 text-[11px]">
          <UserMinus className="h-3 w-3" /> User Removed
        </Badge>
      );
    case "user.password_reset":
      return (
        <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 gap-1 text-[11px]">
          <KeyRound className="h-3 w-3" /> Password Reset
        </Badge>
      );
    case "message.sent":
      return (
        <Badge variant="outline" className="bg-sky-500/10 text-sky-600 border-sky-500/20 gap-1 text-[11px]">
          <MessageSquare className="h-3 w-3" /> Message Sent
        </Badge>
      );
    case "comment.replied":
      return (
        <Badge variant="outline" className="bg-indigo-500/10 text-indigo-600 border-indigo-500/20 gap-1 text-[11px]">
          <MessageSquare className="h-3 w-3" /> Comment Replied
        </Badge>
      );
    case "post.created":
    case "post.approved":
      return (
        <Badge variant="outline" className="bg-violet-500/10 text-violet-600 border-violet-500/20 gap-1 text-[11px]">
          <Sparkles className="h-3 w-3" /> AI Post
        </Badge>
      );
    case "agent.updated":
      return (
        <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-500/20 gap-1 text-[11px]">
          <Bot className="h-3 w-3" /> Agent Config
        </Badge>
      );
    case "inventory.added":
    case "inventory.updated":
      return (
        <Badge variant="outline" className="bg-teal-500/10 text-teal-600 border-teal-500/20 gap-1 text-[11px]">
          <Package className="h-3 w-3" /> Inventory
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="gap-1 text-[11px]">
          <Activity className="h-3 w-3" /> {action.replace(".", " ")}
        </Badge>
      );
  }
}

export function UsersActivitiesPage() {
  const [filterUser, setFilterUser] = useState<string>("all");
  const [search, setSearch] = useState("");

  const { data: users = [] } = useWorkspaceUsers();
  const { data: activities = [], isLoading, refetch, isRefetching } = useWorkspaceActivities(
    filterUser === "all" ? null : filterUser,
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter(
      (a) =>
        a.actor_name.toLowerCase().includes(q) ||
        a.actor_email.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        (a.target && a.target.toLowerCase().includes(q)),
    );
  }, [activities, search]);

  return (
    <PageShell
      title="Users Activities"
      description="Monitor real-time actions and audit logs of team members across your workspace."
      actions={
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => refetch()}
          disabled={isRefetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search actions, users, targets..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>

            <Select value={filterUser} onValueChange={setFilterUser}>
              <SelectTrigger className="w-full sm:w-56 h-9 text-sm">
                <SelectValue placeholder="Filter by User" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Team Members</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.user_id} value={u.user_id}>
                    {u.full_name || u.email} ({u.role_title})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="text-xs text-muted-foreground">
            Showing <strong className="text-foreground">{filtered.length}</strong> activity event(s)
          </div>
        </div>

        {/* Activities Table */}
        <Card className="overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-muted-foreground">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
              <p className="mt-2 text-sm">Loading activity logs...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-sm text-muted-foreground">
              <History className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
              {search || filterUser !== "all"
                ? "No activities match your current filter criteria."
                : "No activities recorded yet. When team members perform actions, they will appear here in real-time."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3.5 px-4">Team Member</th>
                    <th className="py-3.5 px-4">Action</th>
                    <th className="py-3.5 px-4">Target / Description</th>
                    <th className="py-3.5 px-4 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((act) => (
                    <tr key={act.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8 border border-border">
                            {act.actor_avatar && <AvatarImage src={act.actor_avatar} alt={act.actor_name} />}
                            <AvatarFallback className="text-[11px] font-semibold bg-primary/10 text-primary">
                              {initials(act.actor_name, act.actor_email)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground flex items-center gap-1.5">
                              <span className="truncate">{act.actor_name}</span>
                              <Badge variant="outline" className="text-[10px] font-normal py-0">
                                {act.actor_role_title}
                              </Badge>
                            </div>
                            {act.actor_email && (
                              <div className="text-xs text-muted-foreground truncate">{act.actor_email}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">{actionBadge(act.action)}</td>

                      <td className="py-3.5 px-4">
                        <div className="text-xs font-medium text-foreground max-w-md truncate">
                          {act.target || "—"}
                        </div>
                        {act.metadata && Object.keys(act.metadata).length > 0 && (
                          <div className="text-[11px] text-muted-foreground font-mono truncate mt-0.5">
                            {JSON.stringify(act.metadata)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="text-xs font-medium text-foreground flex items-center justify-end gap-1">
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          {formatDistanceToNowStrict(new Date(act.created_at), { addSuffix: true })}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {new Date(act.created_at).toLocaleString()}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}

