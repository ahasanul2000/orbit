import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Globe,
  LifeBuoy,
  Mail,
  MessageCircle,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { PageShell } from "@/components/orbit/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_app/help")({
  head: () => ({ meta: [{ title: "Help & Setup Guide — Orbit Chatbot" }] }),
  component: HelpPage,
});

const SUPPORT_EMAIL = "support@orbitchatbot.com";

const CHANNEL_SETUP = [
  {
    name: "WhatsApp Business (Cloud API)",
    badge: "Official Meta API",
    badgeColor: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    icon: MessageSquare,
    accent: "text-emerald-500",
    steps: [
      {
        title: "Meta Developer App তৈরি করুন",
        desc: "developers.facebook.com-এ লগইন করে একটি 'Business' টাইপের অ্যাপ তৈরি করুন।",
      },
      {
        title: "হোয়াটসঅ্যাপ প্রোডাক্ট ও নম্বর যুক্ত করুন",
        desc: "অ্যাপ ড্যাশবোর্ড থেকে 'WhatsApp' প্রোডাক্ট যোগ করুন এবং আপনার অফিসিয়াল বিজনেস ফোন নম্বর যুক্ত করুন।",
      },
      {
        title: "Permanent System User Token নিন",
        desc: "Meta Business Suite → Settings → System Users থেকে একটি Permanent Token জেনারেট করুন (পারমিশন: whatsapp_business_messaging, whatsapp_business_management)।",
      },
      {
        title: "অরবিট সেটিংসে তথ্য সেভ করুন",
        desc: "Settings → Integrations → WhatsApp-এ গিয়ে Phone Number ID, WhatsApp Business Account ID, Access Token এবং App Secret দিয়ে 'Save & Test' করুন।",
      },
      {
        title: "Webhooks কনফিগার করুন",
        desc: "Meta App → WhatsApp → Configuration-এ গিয়ে Webhooks সেকশনে Callback URL ও Verify Token সেট করে 'messages' ফিল্ড সাবস্ক্রাইব করুন।",
      },
    ],
  },
  {
    name: "Facebook Messenger",
    badge: "Instant Sync",
    badgeColor: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    icon: MessageCircle,
    accent: "text-blue-500",
    steps: [
      {
        title: "Meta App-এ Messenger প্রোডাক্ট যোগ করুন",
        desc: "developers.facebook.com-এ গিয়ে আপনার অ্যাপে 'Messenger' প্রোডাক্ট যোগ করুন।",
      },
      {
        title: "ফেসবুক পেজ লিংক ও পারমিশন নিন",
        desc: "আপনার অফিসিয়াল Facebook Page সিলেক্ট করুন এবং Page-scoped Permanent Token জেনারেট করুন (প্রয়োজনীয় পারমিশন: pages_messaging, pages_show_list, pages_manage_metadata)।",
      },
      {
        title: "অরবিটে পেজ কানেক্ট করুন",
        desc: "Settings → Integrations → Messenger-এ গিয়ে Page ID, Access Token এবং App Secret দিয়ে সেভ করুন (অথবা ডিরেক্ট 'Connect with Facebook' ব্যবহার করুন)।",
      },
      {
        title: "Webhooks সাবস্ক্রিপশন সম্পন্ন করুন",
        desc: "Messenger Settings → Webhooks-এ Callback URL ও Verify Token দিয়ে 'messages' এবং 'messaging_postbacks' সাবস্ক্রাইব করুন। পেজের ইনবক্স স্বয়ংক্রিয়ভাবে অরবিটে লাইভ হয়ে যাবে।",
      },
    ],
  },
  {
    name: "Instagram Direct",
    badge: "Professional Account",
    badgeColor: "bg-pink-500/10 text-pink-600 border-pink-500/20",
    icon: Sparkles,
    accent: "text-pink-500",
    steps: [
      {
        title: "প্রফেশনাল অ্যাকাউন্ট ও ফেসবুক পেজ লিংক",
        desc: "ইনস্টাগ্রাম অ্যাকাউন্টটি অবশ্যই Professional (Business বা Creator) হতে হবে এবং আপনার Facebook Page-এর সাথে সংযুক্ত থাকতে হবে।",
      },
      {
        title: "Instagram Message Access চালু করুন (গুরুত্বপূর্ণ)",
        desc: "ইনস্টাগ্রাম মোবাইল অ্যাপে গিয়ে Settings & privacy → Messages and story replies → Connected tools → 'Allow access to messages' অপশনটি চালু করুন।",
      },
      {
        title: "Meta App পারমিশন অনুমোদন",
        desc: "Meta App-এ Instagram প্রোডাক্ট যুক্ত করে instagram_basic, instagram_manage_messages ও pages_manage_metadata পারমিশন সক্রিয় করুন।",
      },
      {
        title: "অরবিটে যুক্তকরণ ও Webhook সাবস্ক্রাইব",
        desc: "Settings → Integrations → Instagram-এ IG Business Account ID ও Token সেভ করুন এবং Webhook-এ 'messages' ফিল্ড সাবস্ক্রাইব করুন।",
      },
    ],
  },
  {
    name: "Website Live Chat (Web Widget)",
    badge: "1-Minute Setup",
    badgeColor: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20",
    icon: Globe,
    accent: "text-indigo-500",
    steps: [
      {
        title: "ওয়েবচ্যাট সেটিংসে যান",
        desc: "Settings → Integrations → Web Chat-এ গিয়ে 'Configure' বা 'Connect Web Chat' বাটনে ক্লিক করুন।",
      },
      {
        title: "উইজেট ও ব্র্যান্ডিং কাস্টমাইজ করুন",
        desc: "আপনার ওয়েবসাইটের ডোমেইন URL, ডিসপ্লে নেম, ব্র্যান্ড কালার (Hex Code) এবং অটোমেটিক ওয়েলকাম মেসেজ সেট করে 'Save settings' চাপুন।",
      },
      {
        title: "ইউনিক এম্বেড স্ক্রিপ্ট কোড কপি করুন",
        desc: "সিস্টেম স্বয়ংক্রিয়ভাবে আপনার জন্য একটি ১-লাইনের জাভাস্ক্রিপ্ট কোড তৈরি করবে (যেমন: <script defer src='...widget' data-site-key='...'></script>)। সেটি কপি করুন।",
      },
      {
        title: "ওয়েবসাইটে পেস্ট করে লাইভ করুন",
        desc: "আপনার ওয়েবসাইটের HTML ফাইলের </body> ট্যাগের ঠিক আগে কোডটি পেস্ট করুন (WordPress, Shopify বা যেকোনো Custom সাইটে তাৎক্ষণিক লাইভ চ্যাট চালু হবে)।",
      },
    ],
  },
];

