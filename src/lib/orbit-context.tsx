import type { HelperUserPermissions } from "@/features/users/types";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import { orbit } from "@/integrations/orbit/client";

export type User = {
  id: string;
  email?: string;
  user_metadata?: Record<string, any>;
  created_at?: string;
  [key: string]: any;
};

export type Session = {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  expires_at?: number;
  user: User;
  [key: string]: any;
};

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  plan: "free" | "starter" | "pro" | "enterprise";
  logo_url: string | null;
  brand_color?: string | null;
  custom_domain?: string | null;
  owner_id: string;
  status?: string;
  has_purchased_sub_system?: boolean;
  active_billing_mode?: "plan" | "subscription" | string;
  sub_system_valid_until?: string | null;
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  title: string | null;
};

type Ctx = {
  loading: boolean;
  workspacesLoaded: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  workspaces: Workspace[];
  workspace: Workspace | null;
  role: "owner" | "admin" | "member" | "viewer" | null;
  roleTitle: string | null;
  permissions: HelperUserPermissions | null;
  assignedChannels: string[] | null;
  isOwner: boolean;
  canAccess: (perm: keyof HelperUserPermissions) => boolean;
  setWorkspace: (id: string) => void;
  refresh: (opts?: { background?: boolean; force?: boolean }) => Promise<{
    role: Ctx["role"];
    roleTitle: string | null;
    permissions: HelperUserPermissions | null;
    assignedChannels: string[] | null;
  } | null>;
  signOut: () => Promise<void>;
  createWorkspace: (name: string, slug?: string) => Promise<void>;
};

const OrbitContext = createContext<Ctx | null>(null);
const WS_KEY = "orbit:ws";

