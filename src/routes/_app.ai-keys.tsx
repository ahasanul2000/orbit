// [BYOK · Ahasanul] AI keys page. The route file only wires the URL; the
// module lives in src/features/byok.
import { createFileRoute } from "@tanstack/react-router";

import { AiKeysPage } from "@/features/byok/components/ai-keys-page";

export const Route = createFileRoute("/_app/ai-keys")({
  head: () => ({ meta: [{ title: "My API keys — Orbit Chatbot" }] }),
  component: AiKeysPage,
});