function HelpPage() {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      toast.success("Support email copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy email");
    }
  };

  return (
    <PageShell
      title="Help & Channel Setup"
      description="Step-by-step technical guides for connecting messaging channels and reaching direct support."
    >
      {/* Channel Setup Guides Grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {CHANNEL_SETUP.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.name} className="flex flex-col justify-between p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10">
                      <Icon className={`h-5 w-5 ${c.accent}`} />
                    </div>
                    <div>
                      <div className="text-base font-semibold tracking-tight">{c.name}</div>
                    </div>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${c.badgeColor}`}>
                    {c.badge}
                  </Badge>
                </div>

                <div className="mt-5 space-y-3.5">
                  {c.steps.map((s, i) => (
                    <div key={i} className="flex items-start gap-3 text-xs">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-foreground">{s.title}</div>
                        <div className="mt-0.5 text-muted-foreground leading-relaxed">{s.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-border">
                <a
                  href="/settings"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  Configure in Settings → Integrations
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Support Card with Real Support Email */}
      <Card className="mt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 p-6 border-primary/20 bg-primary/[0.02]">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <LifeBuoy className="h-6 w-6" />
          </div>
          <div>
            <div className="text-base font-semibold">সরাসরি সহায়তা ও টেকনিক্যাল সাপোর্ট</div>
            <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
              চ্যানেল কানেকশন বা যেকোনো টেকনিক্যাল সমস্যায় আমাদের অফিসিয়াল সাপোর্ট টিমের সাথে সরাসরি যোগাযোগ করুন।
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs font-mono font-medium text-foreground px-2.5 py-1 rounded-md bg-secondary">
                {SUPPORT_EMAIL}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 flex-1 sm:flex-initial"
            onClick={handleCopyEmail}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy Email"}
          </Button>

          <Button asChild size="sm" className="gap-1.5 flex-1 sm:flex-initial">
            <a href={`mailto:${SUPPORT_EMAIL}`}>
              <Mail className="h-3.5 w-3.5" />
              Mail Us
            </a>
          </Button>
        </div>
      </Card>
    </PageShell>
  );
}
