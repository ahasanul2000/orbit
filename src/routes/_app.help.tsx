import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, LifeBuoy, MessageCircle, Search, Video } from "lucide-react";

import { PageShell } from "@/components/orbit/page-shell";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/help")({
  head: () => ({ meta: [{ title: "Help — Orbit Chatbot" }] }),
  component: HelpPage,
});

const ARTICLES = [
  { title: "Getting started with Orbit Chatbot", cat: "Basics" },
  { title: "Connect WhatsApp Business (Cloud API)", cat: "Inbox" },
  { title: "Connect Facebook Messenger", cat: "Inbox" },
  { title: "Connect Instagram Direct", cat: "Inbox" },
  { title: "Building your first AI agent", cat: "AI" },
  { title: "Managing contacts and segments", cat: "Contacts" },
  { title: "Sending your first campaign", cat: "Marketing" },
];

const CHANNEL_SETUP = [
  {
    name: "WhatsApp Business",
    steps: [
      "Meta for Developers e ekta Business type app create koro.",
      "WhatsApp product add koro, phone number connect koro, permanent System User token generate koro (scopes: whatsapp_business_messaging, whatsapp_business_management).",
      "Settings → Integrations → WhatsApp e Phone Number ID, Access Token, App Secret paste kore Save & test click koro.",
      "Meta app → WhatsApp → Configuration → Webhooks e amader Callback URL + Verify Token paste koro, 'messages' field subscribe koro.",
    ],
  },
  {
    name: "Facebook Messenger",
    steps: [
      "Meta app e Messenger product add koro, tomar Facebook Page connect koro.",
      "Page-scoped permanent access token generate koro (pages_messaging permission diye).",
      "Settings → Integrations → Messenger e Page ID, Access Token, App Secret paste kore Save & test.",
      "Messenger → Settings → Webhooks e Callback URL + Verify Token bosao, 'messages' + 'messaging_postbacks' subscribe koro.",
    ],
  },
  {
    name: "Instagram Direct",
    steps: [
      "Instagram account ta Business/Creator hote hobe ebong Facebook Page er sathe linked thakte hobe.",
      "Meta app e Instagram product add koro, IG Business Account connect koro, permanent Page token generate koro (instagram_basic + instagram_manage_messages + pages_manage_metadata).",
      "Settings → Integrations → Instagram e IG Business ID, Page ID, Access Token, App Secret paste kore Save & test.",
      "Webhooks tab e Callback URL + Verify Token bosao ebong 'messages' subscribe koro.",
    ],
  },
];

function HelpPage() {
  return (
    <PageShell title="Help center" description="Guides, videos and answers to keep you moving.">
      <Card className="p-6">
        <div className="relative mx-auto max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search help articles…" className="h-11 pl-10" />
        </div>
      </Card>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          { icon: BookOpen, title: "Documentation", hint: "In-depth guides" },
          { icon: Video, title: "Video tutorials", hint: "Watch and learn" },
          { icon: MessageCircle, title: "Chat with us", hint: "Avg reply < 2min" },
        ].map((a) => (
          <Card key={a.title} className="cursor-pointer p-5 transition hover:border-primary/40 hover:shadow-elevated">
            <a.icon className="h-5 w-5 text-primary" />
            <div className="mt-3 text-sm font-semibold">{a.title}</div>
            <div className="text-xs text-muted-foreground">{a.hint}</div>
          </Card>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold">Popular articles</h2>
      <Card className="divide-y">
        {ARTICLES.map((a) => (
          <a key={a.title} href="#" className="flex items-center gap-3 p-4 transition hover:bg-secondary/40">
            <BookOpen className="h-4 w-4 text-muted-foreground" />
            <div className="flex-1">
              <div className="text-sm font-medium">{a.title}</div>
              <div className="text-xs text-muted-foreground">{a.cat}</div>
            </div>
          </a>
        ))}
      </Card>

      <h2 className="mt-8 mb-3 text-sm font-semibold">Channel setup guides</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {CHANNEL_SETUP.map((c) => (
          <Card key={c.name} className="p-5">
            <div className="text-sm font-semibold">{c.name}</div>
            <ol className="mt-3 space-y-2">
              {c.steps.map((s, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span className="text-muted-foreground">{s}</span>
                </li>
              ))}
            </ol>
            <a
              href="/settings"
              className="mt-3 inline-block text-xs font-medium text-primary hover:underline"
            >
              Open Settings → Integrations →
            </a>
          </Card>
        ))}
      </div>

      <Card className="mt-6 flex items-center gap-4 p-5">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><LifeBuoy className="h-5 w-5" /></div>
        <div className="flex-1">
          <div className="text-sm font-semibold">Still need help?</div>
          <div className="text-xs text-muted-foreground">Our team responds within 2 hours on business days.</div>
        </div>
        <Button>Contact support</Button>
      </Card>
    </PageShell>
  );
}
