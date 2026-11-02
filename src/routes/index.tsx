import { useState, useMemo } from "react";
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
  Play,
  TrendingUp,
  Clock,
  Send,
  Lock,
  Search,
  Check,
  Flame,
  MessageSquare,
  ShoppingBag,
  Activity,
  Package,
  SlidersHorizontal,
  CreditCard,
} from "lucide-react";

import { useOrbit } from "@/lib/orbit-context";
import { usePlatformRole } from "@/hooks/use-admin";
import { usePlans, useSubscriptionSystemPublicInfo } from "@/hooks/use-billing";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  const { loading, session, workspacesLoaded } = useOrbit();
  const platformRole = usePlatformRole(!!session);

  if (loading || (!!session && (!workspacesLoaded || platformRole.isLoading))) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (session && platformRole.data) {
    return <Navigate to="/admin" search={{ section: "overview" }} replace />;
  }
  if (session) return <Navigate to="/dashboard" replace />;

  // [TEMP-LANDING · Ahasanul] Shown for a few hours; revert this commit to bring the page below back.
  return (
    <iframe
      src="/landing-temp.html"
      title="Orbit Automation"
      className="fixed inset-0 h-full w-full border-0"
    />
  );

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
    <a
      href="/"
      onClick={(e) => {
        if (typeof window !== "undefined" && window.location.pathname === "/") {
          e.preventDefault();
          if (window.location.hash) {
            window.history.pushState(null, "", "/");
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }}
      className="flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
      title="Orbit Chatbot Home"
    >
      <OrbitLogo size="md" />
    </a>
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

const DEMO_CHATS = [
  {
    id: "chat-1",
    name: "Nusrat Jahan",
    channel: "WhatsApp",
    channelColor: "text-emerald-500 bg-emerald-500/10 border-emerald-500/25",
    channelBg: "bg-emerald-500",
    time: "Just now",
    unread: true,
    tag: "🔥 Hot Lead",
    tagColor: "text-amber-500 bg-amber-500/10 border-amber-500/20",
    phone: "+880 1712-493821",
    location: "Dhanmondi, Dhaka",
    initials: "NJ",
    messages: [
      {
        id: "m1",
        side: "left",
        text: "Bhaiya, Eid collection er Navy Blue Panjabi (Size 42) ki stock e ache? Kal dupur er moddhe delivery lagbe.",
        time: "10:14 AM",
      },
      {
        id: "m2",
        isSystem: true,
        text: "⚡ Orbit Knowledge Engine: Matched SKU #PAN-NV-42 · Stock: 14 units · Free Dhaka Express delivery verified.",
      },
      {
        id: "m3",
        side: "right",
        ai: true,
        text: "Ji apu! Navy Blue Premium Cotton Panjabi (Size 42) stock e ache. Price ৳2,850. Dhaka metro te cash on delivery te kal dupur 2tar moddhe delivery peye jaben 🚀 Order confirm korte apnar thikana pathiye din please!",
        time: "10:14 AM · 0.6s",
      },
      {
        id: "m4",
        side: "left",
        text: "Ami ek piece nebo. Address: House 24, Road 8, Dhanmondi, Dhaka.",
        time: "10:15 AM",
      },
      {
        id: "m5",
        isOrder: true,
        orderId: "#ORB-8941",
        item: "Navy Blue Premium Cotton Panjabi (Size 42)",
        amount: "৳2,850",
        method: "Cash on Delivery",
        status: "Auto-Confirmed by Orbit AI",
      },
    ],
  },
  {
    id: "chat-2",
    name: "Tanvir Ahmed",
    channel: "Messenger",
    channelColor: "text-blue-500 bg-blue-500/10 border-blue-500/25",
    channelBg: "bg-blue-500",
    time: "3m ago",
    unread: false,
    tag: "⚡ Order Query",
    tagColor: "text-blue-500 bg-blue-500/10 border-blue-500/20",
    phone: "+880 1823-991204",
    location: "Uttara, Dhaka",
    initials: "TA",
    messages: [
      {
        id: "m1",
        side: "left",
        text: "Amar order #7820 er live tracking link ta dite parben?",
        time: "10:11 AM",
      },
      {
        id: "m2",
        isSystem: true,
        text: "⚡ Courier Integration: Pathao Express Consignment #PTH-89210 · Status: Out for Delivery.",
      },
      {
        id: "m3",
        side: "right",
        ai: true,
        text: "Hello Tanvir vai! Apnar order #7820 aaj sokal 9:30 tay delivery rider er kache handover hoyeche. Live tracking link: orbit.app/t/7820. Rider apnake call korbe 🛵",
        time: "10:11 AM · 0.7s",
      },
      {
        id: "m4",
        side: "left",
        text: "Onek dhonnobad fast reply er jonno! Awesome support 🙌",
        time: "10:12 AM",
      },
    ],
  },
  {
    id: "chat-3",
    name: "Zubair Faruq",
    channel: "Instagram",
    channelColor: "text-pink-500 bg-pink-500/10 border-pink-500/25",
    channelBg: "bg-pink-500",
    time: "8m ago",
    unread: false,
    tag: "💼 Wholesale B2B",
    tagColor: "text-purple-500 bg-purple-500/10 border-purple-500/20",
    phone: "+880 1911-332211",
    location: "Chittagong",
    initials: "ZF",
    messages: [
      {
        id: "m1",
        side: "left",
        text: "Ami 50 pcs wholesale order korte chai, kono bulk catalog ache?",
        time: "10:06 AM",
      },
      {
        id: "m2",
        isSystem: true,
        text: "⚡ Lead Scoring: 98/100 High-Value B2B Prospect · Wholesale Pricing Rule Applied.",
      },
      {
        id: "m3",
        side: "right",
        ai: true,
        text: "Assalamu Alaikum Zubair vai! Amader wholesale catalog (PDF) send kora holo 📄 50+ quantity te apnar jonno 25% flat B2B discount active ache. Apnar WhatsApp number ta dile amader Key Account Manager call korbe.",
        time: "10:06 AM · 0.8s",
      },
    ],
  },
];

function Hero() {
  return (
    <section className="relative overflow-hidden pt-6 pb-12 sm:pt-8 sm:pb-16 lg:pt-10">
      {/* Background glowing gradients & tech grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center overflow-hidden"
      >
        <div className="absolute -top-32 h-[450px] w-[800px] rounded-full bg-primary/15 blur-[120px]" />
        <div className="absolute top-24 left-1/2 -translate-x-1/2 h-[300px] w-[90%] max-w-5xl rounded-full bg-gradient-to-r from-indigo-500/10 via-primary/10 to-violet-500/10 blur-[100px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_75%_55%_at_50%_0%,#000_70%,transparent_100%)]" />
      </div>

      <div className="mx-auto max-w-7xl px-3 sm:px-4 lg:px-6">
        <div className="mx-auto max-w-5xl text-center">
          {/* Top Pill Announcement Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3.5 py-1 text-xs font-medium shadow-xs backdrop-blur-md transition-all hover:border-primary/35">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="font-medium text-foreground/90">Autonomous AI Operating System v2.4</span>
            <span className="font-semibold text-primary">· WhatsApp & Meta Verified →</span>
          </div>

          {/* Main Headline (Bold, Wide, Spans Gracefully) */}
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl md:text-6xl lg:text-[54px] xl:text-[60px] lg:leading-[1.12]">
            Turn Every Chat Into a Sale With{" "}
            <span className="bg-gradient-to-r from-indigo-500 via-primary to-violet-600 bg-clip-text text-transparent">
              Autonomous AI
            </span>
          </h1>

          {/* Subheading */}
          <p className="mx-auto mt-4 max-w-4xl text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base md:text-[17px]">
            One unified inbox for <strong>WhatsApp, Facebook Messenger, Instagram & TikTok</strong>. Train intelligent AI agents on your product catalog to reply in Bengali & English, recommend items, and close sales 24/7.
          </p>

          {/* CTA Buttons */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button
              asChild
              size="default"
              className="h-10 px-5 text-sm font-medium shadow-md shadow-primary/20 transition-all hover:scale-[1.02] hover:shadow-primary/35 active:scale-[0.98]"
            >
              <Link to="/auth">
                Start Free Trial <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button
              asChild
              size="default"
              variant="outline"
              className="h-10 border-border/80 px-4 text-sm font-medium backdrop-blur-sm hover:bg-muted/50"
            >
              <a href="#features" className="inline-flex items-center gap-1.5">
                <Play className="h-3.5 w-3.5 fill-foreground/20 text-foreground/80" />
                Explore Features
              </a>
            </Button>
          </div>

          {/* Trust Highlights */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> No credit card required
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Zap className="h-3.5 w-3.5 text-amber-500" /> 2-minute instant setup
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Official Meta & TikTok APIs
            </span>
          </div>
        </div>

        {/* Interactive Hero Showcase */}
        <HeroPreview />
      </div>
    </section>
  );
}

function HeroPreview() {
  const [selectedChatId, setSelectedChatId] = useState("chat-1");
  const [channelFilter, setChannelFilter] = useState<string>("all");

  const activeChat = DEMO_CHATS.find((c) => c.id === selectedChatId) || DEMO_CHATS[0];

  const filteredChats =
    channelFilter === "all"
      ? DEMO_CHATS
      : DEMO_CHATS.filter((c) => c.channel.toLowerCase() === channelFilter.toLowerCase());

  return (
    <div className="relative mx-auto mt-8 max-w-6xl sm:mt-10">
      {/* Ambient glow behind preview card */}
      <div className="absolute inset-x-12 -top-6 h-24 rounded-full bg-primary/15 blur-2xl" />

      {/* Floating Badge: Top-Right (Placed safely below titlebar and channel buttons) */}
      <div className="absolute top-40 -right-3 sm:-right-6 lg:-right-8 z-20 hidden items-center gap-2.5 rounded-xl border border-border/80 bg-card/95 p-2.5 shadow-xl backdrop-blur-md ring-1 ring-white/10 sm:flex">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
          <Zap className="h-4 w-4" />
        </div>
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <span>0.8s Avg Reply</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <p className="text-[10px] text-muted-foreground">96.8% Auto-Resolved</p>
        </div>
      </div>

      {/* Floating Badge: Bottom-Left (Aligned cleanly above bottom border) */}
      <div className="absolute bottom-12 -left-3 sm:-left-6 lg:-left-8 z-20 hidden items-center gap-2.5 rounded-xl border border-border/80 bg-card/95 p-2.5 shadow-xl backdrop-blur-md ring-1 ring-white/10 sm:flex">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <TrendingUp className="h-4 w-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-foreground">+340% Sales Velocity</div>
          <p className="text-[10px] text-muted-foreground">1,420 Orders Closed This Week</p>
        </div>
      </div>

      {/* Main Showcase Container */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xl ring-1 ring-border/50">
        {/* Browser / App Titlebar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-rose-500/80" />
            <span className="h-3 w-3 rounded-full bg-amber-500/80" />
            <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
            <div className="ml-2 flex items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2.5 py-1 text-xs text-muted-foreground">
              <Lock className="h-3 w-3 text-emerald-500" />
              <span>orbitchatbot.com/inbox</span>
            </div>
          </div>

          {/* Channel Filter Pills */}
          <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-background/60 p-1 text-xs">
            {[
              { id: "all", label: "All Channels" },
              { id: "whatsapp", label: "WhatsApp", dot: "bg-emerald-500" },
              { id: "messenger", label: "Messenger", dot: "bg-blue-500" },
              { id: "instagram", label: "Instagram", dot: "bg-pink-500" },
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setChannelFilter(ch.id);
                  const firstMatch =
                    ch.id === "all"
                      ? DEMO_CHATS[0]
                      : DEMO_CHATS.find((c) => c.channel.toLowerCase() === ch.id);
                  if (firstMatch) setSelectedChatId(firstMatch.id);
                }}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-all ${
                  channelFilter === ch.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {ch.dot && <span className={`h-1.5 w-1.5 rounded-full ${ch.dot}`} />}
                {ch.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dashboard Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-[250px_1fr]">
          {/* Left Sidebar: Conversation List */}
          <aside className="border-b border-border bg-muted/20 md:border-b-0 md:border-r">
            <div className="flex items-center justify-between border-b border-border/60 p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                <span>Active Chats</span>
              </div>
              <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                AI Active
              </span>
            </div>

            <div className="divide-y divide-border/60">
              {filteredChats.map((chat) => {
                const isSelected = chat.id === selectedChatId;
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => setSelectedChatId(chat.id)}
                    className={`flex w-full items-start gap-2.5 p-2.5 text-left transition-colors ${
                      isSelected ? "bg-primary/10" : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="relative">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {chat.initials}
                      </div>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-background ${chat.channelBg}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span
                          className={`truncate text-xs ${
                            isSelected ? "font-bold text-foreground" : "font-medium text-foreground/90"
                          }`}
                        >
                          {chat.name}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{chat.time}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1">
                        <span
                          className={`rounded border px-1.5 py-0.2 text-[9px] font-semibold ${chat.tagColor}`}
                        >
                          {chat.tag}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.2 text-[9px] font-medium ${chat.channelColor}`}
                        >
                          {chat.channel}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Pane: Live Chat & AI Agent Flow */}
          <div className="flex flex-col bg-background/50">
            {/* Chat Header */}
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2">
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                    {activeChat.initials}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-background ${activeChat.channelBg}`}
                  />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-foreground">{activeChat.name}</span>
                    <span
                      className={`rounded border px-1.5 py-0.2 text-[9px] font-semibold ${activeChat.channelColor}`}
                    >
                      {activeChat.channel}
                    </span>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {activeChat.phone} · {activeChat.location}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold text-primary">
                <Bot className="h-3 w-3" />
                <span className="hidden sm:inline">Orbit AI Auto-Pilot:</span>
                <span>Active</span>
              </div>
            </div>

            {/* Conversation Stream */}
            <div className="flex-1 space-y-2.5 p-3.5">
              {activeChat.messages.map((m) => {
                if (m.isSystem) {
                  return (
                    <div
                      key={m.id}
                      className="mx-auto my-1 flex max-w-lg items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-[11px] text-primary"
                    >
                      <Zap className="h-3.5 w-3.5 shrink-0" />
                      <span>{m.text}</span>
                    </div>
                  );
                }

                if (m.isOrder) {
                  return (
                    <div
                      key={m.id}
                      className="mx-auto my-2 max-w-md rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                        <span className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                          <Package className="h-4 w-4" /> {m.orderId} Confirmed
                        </span>
                        <span className="font-extrabold text-foreground">{m.amount}</span>
                      </div>
                      <div className="mt-2 space-y-1 text-muted-foreground">
                        <div className="flex justify-between">
                          <span>Item:</span>
                          <span className="font-medium text-foreground">{m.item}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Payment:</span>
                          <span className="font-medium text-foreground">{m.method}</span>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{m.status}</span>
                      </div>
                    </div>
                  );
                }

                const isRight = m.side === "right";
                return (
                  <div key={m.id} className={`flex ${isRight ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-xs ${
                        isRight
                          ? "rounded-br-xs bg-primary text-primary-foreground"
                          : "rounded-bl-xs border border-border/80 bg-muted/60 text-foreground"
                      }`}
                    >
                      {m.ai && (
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold tracking-wider uppercase opacity-90">
                          <Bot className="h-3 w-3" /> Orbit AI Agent · {m.time}
                        </div>
                      )}
                      <div>{m.text}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* AI Copilot Suggestion Bar */}
            <div className="border-t border-border bg-muted/30 p-3">
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
                  <Bot className="h-4 w-4 text-primary" />
                  <span className="truncate">Orbit AI is monitoring and ready to assist...</span>
                </div>
                <Button size="sm" className="h-9 px-3 text-xs">
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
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

function getPlanFeatures(plan: any): string[] {
  if (Array.isArray(plan.features) && plan.features.length > 0) {
    return plan.features.map(String);
  }

  const items: string[] = [];
  if (plan.limit_monthly_messages > 0) {
    items.push(`${plan.limit_monthly_messages.toLocaleString()} messages / month`);
  }
  if (plan.limit_ai_tokens > 0) {
    items.push(`${(plan.limit_ai_tokens / 1000).toLocaleString()}k AI tokens`);
  } else if (plan.code === "trial" || plan.code === "professional") {
    items.push("Advanced AI assistant & memory");
  } else {
    items.push("Standard AI automated replies");
  }
  if (plan.limit_automations > 0) {
    items.push(
      `${plan.limit_automations} automated workflow${plan.limit_automations > 1 ? "s" : ""}`
    );
  }
  if (plan.limit_campaigns > 0) {
    items.push(
      `${plan.limit_campaigns} active campaign${plan.limit_campaigns > 1 ? "s" : ""}`
    );
  }
  if (plan.limit_inventory_items > 0) {
    items.push(
      `${plan.limit_inventory_items.toLocaleString()} catalog inventory items`
    );
  }
  if (plan.limit_storage_mb > 0) {
    items.push(
      `${plan.limit_storage_mb >= 1024 ? `${(plan.limit_storage_mb / 1024).toFixed(0)} GB` : `${plan.limit_storage_mb} MB`} file storage`
    );
  }
  if (items.length === 0) {
    items.push("Full platform access", "Email support");
  }
  return items;
}

function Pricing() {
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const { data: plansData = [], isLoading } = usePlans();
  const { data: subSys } = useSubscriptionSystemPublicInfo();

  const publicPlans = useMemo(() => {
    return (plansData || []).filter((p) => p.is_public !== false);
  }, [plansData]);

  const gridClass =
    publicPlans.length === 1
      ? "mx-auto max-w-md"
      : publicPlans.length === 2
      ? "mx-auto grid max-w-2xl gap-6 sm:grid-cols-2"
      : publicPlans.length === 3
      ? "mx-auto grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3"
      : publicPlans.length === 4
      ? "mx-auto grid max-w-7xl gap-6 sm:grid-cols-2 lg:grid-cols-4"
      : "mx-auto grid max-w-7xl gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5";

  return (
    <section id="pricing" className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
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

          {/* Billing Interval Toggle (Only visible if plans exist) */}
          {!isLoading && publicPlans.length > 0 && (
            <div className="mt-8 flex justify-center">
              <div className="inline-flex items-center rounded-full border border-border/70 bg-muted/40 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInterval("monthly")}
                  className={cn(
                    "rounded-full px-4 py-1.5 font-medium transition-all",
                    interval === "monthly"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Monthly billing
                </button>
                <button
                  type="button"
                  onClick={() => setInterval("yearly")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-4 py-1.5 font-medium transition-all",
                    interval === "yearly"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>Yearly billing</span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Save 15%
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Featured Special Subscription Package (When Publicly Listed) */}
        {!isLoading && subSys?.enabled && (
          <div className="mx-auto mt-12 max-w-4xl">
            <div className="relative overflow-hidden rounded-2xl border-2 border-primary/50 bg-gradient-to-b from-primary/10 via-card to-card p-6 sm:p-8 shadow-elevated">
              <div className="absolute right-0 top-0 h-40 w-40 bg-primary/10 blur-3xl -z-10" />
              <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-primary text-primary-foreground font-semibold px-2.5 py-0.5 text-xs">
                      <Sparkles className="mr-1 h-3.5 w-3.5" />
                      Special Subscription License
                    </Badge>
                    <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-medium">
                      1st Month Included Free
                    </Badge>
                  </div>
                  <h3 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    {subSys.name || "Special System License"}
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                    {subSys.description || "Get lifetime access to the specialized AI platform system. Pay the one-time access fee today which includes your full first month free, followed by an affordable monthly subscription renewal."}
                  </p>
                  <ul className="grid gap-2 text-xs sm:grid-cols-2 pt-1">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>One-time setup fee: <strong>৳{Number(subSys?.onetime_fee ?? (subSys as any)?.onetimeFee ?? 5000).toLocaleString()} BDT</strong></span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>Subsequent renewal: <strong>৳{Number(subSys?.monthly_fee ?? (subSys as any)?.monthlyFee ?? 1000).toLocaleString()} BDT / month</strong></span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>Unlocks dedicated parallel subscription mode</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>Lifetime switch between standard and special modes</span>
                    </li>
                  </ul>
                </div>

                <div className="flex flex-col items-center md:items-end justify-center shrink-0 border-t md:border-t-0 md:border-l border-border/80 pt-4 md:pt-0 md:pl-8">
                  <div className="text-center md:text-right">
                    <div className="text-xs uppercase font-medium text-muted-foreground">One-time setup</div>
                    <div className="mt-1 flex items-baseline justify-center md:justify-end gap-1">
                      <span className="text-3xl sm:text-4xl font-extrabold text-foreground">৳{Number(subSys?.onetime_fee ?? (subSys as any)?.onetimeFee ?? 5000).toLocaleString()}</span>
                      <span className="text-xs text-muted-foreground font-medium">BDT</span>
                    </div>
                    <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      Includes 1st Month Free
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Then ৳{Number(subSys?.monthly_fee ?? (subSys as any)?.monthlyFee ?? 1000).toLocaleString()} / mo thereafter
                    </div>
                  </div>
                  <div className="mt-4 w-full md:w-auto">
                    <Button asChild size="lg" className="w-full gap-2 shadow-md font-semibold">
                      <Link to="/billing" search={{}}>
                        <Zap className="h-4 w-4" /> Get Special License
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Loading Skeletons */}
        {isLoading && (
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex flex-col rounded-2xl border border-border bg-card/50 p-6 animate-pulse"
              >
                <div className="h-5 w-24 rounded bg-muted" />
                <div className="mt-2 h-4 w-40 rounded bg-muted/60" />
                <div className="mt-6 h-8 w-28 rounded bg-muted" />
                <div className="mt-6 flex-1 space-y-3">
                  <div className="h-4 w-full rounded bg-muted/50" />
                  <div className="h-4 w-3/4 rounded bg-muted/50" />
                  <div className="h-4 w-4/5 rounded bg-muted/50" />
                </div>
                <div className="mt-6 h-10 w-full rounded-md bg-muted" />
              </div>
            ))}
          </div>
        )}

        {/* Empty State: No Publicly Listed Plans */}
        {!isLoading && publicPlans.length === 0 && !subSys?.enabled && (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/40 p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <CreditCard className="h-6 w-6 text-muted-foreground" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              No Pricing Plans Available
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              There are currently no publicly listed pricing plans available. Please check back later or contact our team for assistance.
            </p>
            <div className="mt-6">
              <Button asChild variant="outline">
                <Link to="/auth">Contact Us</Link>
              </Button>
            </div>
          </div>
        )}

        {/* Dynamic Live Public Plans */}
        {!isLoading && publicPlans.length > 0 && (
          <div className={cn("mt-14", gridClass)}>
            {publicPlans.map((p) => {
              const isEnterprise = p.code === "enterprise";
              const isTrial = p.code === "trial";
              const isPopular = p.code === "professional";
              const priceMonthly = p.price_monthly_cents;
              const priceYearly = p.price_yearly_cents;
              const isFree = !isEnterprise && !isTrial && priceMonthly === 0 && priceYearly === 0;
              const displayMonthly =
                interval === "yearly" ? Math.round(priceYearly / 12) : priceMonthly;
              const features = getPlanFeatures(p);

              const ctaText = isEnterprise
                ? "Talk to sales"
                : isTrial
                ? `Start ${p.trial_days > 0 ? `${p.trial_days}-day` : "14-day"} trial`
                : isFree
                ? "Start free"
                : "Get started";

              return (
                <div
                  key={p.id || p.code}
                  className={cn(
                    "relative flex flex-col rounded-2xl border p-6 transition-all",
                    isPopular
                      ? "border-primary bg-card shadow-lg ring-1 ring-primary/30"
                      : "border-border bg-card hover:border-border/80"
                  )}
                >
                  {isPopular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary-foreground shadow-sm">
                      Most popular
                    </span>
                  )}
                  <h3 className="text-lg font-semibold text-foreground">{p.name}</h3>
                  <p className="mt-1 min-h-[2.5rem] text-sm text-muted-foreground line-clamp-2">
                    {p.description || "Designed to power your business communications."}
                  </p>

                  <div className="mt-5 flex items-baseline gap-1">
                    {isEnterprise ? (
                      <>
                        <span className="text-3xl font-semibold tracking-tight text-foreground">
                          Custom
                        </span>
                        <span className="text-sm text-muted-foreground">/ tailored</span>
                      </>
                    ) : isTrial ? (
                      <>
                        <span className="text-4xl font-semibold tracking-tight text-foreground">
                          ৳0
                        </span>
                        <span className="text-sm text-muted-foreground">
                          /{p.trial_days > 0 ? `${p.trial_days}-day trial` : "14-day trial"}
                        </span>
                      </>
                    ) : isFree ? (
                      <>
                        <span className="text-4xl font-semibold tracking-tight text-foreground">
                          Free
                        </span>
                        <span className="text-sm text-muted-foreground">forever</span>
                      </>
                    ) : interval === "yearly" ? (
                      <>
                        <span className="text-4xl font-semibold tracking-tight text-foreground">
                          ৳{priceYearly.toLocaleString()}
                        </span>
                        <span className="text-sm text-muted-foreground">/year</span>
                      </>
                    ) : (
                      <>
                        <span className="text-4xl font-semibold tracking-tight text-foreground">
                          ৳{priceMonthly.toLocaleString()}
                        </span>
                        <span className="text-sm text-muted-foreground">/month</span>
                      </>
                    )}
                  </div>

                  {interval === "yearly" && !isEnterprise && !isTrial && !isFree ? (
                    <div className="mt-1.5 text-[13px] sm:text-sm font-medium text-muted-foreground">
                      ৳{displayMonthly.toLocaleString()} /month (billed annually)
                    </div>
                  ) : (
                    <div className="mt-1.5 h-5" aria-hidden="true" />
                  )}

                  <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                    {features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span className="text-foreground/90">{f}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    asChild
                    variant={isPopular ? "default" : "outline"}
                    className="mt-6 w-full"
                  >
                    <Link to="/auth">{ctaText}</Link>
                  </Button>
                </div>
              );
            })}
          </div>
        )}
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
          <Link to="/data-deletion" className="transition-colors hover:text-foreground">
            Data Deletion
          </Link>
        </div>
      </div>
    </footer>
  );
}

