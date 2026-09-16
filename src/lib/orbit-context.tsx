import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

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
  owner_id: string;
  status?: string;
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
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  workspaces: Workspace[];
  workspace: Workspace | null;
  role: "owner" | "admin" | "member" | "viewer" | null;
  setWorkspace: (id: string) => void;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  createWorkspace: (name: string, slug?: string) => Promise<void>;
};

const OrbitContext = createContext<Ctx | null>(null);
const WS_KEY = "orbit:ws";

export function OrbitProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [role, setRole] = useState<Ctx["role"]>(null);
  const [loading, setLoading] = useState(true);
  const [workspacesLoaded, setWorkspacesLoaded] = useState(false);
  const qc = useQueryClient();

  const loadForUser = useCallback(async (uid: string) => {
    try {
      // 1. Fetch Profile
      const { data: p } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .maybeSingle();

      setProfile(p as Profile | null);

      // 2. Fetch Memberships with Workspace details
      const { data: mems } = await supabase
        .from('workspace_members')
        .select('role, workspace:workspaces(*)')
        .eq('user_id', uid);

      const ws = (mems ?? [])
        .map((m: any) => m.workspace)
        .filter(Boolean) as Workspace[];
      setWorkspaces(ws);

      const stored = typeof window !== "undefined" ? localStorage.getItem(WS_KEY) : null;
      const active =
        ws.find((w) => w.id === stored) ?? ws[0] ?? null;
      setCurrentId(active?.id ?? null);
      const activeRole = (mems ?? []).find(
        (m: any) => m.workspace?.id === active?.id,
      )?.role as Ctx["role"];
      setRole(activeRole ?? null);
    } catch (err) {
      console.error("Error loading user data:", err);
    } finally {
      setWorkspacesLoaded(true);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (session?.user) {
      setLoading(true);
      try {
        await loadForUser(session.user.id);
      } finally {
        setLoading(false);
      }
    }
  }, [session, loadForUser]);

  useEffect(() => {
    let mounted = true;

    // IMPORTANT: Set up onAuthStateChange BEFORE getSession() per Supabase docs.
    // This ensures hash-based token exchange (email confirmation links) is captured.
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // Handle INITIAL_SESSION — this fires when the SDK initializes,
      // including when processing hash fragments from email confirmation links.
      if (
        event !== "INITIAL_SESSION" &&
        event !== "SIGNED_IN" &&
        event !== "SIGNED_OUT" &&
        event !== "USER_UPDATED"
      ) return;

      if (!mounted) return;
      setSession(s);

      if (event === "SIGNED_OUT") {
        setProfile(null);
        setWorkspaces([]);
        setCurrentId(null);
        setRole(null);
        setWorkspacesLoaded(false);
        setLoading(false);
        qc.clear();
      } else if (s?.user) {
        setLoading(true);
        loadForUser(s.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
        if (event !== "INITIAL_SESSION") qc.invalidateQueries();
      } else {
        // No session (e.g. first load with no stored session)
        setLoading(false);
      }
    });

    // getSession() triggers INITIAL_SESSION event above, which handles loading.
    supabase.auth.getSession();

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadForUser, qc]);

  const setWorkspace = useCallback(
    (id: string) => {
      if (typeof window !== "undefined") localStorage.setItem(WS_KEY, id);
      setCurrentId(id);
      const membershipRole = role;
      setRole(membershipRole ?? null);
      qc.invalidateQueries();
    },
    [qc],
  );

  const createWorkspace = useCallback(async (name: string, slug?: string) => {
    const userId = session?.user?.id;
    if (!userId) throw new Error("User not authenticated");

    if (workspaces.length > 0) {
      const { data: adminRow } = await supabase
        .from('platform_admins')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();
      if (!adminRow) {
        throw new Error("Each account is limited to one workspace.");
      }
    }

    const baseSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const finalSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;

    // 1. Insert Workspace
    const { data: ws, error: wsError } = await supabase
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
    const { error: memberError } = await supabase
      .from('workspace_members')
      .insert({
        workspace_id: ws.id,
        user_id: userId,
        role: 'owner' as any
      });

    if (memberError) throw memberError;

    await loadForUser(userId);
    qc.invalidateQueries();
  }, [loadForUser, qc, session]);

  const signOut = useCallback(async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
  }, [qc]);

  const isActuallyLoading = loading || (!!session && !workspacesLoaded);

  const value = useMemo<Ctx>(() => {
    const workspace = workspaces.find((w) => w.id === currentId) ?? null;
    return {
      loading: isActuallyLoading,
      session,
      user: session?.user ?? null,
      profile,
      workspaces,
      workspace,
      role,
      setWorkspace,
      refresh,
      signOut,
      createWorkspace,
    };
  }, [isActuallyLoading, session, profile, workspaces, currentId, role, setWorkspace, refresh, signOut, createWorkspace]);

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
