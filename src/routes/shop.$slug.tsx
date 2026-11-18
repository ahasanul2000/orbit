// [SHOP · Ahasanul] Public shop for one Facebook Page: its Inventory products
// and a Cash on Delivery order form.
import { createFileRoute } from "@tanstack/react-router";

import { ShopPage } from "@/features/shop/components/shop-page";

export const Route = createFileRoute("/shop/$slug")({
  head: () => ({
    meta: [{ title: "Shop — Orbit Chatbot" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: ShopRoute,
});

function ShopRoute() {
  const { slug } = Route.useParams();
  return <ShopPage slug={slug} />;
}
