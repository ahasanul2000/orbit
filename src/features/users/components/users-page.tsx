import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Filter,
  KeyRound,
  Loader2,
  Mail,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { PageShell } from "@/components/orbit/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useCreateHelperUser,
  useDeleteHelperUser,
  useSendUserPasswordReset,
  useUpdateHelperUser,
  useWorkspaceChannels,
  useWorkspaceUsers,
} from "../hooks";
import {
  DEFAULT_HELPER_PERMISSIONS,
  type HelperUserPermissions,
  type WorkspaceChannelDTO,
  type WorkspaceUserDTO,
} from "../types";

const MODULE_DEFINITIONS: { key: keyof HelperUserPermissions; label: string; description: string }[] = [
  { key: "inbox", label: "Inbox", description: "View conversations and reply to incoming messages" },
  { key: "comments", label: "Comments", description: "View and respond to social media comments" },
  { key: "ai_posts", label: "AI Posts", description: "Create, schedule, and publish AI content posts" },
  { key: "ai_agent", label: "AI Agent", description: "Configure chatbots, prompts, and instructions" },
  { key: "common_replies", label: "Common Replies", description: "Manage instant fixed template answers" },
  { key: "knowledge", label: "Knowledge Base", description: "Upload business documents and FAQs" },
  { key: "inventory", label: "Inventory", description: "Manage products, services, and stock levels" },
  { key: "billing", label: "Billing", description: "View subscription, licenses, and payments" },
  { key: "accounting", label: "Accounting", description: "Monitor token consumption and AI costs" },
  { key: "integrations", label: "Channel Integrations", description: "Connect and manage social channels in Settings" },
  // [ORDERS · Ahasanul]
  { key: "orders", label: "Orders", description: "View, create and update orders of their channels" },
];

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

