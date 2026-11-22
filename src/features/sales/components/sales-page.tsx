// [SALES · Ahasanul] The Sales page (sidebar): Overview (the sales numbers),
// Customers (one per phone number) and Shops (each Facebook Page's public
// shop). A helper with the Orders permission sees only their Pages' orders.
import { PageShell } from "@/components/orbit/page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShopsPanel } from "@/features/shop/components/shops-panel";

import { CustomersPanel } from "./customers-panel";
import { OverviewPanel } from "./overview-panel";

export function SalesPage() {
  return (
    <PageShell
      title="Sales"
      description="How much you sold, who your customers are, and each Facebook Page's shop."
    >
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="shops">Shops</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4">
          <OverviewPanel />
        </TabsContent>
        <TabsContent value="customers" className="mt-4">
          <CustomersPanel />
        </TabsContent>
        <TabsContent value="shops" className="mt-4">
          <ShopsPanel />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
