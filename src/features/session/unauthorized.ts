// [SESSION-EXPIRY · Ahasanul] When a server call answers "Unauthorized: Invalid
// token", renew the login once and reload the data; if it can't be renewed the
// user is signed out and sent to log in (see orbit.auth.keepSessionFresh).
import type { QueryClient } from "@tanstack/react-query";

import { orbit } from "@/integrations/orbit/client";

const PATTERN = /Unauthorized: (Invalid token|Bearer token required)/;

/** Retry at most this often, so a refused renewal can't loop. */
const COOLDOWN_MS = 30_000;
let lastTry = 0;

export function isUnauthorized(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return PATTERN.test(message);
}

export function onUnauthorized(queryClient: QueryClient, error: unknown): void {
  if (typeof window === "undefined" || !isUnauthorized(error)) return;
  if (Date.now() - lastTry < COOLDOWN_MS) return;
  lastTry = Date.now();
  void orbit.auth.keepSessionFresh(true).then((ok) => {
    if (ok) void queryClient.invalidateQueries();
  });
}