export function UsersPage() {
  const { data: users = [], isLoading: usersLoading } = useWorkspaceUsers();
  const { data: channels = [], isLoading: channelsLoading } = useWorkspaceChannels();

  const createUser = useCreateHelperUser();
  const updateUser = useUpdateHelperUser();
  const deleteUser = useDeleteHelperUser();
  const resetPassword = useSendUserPasswordReset();

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<WorkspaceUserDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceUserDTO | null>(null);

  // Create form state
  const [fullName, setFullName] = useState("");
  const [roleTitle, setRoleTitle] = useState("Support Specialist");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [permissions, setPermissions] = useState<HelperUserPermissions>({ ...DEFAULT_HELPER_PERMISSIONS });
  const [assignedChannels, setAssignedChannels] = useState<string[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit form state
  const [editFullName, setEditFullName] = useState("");
  const [editRoleTitle, setEditRoleTitle] = useState("");
  const [editPermissions, setEditPermissions] = useState<HelperUserPermissions>({ ...DEFAULT_HELPER_PERMISSIONS });
  const [editAssignedChannels, setEditAssignedChannels] = useState<string[]>([]);

  // Filtered users
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.full_name?.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role_title.toLowerCase().includes(q),
    );
  }, [users, search]);

  const channelMap = useMemo(() => {
    const map = new Map<string, WorkspaceChannelDTO>();
    for (const c of channels) map.set(c.id, c);
    return map;
  }, [channels]);

  function resetCreateForm() {
    setFullName("");
    setRoleTitle("Support Specialist");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setPermissions({ ...DEFAULT_HELPER_PERMISSIONS });
    setAssignedChannels(channels.map((c) => c.id));
    setCreateError(null);
  }

  function openCreateModal() {
    resetCreateForm();
    // Default to all connected channels selected for convenience
    setAssignedChannels(channels.map((c) => c.id));
    setCreateOpen(true);
  }

  function openEditModal(user: WorkspaceUserDTO) {
    setEditTarget(user);
    setEditFullName(user.full_name || "");
    setEditRoleTitle(user.role_title || "Member");
    setEditPermissions({ ...user.permissions });
    setEditAssignedChannels([...user.assigned_channels]);
  }

  async function handleCreateSubmit() {
    setCreateError(null);
    if (!fullName.trim()) {
      setCreateError("Full name is required.");
      return;
    }
    if (!roleTitle.trim()) {
      setCreateError("Role title is required.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setCreateError("Valid email address is required.");
      return;
    }
    if (password.length < 6) {
      setCreateError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setCreateError("Passwords do not match.");
      return;
    }

    createUser.mutate(
      {
        fullName: fullName.trim(),
        roleTitle: roleTitle.trim(),
        email: email.trim().toLowerCase(),
        password,
        permissions,
        assignedChannels,
      },
      {
        onSuccess: () => {
          setCreateOpen(false);
          resetCreateForm();
        },
        onError: (err: Error) => {
          setCreateError(err.message || "Failed to create user");
        },
      },
    );
  }

  async function handleEditSubmit() {
    if (!editTarget) return;
    updateUser.mutate(
      {
        memberId: editTarget.id,
        fullName: editFullName.trim(),
        roleTitle: editRoleTitle.trim(),
        permissions: editPermissions,
        assignedChannels: editAssignedChannels,
      },
      {
        onSuccess: () => {
          setEditTarget(null);
        },
      },
    );
  }

  // Preset role helpers
  function applyPreset(preset: "support" | "social" | "inventory" | "ai" | "all" | "clear") {
    if (preset === "support") {
      setPermissions({ ...DEFAULT_HELPER_PERMISSIONS, inbox: true });
    } else if (preset === "social") {
      setPermissions({ ...DEFAULT_HELPER_PERMISSIONS, comments: true, ai_posts: true });
    } else if (preset === "inventory") {
      setPermissions({ ...DEFAULT_HELPER_PERMISSIONS, inventory: true });
    } else if (preset === "ai") {
      setPermissions({
        ...DEFAULT_HELPER_PERMISSIONS,
        ai_agent: true,
        common_replies: true,
        knowledge: true,
      });
    } else if (preset === "all") {
      setPermissions({
        inbox: true,
        comments: true,
        ai_posts: true,
        ai_agent: true,
        common_replies: true,
        knowledge: true,
        inventory: true,
        billing: false,
        accounting: false,
        integrations: false,
        orders: true, // [ORDERS · Ahasanul]
      });
    } else if (preset === "clear") {
      setPermissions({
        inbox: false,
        comments: false,
        ai_posts: false,
        ai_agent: false,
        common_replies: false,
        knowledge: false,
        inventory: false,
        billing: false,
        accounting: false,
        integrations: false,
        orders: false, // [ORDERS · Ahasanul]
      });
    }
  }

  return (
    <PageShell
      title="Users"
      description="Manage team members, roles, permissions, and channel access."
      actions={
        <Button size="sm" className="gap-1.5" onClick={openCreateModal}>
          <Plus className="h-4 w-4" /> Create User
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Metric Overview Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-4 flex items-center gap-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-bold leading-none">{users.length}</div>
              <div className="text-xs text-muted-foreground mt-1">Total Team Members</div>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-500">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-bold leading-none">
                {users.filter((u) => !u.is_owner).length}
              </div>
              <div className="text-xs text-muted-foreground mt-1">Helper / Staff Users</div>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-500/10 text-blue-500">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-bold leading-none">{channels.length}</div>
              <div className="text-xs text-muted-foreground mt-1">Connected Channels</div>
            </div>
          </Card>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, or role title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>
        </div>

        {/* Users Table */}
        <Card className="overflow-hidden">
          {usersLoading ? (
            <div className="p-12 text-center text-muted-foreground">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
              <p className="mt-2 text-sm">Loading users...</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-12 text-center text-sm text-muted-foreground">
              {search ? "No matching users found." : "No users created yet. Click 'Create User' to add a staff member."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3.5 px-4">User</th>
                    <th className="py-3.5 px-4">Role Title</th>
                    <th className="py-3.5 px-4">Granted Permissions</th>
                    <th className="py-3.5 px-4">Assigned Channels</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredUsers.map((u) => {
                    const activePerms = MODULE_DEFINITIONS.filter((m) => u.permissions[m.key]);
                    return (
                      <tr key={u.id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 border border-border">
                              {u.avatar_url && <AvatarImage src={u.avatar_url} alt={u.full_name || ""} />}
                              <AvatarFallback className="text-xs font-semibold bg-primary/10 text-primary">
                                {initials(u.full_name, u.email)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="font-medium text-foreground flex items-center gap-2">
                                <span className="truncate">{u.full_name || u.email.split("@")[0]}</span>
                                {u.is_owner && (
                                  <Badge variant="secondary" className="text-[10px] uppercase font-semibold">
                                    Owner
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">{u.email}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <Badge variant="outline" className="font-medium text-xs">
                            {u.role_title}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4">
                          {u.is_owner ? (
                            <Badge variant="default" className="text-[11px] bg-primary">
                              Full Administrator Access
                            </Badge>
                          ) : activePerms.length === 0 ? (
                            <span className="text-xs text-muted-foreground">None (Basic Profile only)</span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {activePerms.slice(0, 4).map((m) => (
                                <Badge key={m.key} variant="secondary" className="text-[10px] font-normal">
                                  {m.label}
                                </Badge>
                              ))}
                              {activePerms.length > 4 && (
                                <Badge variant="outline" className="text-[10px] text-muted-foreground font-normal">
                                  +{activePerms.length - 4} more
                                </Badge>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          {u.is_owner ? (
                            <span className="text-xs font-medium text-muted-foreground">All Channels</span>
                          ) : u.assigned_channels.length === 0 ? (
                            <span className="text-xs text-muted-foreground">None</span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {u.assigned_channels.slice(0, 2).map((chId) => {
                                const ch = channelMap.get(chId);
                                return (
                                  <Badge key={chId} variant="outline" className="text-[10px] capitalize">
                                    {ch?.display_name || chId.slice(0, 8)}
                                  </Badge>
                                );
                              })}
                              {u.assigned_channels.length > 2 && (
                                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                  +{u.assigned_channels.length - 2} more
                                </Badge>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Active
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {u.is_owner ? (
                            <span className="text-xs text-muted-foreground italic">Primary Owner</span>
                          ) : (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-8 w-8">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => openEditModal(u)}>
                                  <Pencil className="mr-2 h-4 w-4" /> Edit User
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => resetPassword.mutate(u.id)}>
                                  <KeyRound className="mr-2 h-4 w-4" /> Reset Password
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setDeleteTarget(u)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete User
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* CREATE USER DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        {/* [USERS-DIALOG · Ahasanul] wide enough to fit without scrolling; Save always in view */}
        <DialogContent className="flex max-h-[94vh] max-w-6xl flex-col">
          <DialogHeader>
            <DialogTitle>Create Team User</DialogTitle>
            <DialogDescription>
              Add a helper user to your workspace with customized permissions and assigned channels. Login
              credentials will be sent directly to their email.
            </DialogDescription>
          </DialogHeader>

          {createError && (
            <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          <div className="-mx-6 min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-1">
            {/* User Basics */}
            {/* [USERS-DIALOG · Ahasanul] name, role, email and passwords in one row */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="create-name">Full Name *</Label>
                <Input
                  id="create-name"
                  placeholder="e.g. John Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-role">Role Title *</Label>
                <Input
                  id="create-role"
                  placeholder="e.g. Customer Support Specialist"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <Label htmlFor="create-email">Email Address *</Label>
                <Input
                  id="create-email"
                  type="email"
                  placeholder="teammate@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  Must be an unregistered email address. Login details will be emailed here.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-pass">Password *</Label>
                <div className="relative">
                  <Input
                    id="create-pass"
                    type={showPassword ? "text" : "password"}
                    placeholder="Min 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-confirm-pass">Confirm Password *</Label>
                <Input
                  id="create-confirm-pass"
                  type={showPassword ? "text" : "password"}
                  placeholder="Repeat password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>

            {/* Module Permissions Checkboxes */}
            <div className="space-y-2 pt-2 border-t">
              {/* [USERS-DIALOG · Ahasanul] Quick Role Presets beside the title, to save a row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Granted Module Permissions
                </Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Quick Role Presets
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => applyPreset("support")}
                  >
                    Customer Support
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => applyPreset("social")}
                  >
                    Social Media Manager
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => applyPreset("inventory")}
                  >
                    Inventory Manager
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => applyPreset("ai")}
                  >
                    AI Agent Manager
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7 text-muted-foreground"
                    onClick={() => applyPreset("clear")}
                  >
                    Clear All
                  </Button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {MODULE_DEFINITIONS.map((mod) => (
                  <label
                    key={mod.key}
                    className="flex items-start gap-3 p-2.5 rounded-lg border border-border bg-card hover:bg-muted/40 cursor-pointer transition-colors"
                  >
                    <Checkbox
                      checked={Boolean(permissions[mod.key])}
                      onCheckedChange={(checked) =>
                        setPermissions((prev) => ({ ...prev, [mod.key]: Boolean(checked) }))
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium leading-none">{mod.label}</div>
                      <div className="text-xs text-muted-foreground mt-1 leading-snug">{mod.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Channel Assignment Section */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Assigned Communication Channels
                  </Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    User will only access inbox messages, comments, and posts for checked channels.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs text-primary"
                    onClick={() => setAssignedChannels(channels.map((c) => c.id))}
                  >
                    Select All
                  </Button>
                  <span className="text-muted-foreground">·</span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs text-muted-foreground"
                    onClick={() => setAssignedChannels([])}
                  >
                    None
                  </Button>
                </div>
              </div>

              {channelsLoading ? (
                <div className="p-4 text-center text-xs text-muted-foreground">Loading channels...</div>
              ) : channels.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground border rounded-lg bg-muted/20">
                  No connected channels found in this workspace. You can connect Facebook, Instagram, WhatsApp, or
                  WebChat under Settings → Integrations.
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {channels.map((ch) => {
                    const isChecked = assignedChannels.includes(ch.id);
                    return (
                      <label
                        key={ch.id}
                        className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-card hover:bg-muted/40 cursor-pointer transition-colors"
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setAssignedChannels((prev) => [...prev, ch.id]);
                            } else {
                              setAssignedChannels((prev) => prev.filter((id) => id !== ch.id));
                            }
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-foreground truncate">{ch.display_name}</div>
                          <div className="text-[10px] text-muted-foreground capitalize flex items-center gap-1.5 mt-0.5">
                            <Badge variant="outline" className="text-[9px] px-1 py-0 uppercase">
                              {ch.provider}
                            </Badge>
                            <span className="truncate">{ch.external_account_id}</span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateSubmit} disabled={createUser.isPending} className="gap-1.5">
              {createUser.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT USER DIALOG */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(open) => !open && setEditTarget(null)}>
        {/* [USERS-DIALOG · Ahasanul] wide enough to fit without scrolling; Save always in view */}
        <DialogContent className="flex max-h-[94vh] max-w-6xl flex-col">
          <DialogHeader>
            <DialogTitle>Edit Team User</DialogTitle>
            <DialogDescription>
              Update permissions, role title, and assigned channels for {editTarget?.email}.
            </DialogDescription>
          </DialogHeader>

          <div className="-mx-6 min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-1">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-name">Full Name</Label>
                <Input
                  id="edit-name"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-role">Role Title</Label>
                <Input
                  id="edit-role"
                  value={editRoleTitle}
                  onChange={(e) => setEditRoleTitle(e.target.value)}
                />
              </div>
            </div>

            {/* Permissions */}
            <div className="space-y-2 pt-2 border-t">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Granted Module Permissions
              </Label>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {MODULE_DEFINITIONS.map((mod) => (
                  <label
                    key={mod.key}
                    className="flex items-start gap-3 p-2.5 rounded-lg border border-border bg-card hover:bg-muted/40 cursor-pointer transition-colors"
                  >
                    <Checkbox
                      checked={Boolean(editPermissions[mod.key])}
                      onCheckedChange={(checked) =>
                        setEditPermissions((prev) => ({ ...prev, [mod.key]: Boolean(checked) }))
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium leading-none">{mod.label}</div>
                      <div className="text-xs text-muted-foreground mt-1 leading-snug">{mod.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Channels */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Assigned Communication Channels
                  </Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    User will only access inbox messages and social activities for checked channels.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs text-primary"
                    onClick={() => setEditAssignedChannels(channels.map((c) => c.id))}
                  >
                    Select All
                  </Button>
                  <span className="text-muted-foreground">·</span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs text-muted-foreground"
                    onClick={() => setEditAssignedChannels([])}
                  >
                    None
                  </Button>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {channels.map((ch) => {
                  const isChecked = editAssignedChannels.includes(ch.id);
                  return (
                    <label
                      key={ch.id}
                      className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-card hover:bg-muted/40 cursor-pointer transition-colors"
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setEditAssignedChannels((prev) => [...prev, ch.id]);
                          } else {
                            setEditAssignedChannels((prev) => prev.filter((id) => id !== ch.id));
                          }
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-foreground truncate">{ch.display_name}</div>
                        <div className="text-[10px] text-muted-foreground capitalize flex items-center gap-1.5 mt-0.5">
                          <Badge variant="outline" className="text-[9px] px-1 py-0 uppercase">
                            {ch.provider}
                          </Badge>
                          <span className="truncate">{ch.external_account_id}</span>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleEditSubmit} disabled={updateUser.isPending} className="gap-1.5">
              {updateUser.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE USER CONFIRMATION DIALOG */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User Account</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 text-sm">
              <p>
                Are you sure you want to delete <strong>{deleteTarget?.full_name || deleteTarget?.email}</strong>?
              </p>
              <div className="p-3 bg-muted rounded-md text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground">Safe Business Preservation:</p>
                <p>
                  • Only the user login credentials and workspace access will be removed.
                </p>
                <p>
                  • All previous inbox replies, comments, posts, and activities created by this user will remain safely
                  preserved in your workspace.
                </p>
                <p>• The user's email address will be released so it can be re-registered in the future.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTarget) {
                  deleteUser.mutate(deleteTarget.id);
                  setDeleteTarget(null);
                }
              }}
            >
              Delete User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}

