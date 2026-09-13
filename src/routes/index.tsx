import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Inbox,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Workflow,
  Zap,
  BarChart3,
  Globe2,
} from "lucide-react";

import { useOrbit } from "@/lib/orbit-context";
import { Button } from "@/components/ui/button";
import { OrbitLogo } from "@/components/orbit/logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Orbit Chatbot — Next-Gen AI Business Communication Platform" },
      {
        name: "description",
        content:
          "Unify WhatsApp, Instagram and Messenger in one AI-powered inbox. Automate conversations, close more sales, and grow your business.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { loading, session } = useOrbit();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (session) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <Hero />
      <TrustBar />
      <Features />
      <AgentShowcase />
      <Pricing />
      <FinalCta />
      <SiteFooter />
    </div>
  );
}

/* ---------------- Nav ---------------- */

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <OrbitLogo size="md" />
    </Link>
  );
}

function SiteNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#agents" className="hover:text-foreground">AI Agents</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/auth" className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline">
            Sign in
          </Link>
          <Button asChild size="sm">
            <Link to="/auth">
              Get started <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

/* ---------------- Hero ---------------- */

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklch,var(--primary)_18%,transparent)_0%,transparent_60%)]"
      />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24 lg:pt-32">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
            Built for Bangladesh · WhatsApp · Instagram · Messenger
          </span>
          <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            The AI customer platform your business actually needs.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            One inbox for every channel. AI agents that reply 24/7. Automations that close sales
            while you sleep. All in one clean workspace, priced in Taka.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link to="/auth">
                Start free <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
              <a href="#features">See how it works</a>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            No credit card required · Setup in under 5 minutes
          </p>
        </div>

        <HeroPreview />
      </div>
    </section>
  );
}

