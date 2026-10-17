// [COMMON-REPLIES · Ahasanul] Common replies page. The route file only wires
// the URL; the feature lives in src/features/common-replies.
import { createFileRoute } from "@tanstack/react-router";

import { CommonRepliesPage } from "@/features/common-replies/components/common-replies-page";

export const Route = createFileRoute("/_app/common-replies")({
  head: () => ({ meta: [{ title: "Common replies — Orbit Chatbot" }] }),
  component: CommonRepliesPage,
});
