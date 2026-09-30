// [AI-POSTS · Ahasanul] AI Posts page. The route file only wires the URL; the
// feature lives in src/features/ai-posts.
import { createFileRoute } from "@tanstack/react-router";

import { PostsPage } from "@/features/ai-posts/components/posts-page";

export const Route = createFileRoute("/_app/posts")({
  head: () => ({ meta: [{ title: "AI Posts — Orbit Chatbot" }] }),
  component: PostsPage,
});
