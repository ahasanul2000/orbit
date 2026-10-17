// [ACCOUNTING · Ahasanul] Workspace Accounting page. The route file only wires
// the URL; the module lives in src/features/accounting.
import { createFileRoute } from "@tanstack/react-router";

import { UserAccountingPage } from "@/features/accounting/components/user-accounting-page";

export const Route = createFileRoute("/_app/accounting")({
  head: () => ({ meta: [{ title: "Accounting — Orbit Chatbot" }] }),
  component: UserAccountingPage,
});
