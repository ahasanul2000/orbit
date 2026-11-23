// [ORDERS · Ahasanul] The order form: Create order (from a chat in the inbox,
// or on the Orders page) and Edit. Items come from Inventory with their price;
// a custom item can be typed in too.
import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
// [SALES · Ahasanul] The typed phone number's other orders.
import { CustomerRecordLine } from "@/features/sales/components/customer-record";
import { useCustomerByPhone } from "@/features/sales/hooks";

import {
  useCreateOrder,
  useEditOrder,
  useOrderDraft,
  useOrderProducts,
  type OrderFormValues,
} from "../hooks";
import {
  formatMoney,
  itemsTotal,
  LANGUAGE_LABEL,
  MAX_ITEMS,
  ORDER_LANGUAGES,
  type Order,
  type OrderItem,
  type OrderLanguage,
} from "../types";

const EMPTY: OrderFormValues = {
  customer_name: "",
  phone: "",
  address: "",
  notes: "",
  items: [],
  delivery_charge: 0,
  language: "bn",
  notify_customer: true,
};

function fromOrder(o: Order): OrderFormValues {
  return {
    customer_name: o.customer_name ?? "",
    phone: o.phone ?? "",
    address: o.address ?? "",
    notes: o.notes ?? "",
    items: o.items,
    delivery_charge: o.delivery_charge,
    language: o.language,
    notify_customer: o.notify_customer,
  };
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Create order from this chat (customer and page filled in). */
  conversationId?: string | null;
  /** Edit this order instead of creating one. */
  order?: Order | null;
  onCreated?: (order: Order) => void;
};

