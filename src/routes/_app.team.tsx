import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Loader2, Mail, MoreVertical, Plus, Send, Trash2, X } from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useInvitations,
  useInviteMember,
  useMembers,
  useRemoveMember,
  useRevokeInvitation,
  useUpdateMemberRole,
} from "@/hooks/use-team";
import { useOrbit } from "@/lib/orbit-context";

export const Route = createFileRoute("/_app/team")({
  head: () => ({ meta: [{ title: "Team — Orbit Chatbot" }] }),
  component: TeamPage,
});

const PERMISSIONS: Record<string, string[]> = {
  owner: ["Manage billing", "Manage members", "Delete workspace", "All data access"],
  admin: ["Manage members", "Manage integrations", "All data access"],
  member: ["Create + edit records", "Send messages", "View reports"],
  viewer: ["Read-only access"],
};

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

function TeamPage() {
  const { role: currentRole } = useOrbit();
  const canManage = currentRole === "owner" || currentRole === "admin";
  const { data: members = [], isLoading: mLoading } = useMembers();
  const { data: invites = [], isLoading: iLoading } = useInvitations();
  const invite = useInviteMember();
  const revoke = useRevokeInvitation();
  const updateRole = useUpdateMemberRole();
  const remove = useRemoveMember();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member" | "viewer">("member");

  return (
    <PageShell
      title="Team"
      description="Members, roles, permissions and pending invitations."
      actions={
        canManage && (
          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <Plus className="h-4 w-4" /> Invite
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite team member</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teammate@company.com"
                  />
                </div>
                <div>
                  <Label>Role</Label>
                  <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="member">Member</SelectItem>
                      <SelectItem value="viewer">Viewer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button
                  disabled={!email.trim() || invite.isPending}
                  className="gap-1.5"
                  onClick={() =>
                    invite.mutate(
                      { email: email.trim(), role },
                      {
                        onSuccess: () => {
                          setEmail("");
                          setInviteOpen(false);
                        },
                      },
                    )
                  }
                >
                  <Send className="h-4 w-4" /> Send invite
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )
      }
    >
      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Members ({(members as unknown[]).length})</TabsTrigger>
          <TabsTrigger value="invitations">
            Pending ({(invites as { status: string }[]).filter((i) => i.status === "pending").length})
          </TabsTrigger>
          <TabsTrigger value="roles">Roles &amp; permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="mt-4">
          <Card>
            {mLoading && (
              <div className="p-8 text-center text-muted-foreground">
                <Loader2 className="mx-auto h-4 w-4 animate-spin" />
              </div>
            )}
            {!mLoading &&
              (members as Array<{
                id: string;
                role: string;
                department: string | null;
                profile: {
                  id: string;
                  email: string | null;
                  full_name: string | null;
                  avatar_url: string | null;
                } | null;
              }>).map((m) => (
                <div key={m.id} className="flex items-center gap-4 border-t p-4 first:border-0">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="text-[11px]">
                      {initials(m.profile?.full_name, m.profile?.email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">
                      {m.profile?.full_name ?? m.profile?.email ?? "Unknown"}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {m.profile?.email ?? "—"}
                    </div>
                  </div>
                  <Badge variant="outline" className="capitalize">
                    {m.role}
                  </Badge>
                  <div className="hidden w-32 text-sm text-muted-foreground sm:block">
                    {m.department ?? "—"}
                  </div>
                  {canManage && m.role !== "owner" && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="ghost">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {(["admin", "member", "viewer"] as const)
                          .filter((r) => r !== m.role)
                          .map((r) => (
                            <DropdownMenuItem
                              key={r}
                              onClick={() =>
                                updateRole.mutate({ memberId: m.id, role: r })
                              }
                            >
                              Change to {r}
                            </DropdownMenuItem>
                          ))}
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => {
                            if (confirm("Remove this member?")) remove.mutate(m.id);
                          }}
                        >
                          <Trash2 className="mr-2 h-3.5 w-3.5" /> Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              ))}
          </Card>
        </TabsContent>

        <TabsContent value="invitations" className="mt-4">
          <Card>
            {iLoading && (
              <div className="p-8 text-center text-muted-foreground">
                <Loader2 className="mx-auto h-4 w-4 animate-spin" />
              </div>
            )}
            {!iLoading && (invites as unknown[]).length === 0 && (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No invitations. Invite teammates to collaborate.
              </div>
            )}
            {(invites as Array<{
              id: string;
              email: string;
              role: string;
              status: string;
              created_at: string;
            }>).map((inv) => (
              <div key={inv.id} className="flex items-center gap-4 border-t p-4 first:border-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{inv.email}</div>
                  <div className="text-xs text-muted-foreground">
                    Invited {formatDistanceToNowStrict(new Date(inv.created_at), { addSuffix: true })}
                  </div>
                </div>
                <Badge variant="outline" className="capitalize">
                  {inv.role}
                </Badge>
                <Badge
                  variant={inv.status === "pending" ? "default" : "secondary"}
                  className="text-[10px] capitalize"
                >
                  {inv.status}
                </Badge>
                {canManage && inv.status === "pending" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-1.5"
                    onClick={() => revoke.mutate(inv.id)}
                  >
                    <X className="h-3.5 w-3.5" /> Revoke
                  </Button>
                )}
              </div>
            ))}
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="mt-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {Object.entries(PERMISSIONS).map(([r, perms]) => (
              <Card key={r} className="p-5">
                <div className="text-sm font-semibold capitalize">{r}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {(members as { role: string }[]).filter((m) => m.role === r).length} member(s)
                </div>
                <ul className="mt-4 space-y-2 text-xs">
                  {perms.map((p) => (
                    <li key={p} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary" /> {p}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
