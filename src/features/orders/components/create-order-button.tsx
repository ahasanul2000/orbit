// [ORDERS · Ahasanul] "Create order" in the inbox's chat header. Shown to the
// owner and to helpers with the Orders permission; opens the order form with
// this chat's customer and page.
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useOrbit } from "@/lib/orbit-context";

import { OrderFormDialog } from "./order-form-dialog";

export function CreateOrderButton({ conversationId }: { conversationId: string }) {
  const { isOwner, canAccess } = useOrbit();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!isOwner && !canAccess("orders")) return null;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="h-8 gap-1.5 text-xs"
        onClick={() => setOpen(true)}
      >
        <ShoppingBag className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Create order</span>
      </Button>
      <OrderFormDialog
        open={open}
        onOpenChange={setOpen}
        conversationId={conversationId}
        onCreated={() => void navigate({ to: "/orders" })}
      />
    </>
  );
}
