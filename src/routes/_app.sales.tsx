// [SHOP · Ahasanul] Sales page: each Facebook Page's public shop. The route
// file only wires the URL; the feature lives in src/features/shop.
import { createFileRoute } from "@tanstack/react-router";

import { SalesPage } from "@/features/shop/components/sales-page";

export const Route = createFileRoute("/_app/sales")({
  head: () => ({ meta: [{ title: "Sales — Orbit Chatbot" }] }),
  component: SalesPage,
});
