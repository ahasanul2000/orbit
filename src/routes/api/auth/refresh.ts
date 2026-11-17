// [SESSION-EXPIRY · Ahasanul] Swap the browser's login token for a fresh
// 30-day one (see renewSession). 401 means the user has to log in again.
import { createFileRoute } from "@tanstack/react-router";

import { renewSession } from "@/lib/auth.server";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/auth/refresh")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ")) return json({ session: null }, 401);
        try {
          const session = await renewSession(auth.slice(7));
          return session ? json({ session }, 200) : json({ session: null }, 401);
        } catch (err) {
          console.error("[auth/refresh]", err);
          return json({ session: null }, 500);
        }
      },
    },
  },
});
