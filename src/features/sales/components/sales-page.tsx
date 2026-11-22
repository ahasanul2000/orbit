// [SALES · Ahasanul] The Sales page (sidebar): Overview (the sales numbers),
// Products (every product sold), Customers (one per phone number) and Shops
// (each Facebook Page's public shop). One filter (days, one Page, where the
// orders came from) is shared by the first three, so a Page's shop can be seen
// on its own everywhere. A helper with the Orders permission sees only their
// Pages' orders.
import { useState } from "react";

import { PageShell } from "@/components/orbit/page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShopsPanel } from "@/features/shop/components/shops-panel";

import { useFilterLabel, useSalesFilter } from "../filter-state";
import { CustomersPanel } from "./customers-panel";
import { OverviewPanel } from "./overview-panel";
import { ProductsPanel } from "./products-panel";
import { SalesFilterBar } from "./sales-filters";

type Tab = "overview" | "products" | "customers" | "shops";

export function SalesPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const state = useSalesFilter();
  const label = useFilterLabel(state);

  return (
    <PageShell
      title="Sales"
      description="How much each shop sold, which products, who your customers are, and each Facebook Page's shop."
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="shops">Shops</TabsTrigger>
        </TabsList>
        {tab !== "shops" && (
          <div className="mt-4">
            <SalesFilterBar state={state} />
          </div>
        )}
        <TabsContent value="overview" className="mt-4">
          <OverviewPanel state={state} onAllProducts={() => setTab("products")} />
        </TabsContent>
        <TabsContent value="products" className="mt-4">
          <ProductsPanel filter={state.filter} label={label} />
        </TabsContent>
        <TabsContent value="customers" className="mt-4">
          <CustomersPanel filter={state.filter} label={label} />
        </TabsContent>
        <TabsContent value="shops" className="mt-4">
          <ShopsPanel />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