export function OrderFormDialog({
  open,
  onOpenChange,
  conversationId = null,
  order,
  onCreated,
}: Props) {
  const editing = !!order;
  const draft = useOrderDraft(open && !editing ? conversationId : null);
  const products = useOrderProducts(open);
  const create = useCreateOrder();
  const edit = useEditOrder();
  const [v, setV] = useState<OrderFormValues>(EMPTY);
  const customer = useCustomerByPhone(open && !editing ? v.phone : "");

  // Start fresh each time it opens: the order's values, or the chat's customer.
  useEffect(() => {
    if (!open) return;
    setV(order ? fromOrder(order) : EMPTY);
  }, [open, order]);
  useEffect(() => {
    if (!open || editing || !draft.data) return;
    setV((cur) => ({
      ...cur,
      customer_name: cur.customer_name || draft.data.customer_name,
      phone: cur.phone || draft.data.phone,
    }));
  }, [open, editing, draft.data]);

  const set = <K extends keyof OrderFormValues>(k: K, value: OrderFormValues[K]) =>
    setV((cur) => ({ ...cur, [k]: value }));
  const setItem = (i: number, patch: Partial<OrderItem>) =>
    set(
      "items",
      v.items.map((it, j) => (j === i ? { ...it, ...patch } : it)),
    );
  const addProduct = (id: string) => {
    const p = products.data?.find((x) => x.id === id);
    if (!p) return;
    const at = v.items.findIndex((it) => it.catalog_item_id === p.id);
    if (at >= 0) return setItem(at, { qty: v.items[at].qty + 1 });
    set("items", [...v.items, { catalog_item_id: p.id, name: p.name, price: p.price, qty: 1 }]);
  };
  const addCustom = () =>
    set("items", [...v.items, { catalog_item_id: null, name: "", price: 0, qty: 1 }]);

  const subtotal = itemsTotal(v.items);
  const total = subtotal + (v.delivery_charge || 0);
  const busy = create.isPending || edit.isPending;
  const fromChat = !editing && !!conversationId;

  const save = () => {
    const items = v.items.filter((it) => it.name.trim());
    if (items.length === 0) return toast.error("Add at least one item.");
    const values = { ...v, items, delivery_charge: v.delivery_charge || 0 };
    if (order) {
      edit.mutate(
        { orderId: order.id, ...values },
        {
          onSuccess: () => {
            toast.success(`Order #${order.order_number} saved`);
            onOpenChange(false);
          },
          onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the order."),
        },
      );
      return;
    }
    create.mutate(
      { conversation_id: conversationId, ...values },
      {
        onSuccess: (created) => {
          toast.success(`Order #${created.order_number} created`);
          onOpenChange(false);
          onCreated?.(created);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create the order."),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{order ? `Edit order #${order.order_number}` : "Create order"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Changing the details doesn't message the customer."
              : fromChat
                ? `From ${draft.data?.channel_name ?? "this chat"}. The customer gets the "Confirmed" message in this chat.`
                : "An order not linked to a chat: the customer isn't messaged."}
          </DialogDescription>
        </DialogHeader>

        {fromChat && draft.isError && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {draft.error instanceof Error ? draft.error.message : "Couldn't load this chat."}
          </p>
        )}

        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="order-name">Customer name</Label>
              <Input
                id="order-name"
                value={v.customer_name}
                maxLength={200}
                onChange={(e) => set("customer_name", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="order-phone">Phone</Label>
              <Input
                id="order-phone"
                value={v.phone}
                maxLength={40}
                inputMode="tel"
                onChange={(e) => set("phone", e.target.value)}
              />
            </div>
          </div>
          {!editing && <CustomerRecordLine record={customer.data} />}
          <div className="grid gap-1.5">
            <Label htmlFor="order-address">Delivery address</Label>
            <Textarea
              id="order-address"
              rows={2}
              value={v.address}
              maxLength={1000}
              onChange={(e) => set("address", e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Items</Label>
              <div className="flex flex-wrap gap-2">
                <Select value="" onValueChange={addProduct} disabled={v.items.length >= MAX_ITEMS}>
                  <SelectTrigger className="h-8 w-56 text-xs">
                    <SelectValue
                      placeholder={
                        products.isLoading
                          ? "Loading products…"
                          : products.data?.length
                            ? "Add from Inventory"
                            : "No products in Inventory"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {products.data?.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} — ৳{formatMoney(p.price)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 text-xs"
                  onClick={addCustom}
                  disabled={v.items.length >= MAX_ITEMS}
                >
                  <Plus className="h-3.5 w-3.5" /> Custom item
                </Button>
              </div>
            </div>
            {v.items.length === 0 ? (
              <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                No items yet.
              </p>
            ) : (
              <div className="grid gap-2">
                {v.items.map((it, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[1fr_5.5rem_4.5rem_2rem] items-center gap-2"
                  >
                    <Input
                      aria-label="Item"
                      placeholder="Item name"
                      value={it.name}
                      maxLength={200}
                      readOnly={!!it.catalog_item_id}
                      className={it.catalog_item_id ? "bg-muted/50" : undefined}
                      onChange={(e) => setItem(i, { name: e.target.value })}
                    />
                    <Input
                      aria-label="Price"
                      type="number"
                      min={0}
                      value={it.price}
                      onChange={(e) =>
                        setItem(i, { price: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                    <Input
                      aria-label="Quantity"
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) =>
                        setItem(i, { qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      aria-label="Remove item"
                      onClick={() =>
                        set(
                          "items",
                          v.items.filter((_, j) => j !== i),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <p className="text-right text-xs text-muted-foreground">Price (৳) · Qty</p>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="order-delivery">Delivery charge (৳)</Label>
              <Input
                id="order-delivery"
                type="number"
                min={0}
                value={v.delivery_charge}
                onChange={(e) => set("delivery_charge", Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Items</span>
                <span>৳{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Delivery</span>
                <span>৳{formatMoney(v.delivery_charge || 0)}</span>
              </div>
              <div className="mt-1 flex justify-between font-semibold">
                <span>Total</span>
                <span>৳{formatMoney(total)}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="order-notes">Internal note</Label>
            <Textarea
              id="order-notes"
              rows={2}
              value={v.notes}
              maxLength={2000}
              placeholder="Only your team sees this"
              onChange={(e) => set("notes", e.target.value)}
            />
          </div>

          <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>Message language</Label>
              <RadioGroup
                className="flex gap-4"
                value={v.language}
                onValueChange={(lang) => set("language", lang as OrderLanguage)}
              >
                {ORDER_LANGUAGES.map((lang) => (
                  <label key={lang} className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value={lang} /> {LANGUAGE_LABEL[lang]}
                  </label>
                ))}
              </RadioGroup>
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>
                Message the customer
                <span className="block text-xs text-muted-foreground">
                  On each status change. Turn off if they don't want messages.
                </span>
              </span>
              <Switch
                checked={v.notify_customer}
                onCheckedChange={(on) => set("notify_customer", on)}
              />
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy || (fromChat && draft.isError)} className="gap-1.5">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? "Save" : "Create order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
