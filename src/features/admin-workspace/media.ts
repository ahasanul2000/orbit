// [ADMIN-WORKSPACE · Ahasanul] The media columns on Workspace access: which
// channel providers each covers, and its brand colour.
import { Facebook, Globe, Instagram, MessageCircle, Video, type LucideIcon } from "lucide-react";

import type { WorkspaceChannel } from "./admin-workspace.functions";

export type MediaKey = "facebook" | "instagram" | "whatsapp" | "tiktok" | "webchat";

export type Media = {
  key: MediaKey;
  label: string;
  Icon: LucideIcon;
  /** The chip in the table. */
  chip: string;
  /** The text colour for the card's heading. */
  text: string;
  /** What one of them is called in the card. */
  item: string;
};

export const MEDIA: Media[] = [
  {
    key: "facebook",
    label: "Facebook",
    Icon: Facebook,
    chip: "bg-[#1877F2] text-white",
    text: "text-[#1877F2]",
    item: "Pages",
  },
  {
    key: "instagram",
    label: "Instagram",
    Icon: Instagram,
    chip: "bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white",
    text: "text-[#dd2a7b]",
    item: "Accounts",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    Icon: MessageCircle,
    chip: "bg-[#25D366] text-white",
    text: "text-[#1da851]",
    item: "Numbers",
  },
  {
    key: "tiktok",
    label: "TikTok",
    Icon: Video,
    chip: "bg-foreground text-background",
    text: "text-foreground",
    item: "Accounts",
  },
  {
    key: "webchat",
    label: "Web chat",
    Icon: Globe,
    chip: "bg-primary text-primary-foreground",
    text: "text-primary",
    item: "Websites",
  },
];

/** The channels a column counts. Facebook counts its Pages; the Facebook
 *  accounts that connected them are shown in its card. */
export function channelsOf(channels: WorkspaceChannel[], key: MediaKey): WorkspaceChannel[] {
  const provider = key === "facebook" ? "messenger" : key;
  return channels.filter((c) => c.provider === provider);
}

export function facebookAccounts(channels: WorkspaceChannel[]): WorkspaceChannel[] {
  return channels.filter((c) => c.provider === "facebook_account");
}

/** Not connected, or connected with something wrong. */
export function hasProblem(c: WorkspaceChannel): boolean {
  return c.status !== "connected" || !!c.problem;
}
