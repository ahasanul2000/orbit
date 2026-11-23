import {
  LayoutDashboard,
  Inbox,
  MessageSquare,
  Contact,
  Bot,
  Workflow,
  Megaphone,
  Zap,
  Mail,
  BarChart3,
  BookOpen,
  Package,
  UserRound,
  Settings,
  CreditCard,
  LifeBuoy,
  Filter,
  Sparkles, // [AI-POSTS · Ahasanul] icon for the AI Posts menu item
  Calculator, // [ACCOUNTING · Ahasanul] icon for the Accounting menu item
  MessageSquareReply, // [COMMON-REPLIES · Ahasanul] icon for the Common replies menu item
  KeyRound, // [BYOK · Ahasanul] icon for the My API keys menu item
  Users,
  History,
  UserCheck,
  Youtube,
  ShoppingBag, // [ORDERS · Ahasanul] icon for the Orders menu item
  Store, // [SHOP · Ahasanul] icon for the Sales menu item
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type NavItem = {
  title: string;
  to: string;
  icon: LucideIcon;
  section: "workspace" | "growth" | "system";
  hidden?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { title: "Dashboard", to: "/dashboard", icon: LayoutDashboard, section: "workspace" },
  { title: "Inbox", to: "/inbox", icon: Inbox, section: "workspace" },
  { title: "Comments", to: "/comments", icon: MessageSquare, section: "workspace" },
  { title: "YouTube", to: "/youtube", icon: Youtube, section: "workspace" },
  // [AI-POSTS · Ahasanul] Sidebar link to the AI Posts page (src/features/ai-posts)
  { title: "AI Posts", to: "/posts", icon: Sparkles, section: "workspace" },
  { title: "AI Agent", to: "/ai", icon: Bot, section: "workspace" },
  { title: "Inventory", to: "/inventory", icon: Package, section: "workspace" },
  // [ORDERS · Ahasanul] Orders made from the inbox, with customer messages (src/features/orders)
  { title: "Orders", to: "/orders", icon: ShoppingBag, section: "workspace" },
  // [SHOP · Ahasanul] Shop: sales numbers, customers and each Facebook Page's public shop (src/features/sales, src/features/shop)
  { title: "Shop", to: "/sales", icon: Store, section: "workspace" },
  // [COMMON-REPLIES · Ahasanul] Fixed answers sent before the AI (src/features/common-replies)
  { title: "Common replies", to: "/common-replies", icon: MessageSquareReply, section: "workspace" },
  { title: "Knowledge Base", to: "/knowledge", icon: BookOpen, section: "workspace" },
  // [BYOK · Ahasanul] Own provider keys on the Subscription mode (src/features/byok)
  { title: "My API keys", to: "/ai-keys", icon: KeyRound, section: "workspace" },
  { title: "Automation", to: "/automation", icon: Workflow, section: "workspace", hidden: true },
  { title: "Emails", to: "/emails", icon: Mail, section: "workspace" },
  { title: "Contacts", to: "/contacts", icon: Contact, section: "workspace" },
  { title: "Leads management", to: "/leads", icon: UserCheck, section: "workspace" },

  { title: "Marketing", to: "/marketing", icon: Megaphone, section: "growth", hidden: true },
  { title: "Segments", to: "/segments", icon: Filter, section: "growth", hidden: true },
  { title: "Analytics", to: "/analytics", icon: BarChart3, section: "growth", hidden: true },
  { title: "Team", to: "/team", icon: UserRound, section: "growth", hidden: true },

  { title: "Users", to: "/users", icon: Users, section: "system" },
  { title: "Users Activities", to: "/users-activities", icon: History, section: "system" },
  { title: "Billing", to: "/billing", icon: CreditCard, section: "system" },
  // [ACCOUNTING · Ahasanul] Each user's own AI cost; owners and admins see the team (src/features/accounting)
  { title: "Accounting", to: "/accounting", icon: Calculator, section: "system" },
  { title: "Settings", to: "/settings", icon: Settings, section: "system" },
  { title: "Help", to: "/help", icon: LifeBuoy, section: "system" },
];
