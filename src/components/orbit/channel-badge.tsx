import { AtSign, Globe, Instagram, MessageCircle, Phone, Video } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ChannelKey = "whatsapp" | "messenger" | "instagram" | "tiktok" | "email" | "sms" | "webchat" | string;

type ChannelMeta = {
  label: string;
  Icon: LucideIcon;
  /** tailwind classes for background + icon color */
  className: string;
};

const META: Record<string, ChannelMeta> = {
  facebook:  { label: "Facebook",  Icon: MessageCircle, className: "bg-blue-500/15 text-blue-500" },
  whatsapp:  { label: "WhatsApp",  Icon: MessageCircle, className: "bg-emerald-500/15 text-emerald-500" },
  messenger: { label: "Messenger", Icon: MessageCircle, className: "bg-sky-500/15 text-sky-500" },
  instagram: { label: "Instagram", Icon: Instagram,     className: "bg-fuchsia-500/15 text-fuchsia-500" },
  tiktok:    { label: "TikTok",    Icon: Video,         className: "bg-cyan-500/15 text-cyan-400 dark:bg-cyan-400/20" },
  email:     { label: "Email",     Icon: AtSign,        className: "bg-amber-500/15 text-amber-500" },
  sms:       { label: "SMS",       Icon: Phone,         className: "bg-violet-500/15 text-violet-500" },
  webchat:   { label: "Web chat",  Icon: Globe,         className: "bg-primary/15 text-primary" },
};

export function channelMeta(channel: ChannelKey): ChannelMeta {
  return META[channel] ?? { label: channel, Icon: MessageCircle, className: "bg-muted text-muted-foreground" };
}

export function ChannelIcon({ channel, className }: { channel: ChannelKey; className?: string }) {
  const m = channelMeta(channel);
  return (
    <span
      title={m.label}
      className={cn(
        "inline-grid h-5 w-5 place-items-center rounded-full ring-1 ring-inset ring-border/50",
        m.className,
        className,
      )}
    >
      <m.Icon className="h-3 w-3" />
    </span>
  );
}

export function ChannelBadge({ channel, className }: { channel: ChannelKey; className?: string }) {
  const m = channelMeta(channel);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        m.className,
        className,
      )}
    >
      <m.Icon className="h-3 w-3" />
      {m.label}
    </span>
  );
}
