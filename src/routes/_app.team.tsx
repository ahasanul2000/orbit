import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/team")({
  head: () => ({ meta: [{ title: "Users — Orbit Chatbot" }] }),
  component: () => <Navigate to="/users" replace />,
});
