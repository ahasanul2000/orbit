// [CHECKOUT · Ahasanul] Public order form opened from Messenger's "Order Now" button.
import { createFileRoute } from "@tanstack/react-router";

import { CheckoutPage } from "@/features/checkout/components/checkout-page";

export const Route = createFileRoute("/checkout/$token")({
  head: () => ({
    meta: [{ title: "Order — Orbit Chatbot" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: CheckoutRoute,
});

function CheckoutRoute() {
  const { token } = Route.useParams();
  return <CheckoutPage token={token} />;
}
