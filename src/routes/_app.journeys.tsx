import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/journeys")({
  beforeLoad: () => {
    throw redirect({ to: "/emails" });
  },
});
