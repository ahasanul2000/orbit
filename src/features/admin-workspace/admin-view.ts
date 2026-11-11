// [ADMIN-WORKSPACE · Ahasanul] Which account the Super Admin is inside, kept
// for this browser tab only (sessionStorage): a refresh stays inside, a new tab,
// Exit or signing out leaves.
import { useSyncExternalStore } from "react";

const KEY = "orbit:admin-view";
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function write(id: string | null) {
  try {
    if (id) sessionStorage.setItem(KEY, id);
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage blocked: entering just doesn't stick
  }
  listeners.forEach((l) => l());
}

export const enterAdminView = (workspaceId: string) => write(workspaceId);
export const exitAdminView = () => write(null);

/** The workspace id the Super Admin is inside, or null. */
export function useAdminViewId(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => null,
  );
}
