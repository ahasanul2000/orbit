// [SHOP · Ahasanul] The public shop: one Facebook Page's products from
// Inventory, a cart, and a Cash on Delivery order form. Looks like an online
// store: a header with the cart, a welcome banner, filters (category, price,
// stock, on sale; a side bar on wide screens, a panel on phones), sorting, and
// a two-column checkout on wide screens. Phone-first, since customers mostly
// open it from Facebook or Messenger.
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { normalizeBdPhone } from "@/features/checkout/types";
import { formatMoney, type OrderLanguage } from "@/features/orders/types";
import { cn } from "@/lib/utils";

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
type Text = (typeof SHOP_TEXT)["bn"];

export function ShopPage({ slug }: { slug: string }) {
  const [lang, setLang] = useState<OrderLanguage>("bn");
  const load = useServerFn(getShopFn);
  const view = useQuery({
    queryKey: ["shop", slug],
    queryFn: () => load({ data: { slug } }),
    retry: false,
  });

  return (
    <div className="min-h-screen bg-muted/40 text-foreground">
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
  const [search, setSearch] = useState("");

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

  const browsing = !done && step === "browse";

  return (
    <div className="flex min-h-screen flex-col pb-24 lg:pb-0">
      <header className="sticky top-0 z-20 border-b bg-background/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            className="flex min-w-0 items-center gap-2.5 text-left"
            onClick={() => {
              setDone(null);
              go("browse");
            }}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary to-violet-500 text-base font-bold text-primary-foreground shadow-sm">
              {view.pageName.trim().charAt(0).toUpperCase() || <ShoppingBag className="h-5 w-5" />}
            </span>
            <span className="truncate text-base font-bold tracking-tight sm:text-lg">
              {view.pageName}
            </span>
          </button>
          {browsing && (
            <div className="relative mx-auto hidden w-full max-w-md md:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-10 rounded-full bg-muted/60 pl-9"
                placeholder={t.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="flex overflow-hidden rounded-full border text-xs">
              {(["bn", "en"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  className={cn(
                    "px-2.5 py-1.5",
                    lang === l ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                  )}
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
                className="grid h-9 w-9 place-items-center rounded-full border text-primary hover:bg-muted"
              >
                <MessageCircle className="h-4 w-4" />
              </a>
            )}
            <button
              type="button"
              aria-label={t.cart}
              className="relative grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm disabled:opacity-60"
              disabled={!count}
              onClick={() => go("checkout")}
            >
              <ShoppingCart className="h-4 w-4" />
              {count > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1">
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
          <Catalog
            view={view}
            lang={lang}
            cart={cart}
            setQty={setQty}
            search={search}
            setSearch={setSearch}
          />
        )}
      </main>

      <footer className="mt-10 border-t bg-background">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span className="font-medium text-foreground">{view.pageName}</span>
          <span>{t.footer}</span>
        </div>
      </footer>

      {browsing && count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 px-3 pb-3 lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-xl">
            <ShoppingCart className="h-5 w-5" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold tabular-nums">৳{formatMoney(total)}</div>
              <div className="opacity-70">
                {count} {t.items}
              </div>
            </div>
            <Button className="h-10 rounded-xl px-5" onClick={() => go("checkout")}>
              {t.checkout}
            </Button>
          </div>
        </div>
      )}
      {browsing && count > 0 && (
        <div className="fixed bottom-6 right-6 z-20 hidden lg:block">
          <Button className="h-12 gap-2 rounded-full px-6 shadow-xl" onClick={() => go("checkout")}>
            <ShoppingCart className="h-4 w-4" />
            {t.checkout} · ৳{formatMoney(total)}
          </Button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Catalog: banner, filters, sorting, products.

type Sort = "default" | "low" | "high";

type Filters = {
  category: string | null;
  /** Index into the price ranges; null = any price. */
  range: number | null;
  min: string;
  max: string;
  inStock: boolean;
  onSale: boolean;
};

const NO_FILTERS: Filters = {
  category: null,
  range: null,
  min: "",
  max: "",
  inStock: false,
  onSale: false,
};

/** Round steps for the quick price ranges, the ones that fit these prices. */
const PRICE_STEPS = [100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000];

function priceRanges(products: ShopProduct[]): { from: number; to: number | null }[] {
  const prices = products.filter((p) => p.orderable).map((p) => p.price);
  if (prices.length < 2) return [];
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const steps = PRICE_STEPS.filter((s) => s > lo && s < hi).slice(0, 4);
  const edges = [0, ...steps];
  return edges
    .map((from, i) => ({ from, to: edges[i + 1] ?? null }))
    .filter((r) => prices.some((p) => p >= r.from && (r.to === null || p < r.to)));
}

function rangeLabel(t: Text, r: { from: number; to: number | null }): string {
  if (r.from === 0 && r.to !== null) return t.under.replace("{n}", formatMoney(r.to));
  if (r.to === null) return t.over.replace("{n}", formatMoney(r.from));
  return t.between.replace("{a}", formatMoney(r.from)).replace("{b}", formatMoney(r.to));
}

function discount(p: ShopProduct): number | null {
  if (!p.orderable || !p.compareAt || p.compareAt <= p.price) return null;
  return Math.round((1 - p.price / p.compareAt) * 100);
}

function Catalog({
  view,
  lang,
  cart,
  setQty,
  search,
  setSearch,
}: {
  view: Ready;
  lang: OrderLanguage;
  cart: Cart;
  setQty: (p: ShopProduct, qty: number) => void;
  search: string;
  setSearch: (s: string) => void;
}) {
  const t = SHOP_TEXT[lang];
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("default");
  const [panel, setPanel] = useState(false);

  const categories = useMemo(
    () => [...new Set(view.products.map((p) => p.category).filter(Boolean))] as string[],
    [view.products],
  );
  const ranges = useMemo(() => priceRanges(view.products), [view.products]);
  const hasSale = view.products.some((p) => discount(p) !== null);

  const q = search.trim().toLowerCase();
  const min = Number(filters.min) || null;
  const max = Number(filters.max) || null;
  const range = filters.range === null ? null : ranges[filters.range];
  const shown = view.products
    .filter((p) => {
      if (filters.category && p.category !== filters.category) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.description?.toLowerCase().includes(q))
        return false;
      if (filters.inStock && !(p.inStock && p.orderable)) return false;
      if (filters.onSale && discount(p) === null) return false;
      const priced = range || min !== null || max !== null;
      if (priced && !p.orderable) return false;
      if (range && (p.price < range.from || (range.to !== null && p.price >= range.to)))
        return false;
      if (min !== null && p.price < min) return false;
      if (max !== null && p.price > max) return false;
      return true;
    })
    .sort((a, b) => {
      if (sort === "default") return 0;
      // Products without a price go last either way.
      if (!a.orderable || !b.orderable) return Number(b.orderable) - Number(a.orderable);
      return sort === "low" ? a.price - b.price : b.price - a.price;
    });

  const active =
    (filters.category ? 1 : 0) +
    (filters.range !== null || filters.min || filters.max ? 1 : 0) +
    (filters.inStock ? 1 : 0) +
    (filters.onSale ? 1 : 0);

  if (!view.products.length) return <Notice text={t.noProducts} />;

  const filterPanel = (inSheet: boolean) => (
    <FilterPanel
      inSheet={inSheet}
      t={t}
      filters={filters}
      setFilters={setFilters}
      categories={categories}
      ranges={ranges}
      hasSale={hasSale}
    />
  );

  return (
    <div className="space-y-5 px-4 pt-4 lg:pt-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-violet-600 to-fuchsia-500 px-6 py-8 text-primary-foreground shadow-md sm:px-10 sm:py-10">
        <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
        <div className="absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/10" />
        <p className="relative text-sm font-medium opacity-90">{t.welcome}</p>
        <h1 className="relative mt-1 text-2xl font-bold tracking-tight sm:text-4xl">
          {view.pageName}
        </h1>
        <p className="relative mt-2 max-w-lg text-sm opacity-90 sm:text-base">{t.tagline}</p>
        <div className="relative mt-5 flex flex-wrap gap-2 text-xs font-medium sm:text-sm">
          <Trust icon={<Banknote className="h-4 w-4" />} text={t.trustCod} />
          <Trust icon={<Zap className="h-4 w-4" />} text={t.trustEasy} />
          {view.messengerUrl && (
            <Trust icon={<MessageCircle className="h-4 w-4" />} text={t.trustHelp} />
          )}
        </div>
      </section>

      <div className="relative md:hidden">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-11 rounded-full bg-background pl-9 text-base"
          placeholder={t.search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {categories.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
          {[null, ...categories].map((c) => (
            <button
              key={c ?? "all"}
              type="button"
              className={cn(
                "shrink-0 rounded-full border px-4 py-1.5 text-sm",
                filters.category === c
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background",
              )}
              onClick={() => setFilters((f) => ({ ...f, category: c }))}
            >
              {c ?? t.all}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-6">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-24 rounded-2xl border bg-background p-4 shadow-sm">
            {filterPanel(false)}
          </div>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center gap-2">
            <p className="flex-1 text-sm text-muted-foreground">
              {t.products.replace("{n}", String(shown.length))}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 rounded-full lg:hidden"
              onClick={() => setPanel(true)}
            >
              <SlidersHorizontal className="h-4 w-4" /> {t.filters}
              {active > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] text-primary-foreground">
                  {active}
                </span>
              )}
            </Button>
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger
                className="h-9 w-auto gap-2 rounded-full bg-background"
                aria-label={t.sort}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="default">{t.sortDefault}</SelectItem>
                <SelectItem value="low">{t.sortLow}</SelectItem>
                <SelectItem value="high">{t.sortHigh}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {shown.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {shown.map((p) => (
                <ProductCard key={p.id} p={p} lang={lang} qty={cart[p.id] ?? 0} setQty={setQty} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border bg-background py-14 text-center text-sm text-muted-foreground">
              <p>{t.noMatch}</p>
              {active > 0 && (
                <Button variant="link" onClick={() => setFilters(NO_FILTERS)}>
                  {t.clear}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <Sheet open={panel} onOpenChange={setPanel}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader>
            <SheetTitle>{t.filters}</SheetTitle>
          </SheetHeader>
          <div className="mt-4">{filterPanel(true)}</div>
          <Button className="mt-6 h-11 w-full rounded-xl" onClick={() => setPanel(false)}>
            {t.show.replace("{n}", String(shown.length))}
          </Button>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Trust({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur">
      {icon}
      {text}
    </span>
  );
}

function FilterPanel({
  inSheet,
  t,
  filters,
  setFilters,
  categories,
  ranges,
  hasSale,
}: {
  /** In the phone's panel, which has its own title. */
  inSheet: boolean;
  t: Text;
  filters: Filters;
  setFilters: (f: (cur: Filters) => Filters) => void;
  categories: string[];
  ranges: { from: number; to: number | null }[];
  hasSale: boolean;
}) {
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const any =
    filters.category ||
    filters.range !== null ||
    filters.min ||
    filters.max ||
    filters.inStock ||
    filters.onSale;
  return (
    <div className="space-y-5 text-sm">
      {(!inSheet || any) && (
        <div className="flex items-center justify-between">
          {inSheet ? (
            <span />
          ) : (
            <span className="flex items-center gap-1.5 font-semibold">
              <SlidersHorizontal className="h-4 w-4" /> {t.filters}
            </span>
          )}
          {any && (
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setFilters(() => NO_FILTERS)}
            >
              {t.clear}
            </button>
          )}
        </div>
      )}

      {categories.length > 1 && (
        <FilterGroup title={t.category}>
          {[null, ...categories].map((c) => (
            <button
              key={c ?? "all"}
              type="button"
              className={cn(
                "block w-full rounded-lg px-2.5 py-1.5 text-left",
                filters.category === c
                  ? "bg-primary/10 font-medium text-primary"
                  : "hover:bg-muted",
              )}
              onClick={() => set({ category: c })}
            >
              {c ?? t.all}
            </button>
          ))}
        </FilterGroup>
      )}

      <FilterGroup title={t.price}>
        {ranges.map((r, i) => (
          <label key={i} className="flex cursor-pointer items-center gap-2 py-1">
            <input
              type="radio"
              name="price-range"
              className="h-4 w-4 accent-[var(--primary)]"
              checked={filters.range === i}
              onChange={() => set({ range: i, min: "", max: "" })}
            />
            {rangeLabel(t, r)}
          </label>
        ))}
        <div className="flex items-center gap-2 pt-1">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            className="h-9"
            placeholder={t.min}
            aria-label={t.min}
            value={filters.min}
            onChange={(e) => set({ min: e.target.value, range: null })}
          />
          <span className="text-muted-foreground">–</span>
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            className="h-9"
            placeholder={t.max}
            aria-label={t.max}
            value={filters.max}
            onChange={(e) => set({ max: e.target.value, range: null })}
          />
        </div>
      </FilterGroup>

      <FilterGroup title={t.stockTitle}>
        <label className="flex cursor-pointer items-center gap-2 py-1">
          <Checkbox
            checked={filters.inStock}
            onCheckedChange={(v) => set({ inStock: v === true })}
          />
          {t.inStockOnly}
        </label>
        {hasSale && (
          <label className="flex cursor-pointer items-center gap-2 py-1">
            <Checkbox
              checked={filters.onSale}
              onCheckedChange={(v) => set({ onSale: v === true })}
            />
            {t.onSale}
          </label>
        )}
      </FilterGroup>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5 border-t pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

/** A soft colour per product, so a product without a photo still looks its own. */
const TINTS = [
  "from-violet-100 to-fuchsia-100 text-violet-500",
  "from-sky-100 to-cyan-100 text-sky-600",
  "from-amber-100 to-orange-100 text-amber-600",
  "from-emerald-100 to-teal-100 text-emerald-600",
  "from-rose-100 to-pink-100 text-rose-500",
  "from-indigo-100 to-blue-100 text-indigo-500",
];

function tint(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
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
  const off = discount(p);
  const soldOut = !p.inStock;
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border bg-background shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-square overflow-hidden bg-muted">
        {p.image ? (
          <img
            src={p.image}
            alt={p.name}
            loading="lazy"
            className={cn(
              "h-full w-full object-cover transition duration-300 group-hover:scale-105",
              soldOut && "opacity-60 grayscale",
            )}
          />
        ) : (
          <div
            className={cn(
              "grid h-full w-full place-items-center bg-gradient-to-br",
              tint(p.name),
              soldOut && "opacity-60 grayscale",
            )}
          >
            <ShoppingBag className="h-10 w-10 opacity-70" />
          </div>
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {off !== null && !soldOut && (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
              {t.off.replace("{n}", String(off))}
            </span>
          )}
          {p.category && (
            <span className="rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm">
              {p.category}
            </span>
          )}
        </div>
        {soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-foreground/80 py-1.5 text-center text-xs font-semibold text-background">
            {t.outOfStock}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h2 className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug">{p.name}</h2>
        {p.orderable ? (
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-lg font-bold text-primary tabular-nums">
              ৳{formatMoney(p.price)}
            </span>
            {p.compareAt && p.compareAt > p.price && (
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
        {p.inStock && p.left !== null && p.left <= LOW_STOCK && (
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
            {t.onlyLeft.replace("{n}", String(p.left))}
          </p>
        )}
        <div className="mt-auto pt-2">
          {!p.orderable || soldOut ? null : qty > 0 ? (
            <Stepper qty={qty} max={max} onChange={(n) => setQty(p, n)} />
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-9 w-full gap-1.5 rounded-xl border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground"
              onClick={() => setQty(p, 1)}
            >
              <Plus className="h-4 w-4" /> {t.add}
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
    <div className="flex items-center justify-between gap-2 rounded-xl bg-primary/10 p-0.5">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-8 w-8 rounded-lg text-primary hover:bg-primary/15"
        aria-label="−"
        onClick={() => onChange(qty - 1)}
      >
        <Minus className="h-4 w-4" />
      </Button>
      <span className="w-8 text-center font-semibold text-primary tabular-nums">{qty}</span>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-8 w-8 rounded-lg text-primary hover:bg-primary/15"
        aria-label="+"
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Checkout: delivery details and the order summary (side by side when wide).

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
      className="mx-auto max-w-5xl space-y-5 px-4 pt-4 lg:pt-6"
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

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section className="order-2 space-y-4 rounded-2xl border bg-background p-5 shadow-sm lg:order-1">
          <h2 className="text-lg font-semibold">{t.details}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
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
          </div>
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
            <p className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-3 text-sm">
              <Banknote className="h-5 w-5 shrink-0 text-primary" />
              {t.cod}
            </p>
          </div>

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

          <Button
            type="submit"
            className="h-12 w-full rounded-xl text-base"
            disabled={submit.isPending}
          >
            {submit.isPending ? t.sending : `${t.submit} · ৳${formatMoney(total)}`}
          </Button>
        </section>

        <section className="order-1 space-y-3 rounded-2xl border bg-background p-5 shadow-sm lg:sticky lg:top-24 lg:order-2">
          <h2 className="text-lg font-semibold">{t.summary}</h2>
          {lines.map(({ product: p, qty }) => (
            <div key={p.id} className="flex gap-3 border-t pt-3 first:border-t-0 first:pt-0">
              <div
                className={cn(
                  "grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br",
                  !p.image && tint(p.name),
                )}
              >
                {p.image ? (
                  <img src={p.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ShoppingBag className="h-5 w-5 opacity-70" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0 leading-snug">{p.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    ৳{formatMoney(p.price * qty)}
                  </span>
                </div>
                <Stepper
                  qty={qty}
                  max={Math.min(SHOP_MAX_QTY, p.left ?? SHOP_MAX_QTY)}
                  onChange={(n) => setQty(p, n)}
                />
              </div>
            </div>
          ))}
          <div className="space-y-1.5 border-t pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t.subtotal}</span>
              <span className="tabular-nums">৳{formatMoney(total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t.delivery}</span>
              <span className="text-muted-foreground">{t.deliveryLater}</span>
            </div>
          </div>
          <div className="flex items-center justify-between border-t pt-3 text-base font-bold">
            <span>{t.total}</span>
            <span className="text-primary tabular-nums">৳{formatMoney(total)}</span>
          </div>
          <p className="text-xs text-muted-foreground">{t.deliveryNote}</p>
        </section>
      </div>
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
  children: ReactNode;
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
    <div className="mx-auto max-w-md px-4 pt-10">
      <div className="space-y-4 rounded-3xl border bg-background p-8 text-center shadow-sm">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15">
          <CheckCircle2 className="h-9 w-9 text-emerald-500" />
        </span>
        <h2 className="text-xl font-bold">{t.done}</h2>
        <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm">
          {t.orderNo}: <span className="font-semibold">#{result.orderNumber}</span> · ৳
          {formatMoney(result.total)}
        </p>
        <p className="text-sm text-muted-foreground">{t.doneHint}</p>
        <Button className="h-11 w-full rounded-xl" onClick={onAgain}>
          {t.again}
        </Button>
      </div>
    </div>
  );
}
