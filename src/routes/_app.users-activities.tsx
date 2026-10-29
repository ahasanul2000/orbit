import { createFileRoute } from "@tanstack/react-router";
import { UsersActivitiesPage } from "@/features/users/components/users-activities-page";

export const Route = createFileRoute("/_app/users-activities")({
  head: () => ({ meta: [{ title: "Users Activities — Orbit Chatbot" }] }),
  component: UsersActivitiesPage,
});