export function OrbitProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const cached = localStorage.getItem("orbit:cached_workspaces");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [currentId, setCurrentId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(WS_KEY);
  });
  const [role, setRole] = useState<Ctx["role"]>(null);
  const [roleTitle, setRoleTitle] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<HelperUserPermissions | null>(null);
  const [assignedChannels, setAssignedChannels] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [workspacesLoaded, setWorkspacesLoaded] = useState(false);
  const inFlightUser = useRef<string | null>(null);
  const qc = useQueryClient();

  const loadForUser = useCallback(async (uid: string, force = false) => {
    if (!force && inFlightUser.current === uid) return null;
    inFlightUser.current = uid;
    try {
      // 1. Fetch Profile
      const { data: p } = await orbit
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .maybeSingle();

      setProfile(p as Profile | null);

      // 2. Fetch Memberships with Workspace details
      const { data: mems } = await orbit
        .from('workspace_members')
        .select('role, role_title, permissions, assigned_channels, workspace:workspaces(*)')
        .eq('user_id', uid);

      let ws = (mems ?? [])
        .map((m: any) => m.workspace)
        .filter(Boolean) as Workspace[];

      // Fallback: If no membership records returned, check for workspaces owned by this user
      if (ws.length === 0) {
        const { data: ownedWs } = await orbit
          .from('workspaces')
          .select('*')
          .eq('owner_id', uid);

        if (ownedWs && ownedWs.length > 0) {
          ws = ownedWs as Workspace[];
          // Auto-repair membership in background
          for (const w of ownedWs) {
            void orbit.from('workspace_members').insert({
              workspace_id: w.id,
              user_id: uid,
              role: 'owner',
            });
          }
        }
      }

      setWorkspaces(ws);

      const stored = typeof window !== "undefined" ? localStorage.getItem(WS_KEY) : null;
      const active =
        ws.find((w) => w.id === stored) ?? ws[0] ?? null;
      setCurrentId(active?.id ?? null);
      if (typeof window !== "undefined") {
        if (active?.id) {
          localStorage.setItem(WS_KEY, active.id);
        }
        if (ws.length > 0) {
          localStorage.setItem(`orbit:has_ws:${uid}`, "true");
          localStorage.setItem("orbit:cached_workspaces", JSON.stringify(ws));
        } else {
          localStorage.removeItem(`orbit:has_ws:${uid}`);
          localStorage.removeItem("orbit:cached_workspaces");
          localStorage.removeItem(WS_KEY);
        }
      }
      const activeMem = (mems ?? []).find((m: any) => m.workspace?.id === active?.id);
      const activeRole = (activeMem?.role as Ctx["role"]) || (active?.owner_id === uid ? 'owner' : null);
      const nextRoleTitle = activeRole === 'owner' ? 'Owner' : (activeMem?.role_title || 'Member');
      const nextPermissions = activeRole === 'owner' ? null : (activeMem?.permissions as HelperUserPermissions) || null;
      const nextAssignedChannels = Array.isArray(activeMem?.assigned_channels) ? activeMem.assigned_channels : null;

      setRole(activeRole ?? null);
      setRoleTitle(nextRoleTitle);
      setPermissions(nextPermissions);
      setAssignedChannels(nextAssignedChannels);

      return {
        role: activeRole ?? null,
        roleTitle: nextRoleTitle,
        permissions: nextPermissions,
        assignedChannels: nextAssignedChannels,
      };
    } catch (err) {
      console.error("Error loading user data:", err);
      return null;
    } finally {
      inFlightUser.current = null;
      setWorkspacesLoaded(true);
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async (opts?: { background?: boolean; force?: boolean }) => {
    if (session?.user) {
      if (!opts?.background) {
        setLoading(true);
      }
      try {
        return await loadForUser(session.user.id, opts?.force ?? true);
      } finally {
        if (!opts?.background) {
          setLoading(false);
        }
      }
    }
    return null;
  }, [session, loadForUser]);

  useEffect(() => {
    let mounted = true;

    const { data: sub } = orbit.auth.onAuthStateChange((event, s) => {
      if (
        event !== "INITIAL_SESSION" &&
        event !== "SIGNED_IN" &&
        event !== "SIGNED_OUT" &&
        event !== "USER_UPDATED"
      ) return;

      if (!mounted) return;
      setSession(s);
      if (s?.user) {
        setWorkspacesLoaded(false);
        setLoading(true);
        loadForUser(s.user.id).finally(() => {
          if (mounted) {
            setWorkspacesLoaded(true);
            setLoading(false);
          }
        });
        // Sync custom claims / app_metadata: is_super_admin
        (async () => {
          try {
            const { data: adminRow } = await orbit
              .from('platform_admins')
              .select('id')
              .eq('user_id', s.user.id)
              .maybeSingle();
            if (s.user && adminRow) {
              s.user.app_metadata = { ...s.user.app_metadata, is_super_admin: true };
            }
          } catch {
            // ignore
          }
        })();
      } else {
        setWorkspaces([]);
        setCurrentId(null);
        setRole(null);
        setProfile(null);
        setWorkspacesLoaded(true);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadForUser]);

  const setWorkspace = useCallback((id: string) => {
    setCurrentId(id);
    if (typeof window !== "undefined") {
      localStorage.setItem(WS_KEY, id);
    }
    const mem = workspaces.find((w) => w.id === id);
    // Role is preserved from initial load or can be re-queried
  }, [workspaces]);

  const createWorkspace = useCallback(async (name: string, slug?: string) => {
    if (!session?.user?.id) throw new Error("Not authenticated");
    const userId = session.user.id;

    // Strict single workspace rule: If user already has a workspace, prevent creating another one
    if (workspaces && workspaces.length > 0) {
      throw new Error("You already have an active workspace. Multiple workspaces per account are not permitted.");
    }

    // Double check from database directly to prevent race conditions
    const { data: existingMems } = await orbit
      .from('workspace_members')
      .select('id')
      .eq('user_id', userId)
      .limit(1);

    if (existingMems && existingMems.length > 0) {
      await loadForUser(userId);
      throw new Error("You already have an active workspace. Multiple workspaces per account are not permitted.");
    }

    const finalSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.random().toString(36).substring(2, 7);

    // 1. Insert Workspace
    const { data: ws, error: wsError } = await orbit
      .from('workspaces')
      .insert({
        name,
        slug: finalSlug,
        owner_id: userId,
        plan: 'free'
      })
      .select('id')
      .single();

    if (wsError) throw wsError;

    // 2. Insert Membership (owner)
    const { error: memberError } = await orbit
      .from('workspace_members')
      .insert({
        workspace_id: ws.id,
        user_id: userId,
        role: 'owner' as any
      });

    if (memberError) throw memberError;

    if (typeof window !== "undefined") {
      localStorage.setItem(`orbit:has_ws:${userId}`, "true");
    }

    await loadForUser(userId);
    qc.invalidateQueries();
  }, [loadForUser, qc, session, workspaces]);

  const signOut = useCallback(async () => {
    await qc.cancelQueries();
    qc.clear();
    setWorkspaces([]);
    setCurrentId(null);
    setRole(null);
    setProfile(null);
    setSession(null);
    setWorkspacesLoaded(false);
    if (typeof window !== "undefined") {
      localStorage.removeItem("orbit:cached_workspaces");
      localStorage.removeItem(WS_KEY);
    }
    await orbit.auth.signOut();
  }, [qc]);

  const isActuallyLoading = loading || (!!session && !workspacesLoaded);

  const value = useMemo<Ctx>(() => {
    const workspace = workspaces.find((w) => w.id === currentId) ?? (workspaces.length > 0 ? workspaces[0] : null);
    return {
      loading: isActuallyLoading,
      workspacesLoaded,
      session,
      user: session?.user ?? null,
      profile,
      workspaces,
      workspace,
      role,
      roleTitle,
      permissions,
      assignedChannels,
      isOwner: role === "owner",
      canAccess: (perm: keyof HelperUserPermissions) => {
        if (role === "owner") return true;
        return Boolean(permissions?.[perm]);
      },
      setWorkspace,
      refresh,
      signOut,
      createWorkspace,
    };
  }, [isActuallyLoading, workspacesLoaded, session, profile, workspaces, currentId, role, roleTitle, permissions, assignedChannels, setWorkspace, refresh, signOut, createWorkspace]);

  return <OrbitContext.Provider value={value}>{children}</OrbitContext.Provider>;
}

export function useOrbit() {
  const ctx = useContext(OrbitContext);
  if (!ctx) throw new Error("useOrbit must be used inside <OrbitProvider>");
  return ctx;
}

export function useWorkspaceId(): string | null {
  return useOrbit().workspace?.id ?? null;
}

// [ADMIN-KNOWLEDGE · Ahasanul] Shows a page for another workspace: Super Admin →
// Knowledge base renders the Knowledge page inside this for the account picked.
// [ADMIN-WORKSPACE · Ahasanul] `asOwner`: the Super Admin inside an account
// (Users → Enter workspace) works it as its owner would, with only that
// workspace to pick from.
export function WorkspaceOverride({
  workspace,
  asOwner = false,
  children,
}: {
  workspace: Workspace;
  asOwner?: boolean;
  children: ReactNode;
}) {
  const outer = useOrbit();
  const value = useMemo<Ctx>(
    () =>
      asOwner
        ? {
            ...outer,
            workspace,
            workspaces: [workspace],
            role: "owner",
            roleTitle: "Owner",
            permissions: null,
            assignedChannels: null,
            isOwner: true,
            canAccess: () => true,
            setWorkspace: () => {},
          }
        : { ...outer, workspace },
    [outer, workspace, asOwner],
  );
  return <OrbitContext.Provider value={value}>{children}</OrbitContext.Provider>;
}
