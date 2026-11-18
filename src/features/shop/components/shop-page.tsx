// [SHOP · Ahasanul] The public shop: one Facebook Page's products from
// Inventory, a cart, and a Cash on Delivery order form. Phone-first, since
// customers mostly open it from Facebook or Messenger.
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { normalizeBdPhone } from "@/features/checkout/types";
import { formatMoney, type OrderLanguage } from "@/features/orders/types";

import { getShopFn, placeShopOrderFn } from "../shop.functions";
import {
  LOW_STOCK,
  SHOP_MAX_LINES,
  SHOP_MAX_QTY,
  SHOP_TEXT,
  type ShopProduct,
  type ShopResult,
  type ShopView,
} from "../types";

type Ready = Extract<ShopView, { ok: true }>;
type Cart = Record<string, number>;

export function ShopPage({ slug }: { slug: string }) {
  const [lang, setLang] = useState<OrderLanguage>("bn");
  const load = useServerFn(getShopFn);
  const view = useQuery({
    queryKey: ["shop", slug],
    queryFn: () => load({ data: { slug } }),
    retry: false,
  });

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      {view.isPending ? (
        <div className="grid place-items-center py-32 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : view.isError || !view.data ? (
        <Notice text={SHOP_TEXT[lang].error} />
      ) : view.data.ok ? (
        <Shop
          slug={slug}
          view={view.data}
          lang={lang}
          setLang={setLang}
          reload={() => void view.refetch()}
        />
      ) : (
        <Notice text={SHOP_TEXT[lang][view.data.problem]} />
      )}
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-2xl border bg-card p-6 text-center text-sm shadow-sm">{text}</div>
    </div>
  );
}

