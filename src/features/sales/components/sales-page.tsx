// [SALES · Ahasanul] The Shop page (sidebar → Shop, /sales): Overview (the
// sales numbers and charts), Products (every product sold), Customers (one
// per phone number, with the Pages and ways they ordered through) and Shops
// (each Facebook Page's public shop and its numbers). One filter (days, one
// Page, where the orders came from) is shared by the first three, so a Page's
// shop can be seen on its own everywhere. A click on a product or a customer
// shows their orders in a side panel. A helper with the Orders permission sees
// only their Pages' orders. Orders themselves are managed on the Orders page.
import { useState } from "react";
import { LayoutDashboard, Package, Store, Users, type LucideIcon } from "lucide-react";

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

/** Each tab's name, icon and colour when picked (easy to read and to tell apart). */
const TABS: { value: Tab; label: string; icon: LucideIcon; active: string; iconColor: string }[] = [
  {
    value: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    active: "data-[state=active]:bg-blue-600 data-[state=active]:text-white",
    iconColor: "text-blue-600",
  },
  {
    value: "products",
    label: "Products",
    icon: Package,
    active: "data-[state=active]:bg-orange-500 data-[state=active]:text-white",
    iconColor: "text-orange-500",
  },
  {
    value: "customers",
    label: "Customers",
    icon: Users,
    active: "data-[state=active]:bg-violet-600 data-[state=active]:text-white",
    iconColor: "text-violet-600",
  },
  {
    value: "shops",
    label: "Shops",
    icon: Store,
    active: "data-[state=active]:bg-emerald-600 data-[state=active]:text-white",
    iconColor: "text-emerald-600",
  },
];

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
        <TabsList className="h-auto flex-wrap gap-1 border bg-card p-1 shadow-sm">
          {TABS.map(({ value, label, icon: Icon, active, iconColor }) => (
            <TabsTrigger
              key={value}
              value={value}
              className={`group gap-1.5 rounded-md px-4 py-2 text-sm font-semibold text-foreground/80 transition-colors hover:bg-muted hover:text-foreground data-[state=active]:shadow-md ${active}`}
            >
              <Icon className={`h-4 w-4 ${iconColor} group-data-[state=active]:text-white`} />
              {label}
            </TabsTrigger>
          ))}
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