function HeroPreview() {
  return (
    <div className="relative mx-auto mt-14 max-w-5xl">
      <div className="absolute inset-x-8 -top-6 h-24 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-1.5 border-b border-border bg-muted/40 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          <span className="ml-3 text-xs text-muted-foreground">orbit.app / inbox</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr]">
          <aside className="hidden border-r border-border bg-muted/20 p-3 md:block">
            {["All conversations", "Unassigned", "Mine", "WhatsApp", "Instagram", "Messenger"].map(
              (l, i) => (
                <div
                  key={l}
                  className={`mb-1 rounded-md px-2.5 py-1.5 text-xs ${
                    i === 0 ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"
                  }`}
                >
                  {l}
                </div>
              ),
            )}
          </aside>
          <div className="flex flex-col">
            <ChatRow name="Nusrat Jahan" msg="Bhai er delivery kobe pabo?" time="2m" unread />
            <ChatRow name="Arif Hossain" msg="Ordered 2 pcs, need invoice" time="6m" />
            <ChatRow name="Meherun Nesa" msg="AI agent replied — resolved ✅" time="14m" muted />
            <div className="border-t border-border bg-muted/20 p-4">
              <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
                <Bot className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <div className="font-medium text-foreground">AI suggested reply</div>
                  <div className="mt-1 text-muted-foreground">
                    "Apnar order #4821 aaj bikel 5tar moddhe delivery hobe. Track link:
                    orbit.bd/t/4821"
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatRow({
  name,
  msg,
  time,
  unread,
  muted,
}: {
  name: string;
  msg: string;
  time: string;
  unread?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-medium">
        {name
          .split(" ")
          .map((n) => n[0])
          .join("")}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${unread ? "font-semibold" : "font-medium"}`}>{name}</span>
          <span className="text-[11px] text-muted-foreground">{time}</span>
        </div>
        <div className={`truncate text-xs ${muted ? "text-muted-foreground" : "text-foreground/80"}`}>
          {msg}
        </div>
      </div>
      {unread && <span className="h-2 w-2 rounded-full bg-primary" />}
    </div>
  );
}

/* ---------------- Trust ---------------- */

function TrustBar() {
  const items = ["bKash", "Nagad", "Daraz", "Chaldal", "Pathao", "Foodpanda"];
  return (
    <section className="border-y border-border/60 bg-muted/30 py-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="text-center text-xs uppercase tracking-wider text-muted-foreground">
          Trusted by growing teams across Bangladesh
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-10 gap-y-3">
          {items.map((n) => (
            <span key={n} className="text-sm font-semibold tracking-tight text-muted-foreground/80">
              {n}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Features ---------------- */

const FEATURES = [
  {
    icon: Inbox,
    title: "Unified inbox",
    desc: "WhatsApp, Instagram DMs, Messenger and email — every conversation in one place, with full history.",
  },
  {
    icon: Bot,
    title: "AI agents that sell",
    desc: "Deploy agents trained on your catalog and FAQs. They answer instantly, upsell, and hand off to humans smartly.",
  },
  {
    icon: Workflow,
    title: "No-code automation",
    desc: "Trigger flows on new orders, tags, or keywords. Send follow-ups, create tasks, or fire webhooks.",
  },
  {
    icon: MessageCircle,
    title: "Broadcast & campaigns",
    desc: "Send segmented WhatsApp and email campaigns with open/click tracking and A/B tests.",
  },
  {
    icon: BarChart3,
    title: "Analytics that matter",
    desc: "Real-time dashboards for response time, revenue attribution, and agent performance.",
  },
  {
    icon: ShieldCheck,
    title: "Enterprise-grade security",
    desc: "Role-based access, audit logs, and encrypted storage. Your data stays yours.",
  },
];

function Features() {
  return (
    <section id="features" className="py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Everything you need
          </span>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            One platform. Every customer conversation.
          </h2>
          <p className="mt-4 text-muted-foreground">
            Stop juggling six tabs. Orbit replaces your inbox, CRM, chatbot and campaign tool with
            a single, focused workspace.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
            >
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Agent showcase ---------------- */

function AgentShowcase() {
  const bullets = [
    "Trained on your product catalog, FAQs and past chats",
    "Speaks in Bangla, English or a natural mix",
    "Uses tools: check order status, apply coupons, book slots",
    "Escalates to a human when confidence drops",
  ];
  return (
    <section id="agents" className="border-t border-border bg-muted/20 py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            AI Agents
          </span>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            An AI teammate that never sleeps.
          </h2>
          <p className="mt-4 text-muted-foreground">
            Orbit agents handle 80% of routine customer questions automatically — freeing your team
            to focus on real problems and closing bigger deals.
          </p>
          <ul className="mt-6 space-y-3">
            {bullets.map((b) => (
              <li key={b} className="flex items-start gap-3 text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <Button asChild>
              <Link to="/auth">
                Build your agent <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="relative">
          <div className="absolute -inset-6 -z-10 rounded-3xl bg-primary/10 blur-2xl" />
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
            <div className="border-b border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              Live conversation · WhatsApp
            </div>
            <div className="space-y-3 p-5">
              <Bubble side="left">Bhai, ei jutata size 42 ache?</Bubble>
              <Bubble side="right" ai>
                Ji apu, Size 42 stock e ache. Price ৳2,490. Cash on delivery available. Order korte
                chan?
              </Bubble>
              <Bubble side="left">Han, Dhaka te kotokhon lagbe?</Bubble>
              <Bubble side="right" ai>
                Dhaka metro te 24 ghontar moddhe delivery. Address ta share korun please 📍
              </Bubble>
              <div className="flex items-center gap-2 pt-1 text-[11px] text-muted-foreground">
                <Zap className="h-3 w-3 text-primary" />
                Replied in 0.8s · Handoff not needed
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Bubble({
  children,
  side,
  ai,
}: {
  children: React.ReactNode;
  side: "left" | "right";
  ai?: boolean;
}) {
  const right = side === "right";
  return (
    <div className={`flex ${right ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
          right
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : "rounded-bl-sm bg-secondary text-foreground"
        }`}
      >
        {ai && (
          <div className="mb-0.5 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider opacity-80">
            <Bot className="h-3 w-3" /> Orbit Chatbot
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/* ---------------- Pricing ---------------- */

const PLANS = [
  {
    name: "Starter",
    price: "৳0",
    period: "forever",
    desc: "For solo founders getting started.",
    features: ["1 channel", "500 conversations/mo", "Basic AI replies", "Email support"],
    cta: "Start free",
  },
  {
    name: "Growth",
    price: "৳2,999",
    period: "/month",
    desc: "For growing teams that need more.",
    features: ["All channels", "10,000 conversations/mo", "Advanced AI agents", "Automations", "Priority support"],
    cta: "Start 14-day trial",
    highlight: true,
  },
  {
    name: "Scale",
    price: "৳9,999",
    period: "/month",
    desc: "For established brands.",
    features: ["Unlimited conversations", "Custom AI training", "SLA & audit logs", "Dedicated success manager"],
    cta: "Talk to sales",
  },
];

function Pricing() {
  return (
    <section id="pricing" className="py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Pricing
          </span>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Simple plans. Priced in Taka.
          </h2>
          <p className="mt-4 text-muted-foreground">
            Start free. Upgrade when you outgrow it. No hidden fees.
          </p>
        </div>

        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={`relative flex flex-col rounded-2xl border p-6 ${
                p.highlight
                  ? "border-primary bg-card shadow-lg ring-1 ring-primary/30"
                  : "border-border bg-card"
              }`}
            >
              {p.highlight && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary-foreground">
                  Most popular
                </span>
              )}
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
              <div className="mt-5 flex items-baseline gap-1">
                <span className="text-4xl font-semibold tracking-tight">{p.price}</span>
                <span className="text-sm text-muted-foreground">{p.period}</span>
              </div>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button
                asChild
                variant={p.highlight ? "default" : "outline"}
                className="mt-6 w-full"
              >
                <Link to="/auth">{p.cta}</Link>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Final CTA ---------------- */

function FinalCta() {
  return (
    <section className="px-4 pb-20 sm:px-6">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl border border-border bg-card p-10 text-center sm:p-16">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(80%_60%_at_50%_0%,color-mix(in_oklch,var(--primary)_25%,transparent)_0%,transparent_70%)]"
        />
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Ready to talk to your customers, better?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          Join hundreds of Bangladeshi teams already replying faster, selling more, and stressing
          less with Orbit.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link to="/auth">
              Get started free <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="mailto:hello@orbit.app.bd">Contact sales</a>
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Footer ---------------- */

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-muted/20 py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row">
        <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground sm:flex-row sm:gap-3">
          <Logo />
          <span className="hidden sm:inline">·</span>
          <span>© {new Date().getFullYear()} Orbit Chatbot</span>
          <span className="hidden sm:inline">·</span>
          <span className="inline-flex items-center gap-1 text-xs">
            <Globe2 className="h-3.5 w-3.5" /> Made in Bangladesh
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-5 text-sm text-muted-foreground sm:gap-6">
          <a href="#features" className="transition-colors hover:text-foreground">Features</a>
          <a href="#pricing" className="transition-colors hover:text-foreground">Pricing</a>
          <Link to="/terms" className="transition-colors hover:text-foreground">
            Terms & Conditions
          </Link>
          <Link to="/privacy" className="transition-colors hover:text-foreground">
            Privacy Policy
          </Link>
          <Link to="/auth" className="transition-colors hover:text-foreground">Sign in</Link>
        </div>
      </div>
    </footer>
  );
}

