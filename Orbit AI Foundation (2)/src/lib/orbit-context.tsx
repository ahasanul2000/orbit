import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  plan: "free" | "starter" | "pro" | "enterprise";
  logo_url: string | null;
  owner_id: string;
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
  const qc = useQueryClient();

  const loadForUser = useCallback(async (uid: string) => {
    const [{ data: p }, { data: mems }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase
        .from("workspace_members")
        .select("role, workspace:workspaces(*)")
        .eq("user_id", uid),
    ]);
    setProfile(p as Profile | null);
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
  }, []);

  const refresh = useCallback(async () => {
    if (session?.user) await loadForUser(session.user.id);
  }, [session, loadForUser]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        loadForUser(data.session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSession(s);
      if (event === "SIGNED_OUT") {
        setProfile(null);
        setWorkspaces([]);
        setCurrentId(null);
        setRole(null);
        qc.clear();
      } else if (s?.user) {
        loadForUser(s.user.id);
        qc.invalidateQueries();
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadForUser, qc]);

  const setWorkspace = useCallback(
    (id: string) => {
      if (typeof window !== "undefined") localStorage.setItem(WS_KEY, id);
      setCurrentId(id);
      qc.invalidateQueries();
    },
    [qc],
  );

  const signOut = useCallback(async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
  }, [qc]);

  const value = useMemo<Ctx>(() => {
    const workspace = workspaces.find((w) => w.id === currentId) ?? null;
    return {
      loading,
      session,
      user: session?.user ?? null,
      profile,
      workspaces,
      workspace,
      role,
      setWorkspace,
      refresh,
      signOut,
    };
  }, [loading, session, profile, workspaces, currentId, role, setWorkspace, refresh, signOut]);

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
