// [SALES · Ahasanul] The Shop page (sidebar → Shop, /sales): Overview (the
// sales numbers and charts), Products (every product sold), Customers (one
// per phone number, with the Pages and ways they ordered through) and Shops
// (each Facebook Page's public shop and its numbers). One filter (days, one
// Page, where the orders came from) is shared by the first three, so a Page's
// shop can be seen on its own everywhere. A click on a product or a customer
// shows their orders in a side panel. A helper with the Orders permission sees
// only their Pages' orders. Orders themselves are managed on the Orders page.
import { useState } from "react";

import { PageShell } from "@/components/orbit/page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShopsPanel } from "@/features/shop/components/shops-panel";

import { useFilterLabel, useSalesFilter } from "../filter-state";
import type { OrdersFocus } from "../types";
import { CustomersPanel } from "./customers-panel";
import { OrdersSheet } from "./orders-sheet";
import { OverviewPanel } from "./overview-panel";
import { ProductsPanel } from "./products-panel";
import { SalesFilterBar } from "./sales-filters";

type Tab = "overview" | "products" | "customers" | "shops";

export function SalesPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [focus, setFocus] = useState<OrdersFocus | null>(null);
  const state = useSalesFilter();
  const label = useFilterLabel(state);

  return (
    <PageShell
      title="Shop"
      description="How much each shop sold, every product, who your customers are and where they ordered from, and each Facebook Page's shop."
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="shops">Shops</TabsTrigger>
        </TabsList>
        {tab !== "shops" && (
          <div className="mt-3">
            <SalesFilterBar state={state} />
          </div>
        )}
        <TabsContent value="overview" className="mt-3">
          <OverviewPanel state={state} onAllProducts={() => setTab("products")} />
        </TabsContent>
        <TabsContent value="products" className="mt-3">
          <ProductsPanel
            filter={state.filter}
            label={label}
            onOpen={(p) => setFocus({ kind: "product", key: p.key, label: p.name })}
          />
        </TabsContent>
        <TabsContent value="customers" className="mt-3">
          <CustomersPanel
            filter={state.filter}
            label={label}
            onOpen={(c) => setFocus({ kind: "customer", phone: c.phone, label: c.name || c.phone })}
          />
        </TabsContent>
        <TabsContent value="shops" className="mt-3">
          <ShopsPanel
            onSeeNumbers={(id) => {
              state.setPreset("month30");
              state.setPage(id);
              state.setSource("all");
              setTab("overview");
            }}
          />
        </TabsContent>
      </Tabs>

      <OrdersSheet
        filter={state.filter}
        label={label}
        focus={focus}
        onClose={() => setFocus(null)}
      />
    </PageShell>
  );
}
