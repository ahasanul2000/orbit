// [CHECKOUT · Ahasanul] The customer's order form, opened from the "Order Now"
// button in Messenger. Public (no login), small and phone-first, since it runs
// in Messenger's in-app browser.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Minus, Plus, ShoppingBag, Store, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/features/orders/types";

import { getCheckoutFn, placeCheckoutOrderFn } from "../checkout.functions";
import {
  CHECKOUT_TEXT,
  MAX_QTY,
  isEmail,
  normalizeBdPhone,
  type CheckoutResult,
  type CheckoutView,
} from "../types";

type Line = { productId: string; qty: number };

export function CheckoutPage({ token }: { token: string }) {
  const load = useServerFn(getCheckoutFn);
  const view = useQuery({
    queryKey: ["checkout", token],
    queryFn: () => load({ data: { token } }),
    retry: false,
  });

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-6 text-foreground">
      <div className="mx-auto max-w-md">
        {view.isPending ? (
          <div className="grid place-items-center py-24 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : view.isError || !view.data ? (
          <Notice text={CHECKOUT_TEXT.bn.invalid} />
        ) : view.data.ok ? (
          <OrderForm token={token} view={view.data} />
        ) : (
          <Notice text={CHECKOUT_TEXT[view.data.language][view.data.problem]} />
        )}
      </div>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return <div className="rounded-2xl border bg-card p-6 text-center text-sm shadow-sm">{text}</div>;
}

function OrderForm({ token, view }: { token: string; view: Extract<CheckoutView, { ok: true }> }) {
  const t = CHECKOUT_TEXT[view.language];
  const [name, setName] = useState(view.customerName);
  const [phone, setPhone] = useState(view.phone);
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState(view.email);
  const [lines, setLines] = useState<Line[]>([
    {
      productId: view.productId ?? (view.products.length === 1 ? view.products[0].id : ""),
      qty: 1,
    },
  ]);
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState<CheckoutResult | null>(null);

  const place = useServerFn(placeCheckoutOrderFn);
  const submit = useMutation({
    mutationFn: () =>
      place({
        data: {
          token,
          customer_name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          email: email.trim(),
          items: lines.map((l) => ({ catalog_item_id: l.productId, qty: l.qty })),
        },
      }),
    onSuccess: setResult,
  });

  if (result?.ok)
    return <Done orderNumber={result.orderNumber} total={result.total} lang={view.language} />;
  if (result && !result.ok) return <Notice text={CHECKOUT_TEXT[result.language][result.problem]} />;
  if (view.products.length === 0) return <Notice text={t.noProducts} />;

  const priceOf = (id: string) => view.products.find((p) => p.id === id)?.price ?? 0;
  const total = lines.reduce((sum, l) => sum + priceOf(l.productId) * l.qty, 0);
  const errors = {
    name: !name.trim() ? t.required : null,
    phone: !normalizeBdPhone(phone) ? t.phoneBad : null,
    address: address.trim().length < 5 ? t.required : null,
    email: email.trim() && !isEmail(email.trim()) ? t.emailBad : null,
    items: lines.some((l) => !l.productId) ? t.pick : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const used = new Set(lines.map((l) => l.productId));

  return (
    <form
      className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (valid && !submit.isPending) submit.mutate();
      }}
      noValidate
    >
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
          <ShoppingBag className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold leading-tight">{t.title}</h1>
          {view.businessName && (
            <p className="truncate text-sm text-muted-foreground">{view.businessName}</p>
          )}
        </div>
        {/* [SHOP · Ahasanul] The Page's whole shop, when it's on. */}
        {view.shopSlug && (
          <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" asChild>
            <a href={`/shop/${view.shopSlug}`}>
              <Store className="h-4 w-4" /> Visit our shop
            </a>
          </Button>
        )}
      </div>

      <div className="space-y-3">
        {lines.map((line, i) => (
          <div key={i} className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center justify-between">
              <Label htmlFor={`product-${i}`}>{t.product}</Label>
              {lines.length > 1 && (
                <button
                  type="button"
                  className="text-muted-foreground"
                  aria-label="Remove"
                  onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <select
              id={`product-${i}`}
              className="h-11 w-full rounded-md border bg-background px-3 text-base"
              value={line.productId}
              onChange={(e) => setLine(i, { productId: e.target.value })}
            >
              <option value="">{t.pick}</option>
              {view.products
                .filter((p) => p.id === line.productId || !used.has(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ৳{formatMoney(p.price)}
                  </option>
                ))}
            </select>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t.qty}</span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-9 w-9"
                  disabled={line.qty <= 1}
                  onClick={() => setLine(i, { qty: line.qty - 1 })}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-8 text-center font-medium tabular-nums">{line.qty}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-9 w-9"
                  disabled={line.qty >= MAX_QTY}
                  onClick={() => setLine(i, { qty: line.qty + 1 })}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        {tried && errors.items && <p className="text-xs text-destructive">{errors.items}</p>}
        {lines.length < view.products.length && (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary"
            onClick={() => setLines((ls) => [...ls, { productId: "", qty: 1 }])}
          >
            <Plus className="h-4 w-4" /> {t.addProduct}
          </button>
        )}
      </div>

      <Field label={t.name} error={tried ? errors.name : null}>
        <Input
          className="h-11 text-base"
          value={name}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={t.phone} error={tried ? errors.phone : null}>
        <Input
          className="h-11 text-base"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={t.phoneHint}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </Field>
      <Field label={t.address} error={tried ? errors.address : null}>
        <Textarea
          className="min-h-24 text-base"
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </Field>
      <Field label={t.email} error={tried ? errors.email : null}>
        <Input
          className="h-11 text-base"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>

      <div className="space-y-1 border-t pt-4">
        <div className="flex items-center justify-between text-base font-semibold">
          <span>{t.total}</span>
          <span className="tabular-nums">৳{formatMoney(total)}</span>
        </div>
        <p className="text-xs text-muted-foreground">{t.deliveryNote}</p>
      </div>

      {submit.isError && <p className="text-sm text-destructive">{t.error}</p>}
      <Button type="submit" className="h-12 w-full text-base" disabled={submit.isPending}>
        {submit.isPending ? t.sending : t.submit}
      </Button>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Messenger's own close if the page runs inside it, else the browser's. */
function closePage() {
  const ext = (
    window as {
      MessengerExtensions?: { requestCloseBrowser?: (ok: () => void, fail: () => void) => void };
    }
  ).MessengerExtensions;
  if (ext?.requestCloseBrowser)
    ext.requestCloseBrowser(
      () => {},
      () => window.close(),
    );
  else window.close();
}

function Done({
  orderNumber,
  total,
  lang,
}: {
  orderNumber: string;
  total: number;
  lang: "bn" | "en";
}) {
  const t = CHECKOUT_TEXT[lang];
  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 text-center shadow-sm">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
      <h1 className="text-lg font-semibold">{t.done}</h1>
      <p className="text-sm">
        {t.orderNo}: <span className="font-semibold">#{orderNumber}</span> · ৳{formatMoney(total)}
      </p>
      <p className="text-sm text-muted-foreground">{t.doneHint}</p>
      <Button className="h-11 w-full" variant="outline" onClick={closePage}>
        {t.close}
      </Button>
    </div>
  );
}
