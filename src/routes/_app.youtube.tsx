import { createFileRoute } from "@tanstack/react-router";
import { YouTubeAutomationPage } from "@/features/youtube/components/youtube-page";

export const Route = createFileRoute("/_app/youtube")({
  head: () => ({ meta: [{ title: "YouTube Automation — Orbit Chatbot" }] }),
  component: YouTubeAutomationPage,
});

