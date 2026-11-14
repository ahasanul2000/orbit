// [ORDERS · Ahasanul] Orders page. The route file only wires the URL; the
// feature lives in src/features/orders.
import { createFileRoute } from "@tanstack/react-router";

import { OrdersPage } from "@/features/orders/components/orders-page";

export const Route = createFileRoute("/_app/orders")({
  head: () => ({ meta: [{ title: "Orders — Orbit Chatbot" }] }),
  component: OrdersPage,
});
