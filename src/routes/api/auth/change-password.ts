import { createFileRoute } from "@tanstack/react-router";
import { changePassword, getUserFromSessionToken } from "@/lib/auth.server";

export const Route = createFileRoute("/api/auth/change-password")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const authHeader = request.headers.get("authorization");
          if (!authHeader?.startsWith("Bearer ")) {
            return new Response(JSON.stringify({ error: "Unauthorized: Session required" }), {
              status: 401,
              headers: { "Content-Type": "application/json" },
            });
          }

          const token = authHeader.slice(7);
          const user = await getUserFromSessionToken(token);
          if (!user) {
            return new Response(
              JSON.stringify({ error: "Unauthorized: Invalid or expired session" }),
              {
                status: 401,
                headers: { "Content-Type": "application/json" },
              },
            );
          }

          const body = await request.json();
          const { currentPassword, newPassword } = body || {};

          if (!currentPassword) {
            return new Response(JSON.stringify({ error: "Current password is required" }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }

          if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
            return new Response(
              JSON.stringify({ error: "New password must be at least 8 characters long" }),
              {
                status: 400,
                headers: { "Content-Type": "application/json" },
              },
            );
          }

          const result = await changePassword({
            userId: user.id,
            currentPassword,
            newPassword,
          });

          if (!result.success) {
            return new Response(JSON.stringify({ error: result.error }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }

          return new Response(
            JSON.stringify({ success: true, message: "Password updated successfully" }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Server error";
          return new Response(JSON.stringify({ error: msg }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