function Shop({
  slug,
  view,
  lang,
  setLang,
  reload,
}: {
  slug: string;
  view: Ready;
  lang: OrderLanguage;
  setLang: (l: OrderLanguage) => void;
  reload: () => void;
}) {
  const t = SHOP_TEXT[lang];
  const [cart, setCart] = useState<Cart>({});
  const [step, setStep] = useState<"browse" | "checkout">("browse");
  const [done, setDone] = useState<Extract<ShopResult, { ok: true }> | null>(null);

  const byId = useMemo(() => new Map(view.products.map((p) => [p.id, p])), [view.products]);
  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: byId.get(id), qty }))
    .filter((l): l is { product: ShopProduct; qty: number } => !!l.product && l.qty > 0);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);

  // Each step starts at the top of the page.
  const go = (next: "browse" | "checkout") => {
    setStep(next);
    window.scrollTo(0, 0);
  };

  const setQty = (p: ShopProduct, qty: number) =>
    setCart((c) => {
      const next = { ...c };
      const max = Math.min(SHOP_MAX_QTY, p.left ?? SHOP_MAX_QTY);
      if (qty <= 0) delete next[p.id];
      else if (!(p.id in c) && Object.keys(c).length >= SHOP_MAX_LINES) return c;
      else next[p.id] = Math.min(qty, max);
      return next;
    });

  return (
    <div className="mx-auto max-w-5xl pb-28">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-base font-semibold text-primary">
          {view.pageName.trim().charAt(0).toUpperCase() || <ShoppingBag className="h-5 w-5" />}
        </span>
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{view.pageName}</h1>
        <div className="flex shrink-0 overflow-hidden rounded-md border text-xs">
          {(["bn", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              className={`px-2.5 py-1.5 ${lang === l ? "bg-primary text-primary-foreground" : ""}`}
              onClick={() => setLang(l)}
            >
              {l === "bn" ? "বাংলা" : "EN"}
            </button>
          ))}
        </div>
        {view.messengerUrl && (
          <a
            href={view.messengerUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={t.message}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md border text-primary"
          >
            <MessageCircle className="h-4 w-4" />
          </a>
        )}
      </header>

      {done ? (
        <Done result={done} lang={lang} onAgain={() => setDone(null)} />
      ) : step === "checkout" && lines.length ? (
        <CheckoutForm
          slug={slug}
          lang={lang}
          lines={lines}
          total={total}
          setQty={setQty}
          onBack={() => go("browse")}
          onDone={(r) => {
            setDone(r);
            setCart({});
            go("browse");
            reload();
          }}
          reload={reload}
        />
      ) : (
        <Catalog view={view} lang={lang} cart={cart} setQty={setQty} />
      )}

      {!done && step === "browse" && count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <ShoppingCart className="h-5 w-5 text-primary" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold tabular-nums">৳{formatMoney(total)}</div>
              <div className="text-muted-foreground">
                {count} {t.items}
              </div>
            </div>
            <Button className="h-11 px-6" onClick={() => go("checkout")}>
              {t.checkout}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Catalog({
  view,
  lang,
  cart,
  setQty,
}: {
  view: Ready;
  lang: OrderLanguage;
  cart: Cart;
  setQty: (p: ShopProduct, qty: number) => void;
}) {
  const t = SHOP_TEXT[lang];
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(
    () => [...new Set(view.products.map((p) => p.category).filter(Boolean))] as string[],
    [view.products],
  );
  const q = search.trim().toLowerCase();
  const shown = view.products.filter(
    (p) =>
      (!category || p.category === category) &&
      (!q || p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)),
  );

  if (!view.products.length) return <Notice text={t.noProducts} />;
  return (
    <div className="space-y-4 px-4 pt-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-11 pl-9 text-base"
          placeholder={t.search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {categories.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[null, ...categories].map((c) => (
            <button
              key={c ?? "all"}
              type="button"
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
                category === c ? "border-primary bg-primary text-primary-foreground" : "bg-card"
              }`}
              onClick={() => setCategory(c)}
            >
              {c ?? t.all}
            </button>
          ))}
        </div>
      )}
      {shown.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => (
            <ProductCard key={p.id} p={p} lang={lang} qty={cart[p.id] ?? 0} setQty={setQty} />
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">{t.noMatch}</p>
      )}
    </div>
  );
}

function ProductCard({
  p,
  lang,
  qty,
  setQty,
}: {
  p: ShopProduct;
  lang: OrderLanguage;
  qty: number;
  setQty: (p: ShopProduct, qty: number) => void;
}) {
  const t = SHOP_TEXT[lang];
  const max = Math.min(SHOP_MAX_QTY, p.left ?? SHOP_MAX_QTY);
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="grid aspect-square place-items-center bg-muted">
        {p.image ? (
          <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <ShoppingBag className="h-8 w-8 text-muted-foreground/50" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h2 className="line-clamp-2 text-sm font-medium leading-snug">{p.name}</h2>
        {p.orderable ? (
          <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            <span className="font-semibold tabular-nums">৳{formatMoney(p.price)}</span>
            {p.compareAt && (
              <span className="text-xs text-muted-foreground line-through tabular-nums">
                ৳{formatMoney(p.compareAt)}
              </span>
            )}
            {p.unit && p.unit !== "pcs" && (
              <span className="text-xs text-muted-foreground">/ {p.unit}</span>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t.askPrice}</p>
        )}
        {!p.inStock ? (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">{t.outOfStock}</p>
        ) : p.left !== null && p.left <= LOW_STOCK ? (
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
            {t.onlyLeft.replace("{n}", String(p.left))}
          </p>
        ) : null}
        <div className="mt-auto pt-2">
          {!p.orderable || !p.inStock ? null : qty > 0 ? (
            <Stepper qty={qty} max={max} onChange={(n) => setQty(p, n)} />
          ) : (
            <Button size="sm" className="h-9 w-full" onClick={() => setQty(p, 1)}>
              {t.add}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Stepper({
  qty,
  max,
  onChange,
}: {
  qty: number;
  max: number;
  onChange: (qty: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="h-9 w-9"
        aria-label="−"
        onClick={() => onChange(qty - 1)}
      >
        <Minus className="h-4 w-4" />
      </Button>
      <span className="w-8 text-center font-medium tabular-nums">{qty}</span>
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="h-9 w-9"
        aria-label="+"
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}

function CheckoutForm({
  slug,
  lang,
  lines,
  total,
  setQty,
  onBack,
  onDone,
  reload,
}: {
  slug: string;
  lang: OrderLanguage;
  lines: { product: ShopProduct; qty: number }[];
  total: number;
  setQty: (p: ShopProduct, qty: number) => void;
  onBack: () => void;
  onDone: (r: Extract<ShopResult, { ok: true }>) => void;
  reload: () => void;
}) {
  const t = SHOP_TEXT[lang];
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<Extract<ShopResult, { ok: false }> | null>(null);

  const place = useServerFn(placeShopOrderFn);
  const submit = useMutation({
    mutationFn: () =>
      place({
        data: {
          slug,
          language: lang,
          customer_name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          note: note.trim(),
          items: lines.map((l) => ({ catalog_item_id: l.product.id, qty: l.qty })),
        },
      }),
    onSuccess: (r) => {
      if (r.ok) return onDone(r);
      setProblem(r);
      // Fresh stock numbers, so the cart's limits match what's left.
      if (r.problem === "stock") reload();
    },
  });

  const errors = {
    name: !name.trim() ? t.required : null,
    phone: !normalizeBdPhone(phone) ? t.phoneBad : null,
    address: address.trim().length < 5 ? t.required : null,
  };
  const valid = Object.values(errors).every((e) => !e);

  return (
    <form
      className="mx-auto max-w-md space-y-5 px-4 pt-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        setProblem(null);
        if (valid && !submit.isPending) submit.mutate();
      }}
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary"
        onClick={onBack}
      >
        <ArrowLeft className="h-4 w-4" /> {t.back}
      </button>

      <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">{t.yourOrder}</h2>
        {lines.map(({ product: p, qty }) => (
          <div key={p.id} className="space-y-2 border-t pt-3 first:border-t-0 first:pt-0">
            <div className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0">{p.name}</span>
              <span className="shrink-0 font-medium tabular-nums">
                ৳{formatMoney(p.price * qty)}
              </span>
            </div>
            <Stepper
              qty={qty}
              max={Math.min(SHOP_MAX_QTY, p.left ?? SHOP_MAX_QTY)}
              onChange={(n) => setQty(p, n)}
            />
          </div>
        ))}
        <div className="flex items-center justify-between border-t pt-3 text-base font-semibold">
          <span>{t.total}</span>
          <span className="tabular-nums">৳{formatMoney(total)}</span>
        </div>
        <p className="text-xs text-muted-foreground">{t.deliveryNote}</p>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
        <Field label={t.name} error={tried ? errors.name : null}>
          <Input
            className="h-11 text-base"
            autoComplete="name"
            value={name}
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
        <Field label={t.note} error={null}>
          <Textarea
            className="min-h-16 text-base"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <div className="space-y-1.5">
          <Label>{t.payment}</Label>
          <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm">
            {t.cod}
          </p>
        </div>
      </section>

      {problem?.problem === "stock" ? (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
          <p>{t.stock}</p>
          <ul className="mt-1 list-disc pl-5">
            {problem.short.map((s) => (
              <li key={s.name}>
                {s.name}: {s.left} {t.left}
              </li>
            ))}
          </ul>
        </div>
      ) : problem ? (
        <p className="text-sm text-destructive">{t[problem.problem]}</p>
      ) : submit.isError ? (
        <p className="text-sm text-destructive">{t.error}</p>
      ) : null}

      <Button type="submit" className="h-12 w-full text-base" disabled={submit.isPending}>
        {submit.isPending ? t.sending : `${t.submit} · ৳${formatMoney(total)}`}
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

function Done({
  result,
  lang,
  onAgain,
}: {
  result: Extract<ShopResult, { ok: true }>;
  lang: OrderLanguage;
  onAgain: () => void;
}) {
  const t = SHOP_TEXT[lang];
  return (
    <div className="mx-auto max-w-md px-4 pt-6">
      <div className="space-y-4 rounded-2xl border bg-card p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h2 className="text-lg font-semibold">{t.done}</h2>
        <p className="text-sm">
          {t.orderNo}: <span className="font-semibold">#{result.orderNumber}</span> · ৳
          {formatMoney(result.total)}
        </p>
        <p className="text-sm text-muted-foreground">{t.doneHint}</p>
        <Button className="h-11 w-full" variant="outline" onClick={onAgain}>
          {t.again}
        </Button>
      </div>
    </div>
  );
}
