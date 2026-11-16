// [CHECKOUT · Ahasanul] "Order button" in the inbox's chat header (Messenger
// chats). Sends the customer the Order Now / Cancel message, for one product
// or letting them choose on the form.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOrderProducts } from "@/features/orders/hooks";
import { formatMoney } from "@/features/orders/types";
import { useOrbit, useWorkspaceId } from "@/lib/orbit-context";

import { sendOrderButtonFn } from "../checkout.functions";
import { CHECKOUT_LINK_HOURS } from "../types";

const ANY = "any";

export function SendOrderButton({
  conversationId,
  channel,
}: {
  conversationId: string;
  channel: string | null | undefined;
}) {
  const { isOwner, canAccess } = useOrbit();
  const workspaceId = useWorkspaceId();
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState(ANY);
  const products = useOrderProducts(open);
  const send = useServerFn(sendOrderButtonFn);
  const mutation = useMutation({
    mutationFn: () =>
      send({
        data: {
          workspaceId: workspaceId!,
          conversationId,
          productId: productId === ANY ? null : productId,
        },
      }),
    onSuccess: (r) => {
      if (r.sent) {
        toast.success("Order button sent");
        setOpen(false);
      } else {
        toast.error("Not sent", { description: r.reason });
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't send"),
  });

  if (channel !== "messenger" || (!isOwner && !canAccess("orders"))) return null;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="h-8 gap-1.5 text-xs"
        onClick={() => setOpen(true)}
      >
        <Send className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Order button</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send order button</DialogTitle>
            <DialogDescription>
              The customer gets "Order Now" and "Cancel" buttons. Order Now opens a short form
              (name, phone, address); the order then shows on the Orders page. The link works for{" "}
              {CHECKOUT_LINK_HOURS} hours and for one order.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Product</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>Let the customer choose</SelectItem>
                {(products.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} · ৳{formatMoney(p.price)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {products.data?.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No active products in Inventory yet; the customer won't have anything to choose.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || !workspaceId}>
              {mutation.isPending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
