// [SALES · Ahasanul] The Sales page (sidebar): Overview (the sales numbers),
// Orders (every order, with its full details), Products (every product sold),
// Customers (one per phone number) and Shops (each Facebook Page's public
// shop). One filter (days, one Page, where the orders came from) is shared by
// the first four, so a Page's shop can be seen on its own everywhere. A click
// on a product or a customer shows their orders. A helper with the Orders
// permission sees only their Pages' orders.
import { useState } from "react";

import { PageShell } from "@/components/orbit/page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShopsPanel } from "@/features/shop/components/shops-panel";

import { useFilterLabel, useSalesFilter } from "../filter-state";
import type { OrdersFocus } from "../types";
import { CustomersPanel } from "./customers-panel";
import { OrdersPanel } from "./orders-panel";
import { OverviewPanel } from "./overview-panel";
import { ProductsPanel } from "./products-panel";
import { SalesFilterBar } from "./sales-filters";

type Tab = "overview" | "orders" | "products" | "customers" | "shops";

export function SalesPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [focus, setFocus] = useState<OrdersFocus | null>(null);
  const state = useSalesFilter();
  const label = useFilterLabel(state);
  const showOrders = (f: OrdersFocus) => {
    setFocus(f);
    setTab("orders");
  };

  return (
    <PageShell
      title="Sales"
      description="How much each shop sold, every order and product, who your customers are, and each Facebook Page's shop."
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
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
        <TabsContent value="orders" className="mt-4">
          <OrdersPanel
            filter={state.filter}
            label={label}
            focus={focus}
            onClearFocus={() => setFocus(null)}
          />
        </TabsContent>
        <TabsContent value="products" className="mt-4">
          <ProductsPanel
            filter={state.filter}
            label={label}
            onOpen={(p) => showOrders({ kind: "product", key: p.key, label: p.name })}
          />
        </TabsContent>
        <TabsContent value="customers" className="mt-4">
          <CustomersPanel
            filter={state.filter}
            label={label}
            onOpen={(c) =>
              showOrders({ kind: "customer", phone: c.phone, label: c.name || c.phone })
            }
          />
        </TabsContent>
        <TabsContent value="shops" className="mt-4">
          <ShopsPanel />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
