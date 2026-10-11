// Deterministic demo-data generators. Used for modules whose backend
// integrations aren't wired yet, so nothing looks empty.
import {
  addDays,
  addHours,
  formatDistanceToNowStrict,
  subDays,
  subHours,
  subMinutes,
} from "date-fns";

const FIRST = [
  "Amelia", "Jordan", "Priya", "Miguel", "Aisha", "Lucas", "Sofia", "Noah",
  "Zara", "Ethan", "Mei", "Kai", "Isabella", "Omar", "Yuki", "Diego",
  "Hannah", "Leo", "Nia", "Rohan",
];
const LAST = [
  "Chen", "Martinez", "Patel", "Kowalski", "Okafor", "Nguyen", "Silva",
  "Andersen", "Ivanov", "Rossi", "Yamada", "Dubois", "Khan", "Fischer",
  "Costa", "Reyes", "Novak", "Haddad", "Berg", "Sato",
];
const COMPANIES = [
  { name: "Northwind Labs", industry: "SaaS", size: "50-200" },
  { name: "Helios Fintech", industry: "Fintech", size: "200-1k" },
  { name: "Meridian Health", industry: "Healthtech", size: "1k+" },
  { name: "Atlas Logistics", industry: "Logistics", size: "500-1k" },
  { name: "Kairos Retail", industry: "E-commerce", size: "50-200" },
  { name: "Vertex Studios", industry: "Design", size: "10-50" },
  { name: "Ember Foods", industry: "F&B", size: "200-500" },
  { name: "Aurora Travel", industry: "Travel", size: "50-200" },
  { name: "Nimbus Cloud", industry: "Infra", size: "500-1k" },
  { name: "Solstice Media", industry: "Media", size: "50-200" },
];
const TAGS = ["VIP", "Enterprise", "SMB", "Trial", "Renewal", "Champion", "At-Risk"];
const CHANNELS = ["email", "whatsapp", "messenger", "instagram", "webchat"] as const;
const STAGES = ["New", "Qualified", "Proposal", "Negotiation", "Won"] as const;

function seeded(n: number) {
  let x = Math.sin(n * 9999) * 10000;
  return x - Math.floor(x);
}
function pick<T>(arr: readonly T[], i: number) {
  return arr[Math.floor(seeded(i) * arr.length)];
}
function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export type DemoContact = {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  industry: string;
  title: string;
  tags: string[];
  score: number;
  avatar: string;
  initials: string;
  createdAt: Date;
  lastActivity: Date;
};

export function demoContacts(count = 40): DemoContact[] {
  const out: DemoContact[] = [];
  for (let i = 0; i < count; i++) {
    const first = pick(FIRST, i + 1);
    const last = pick(LAST, i + 7);
    const comp = pick(COMPANIES, i + 3);
    const name = `${first} ${last}`;
    out.push({
      id: `c-${i}`,
      name,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${comp.name.toLowerCase().replace(/\s+/g, "")}.com`,
      phone: `+1 (${200 + Math.floor(seeded(i + 11) * 799)}) ${100 + Math.floor(seeded(i + 12) * 899)}-${1000 + Math.floor(seeded(i + 13) * 8999)}`,
      company: comp.name,
      industry: comp.industry,
      title: pick(["CEO", "CTO", "Head of Ops", "VP Sales", "Product Lead", "Founder", "Growth Lead"], i + 5),
      tags: Array.from({ length: 1 + Math.floor(seeded(i + 21) * 2) }, (_, k) => pick(TAGS, i + k + 33)),
      score: Math.floor(30 + seeded(i + 41) * 70),
      avatar: "",
      initials: initials(name),
      createdAt: subDays(new Date(), Math.floor(seeded(i + 55) * 120)),
      lastActivity: subHours(new Date(), Math.floor(seeded(i + 66) * 240)),
    });
  }
  return out;
}

export type DemoDeal = {
  id: string;
  title: string;
  amount: number;
  stage: (typeof STAGES)[number];
  contact: string;
  company: string;
  owner: string;
  closeDate: Date;
  probability: number;
};
export function demoDeals(count = 24): DemoDeal[] {
  const contacts = demoContacts(count);
  const owners = ["Amelia Chen", "Jordan Patel", "Miguel Silva", "Aisha Khan"];
  return contacts.map((c, i) => ({
    id: `d-${i}`,
    title: `${c.company} — ${pick(["Q3 Expansion", "Renewal", "New Deal", "Upsell", "Pilot"], i + 2)}`,
    amount: Math.floor(2000 + seeded(i + 77) * 98000),
    stage: pick(STAGES, i + 4),
    contact: c.name,
    company: c.company,
    owner: pick(owners, i + 8),
    closeDate: addDays(new Date(), Math.floor(seeded(i + 88) * 60) - 10),
    probability: [10, 25, 50, 75, 100][STAGES.indexOf(pick(STAGES, i + 4))],
  }));
}

export type DemoTask = {
  id: string;
  title: string;
  due: Date;
  priority: "low" | "medium" | "high" | "urgent";
  status: "todo" | "in_progress" | "done";
  assignee: string;
  related: string;
};
export function demoTasks(count = 18): DemoTask[] {
  return Array.from({ length: count }, (_, i) => {
    const c = demoContacts(count)[i];
    return {
      id: `t-${i}`,
      title: pick(
        ["Follow up on proposal", "Schedule discovery call", "Send renewal quote", "Prepare demo", "Review contract", "Call about integration"],
        i + 3,
      ),
      due: addHours(new Date(), Math.floor(seeded(i + 90) * 240) - 24),
      priority: pick(["low", "medium", "high", "urgent"] as const, i + 12),
      status: pick(["todo", "in_progress", "done"] as const, i + 18),
      assignee: pick(["Amelia Chen", "Jordan Patel", "Miguel Silva", "You"], i + 4),
      related: c.name,
    };
  });
}

export type DemoConversation = {
  id: string;
  contact: DemoContact;
  channel: (typeof CHANNELS)[number];
  preview: string;
  unread: number;
  status: "open" | "pending" | "resolved";
  lastAt: Date;
  tags: string[];
};
export function demoConversations(count = 14): DemoConversation[] {
  const contacts = demoContacts(count);
  const previews = [
    "Hey — I saw your pricing update, can we hop on a call this week?",
    "Thanks for the demo yesterday, we're comparing with two others.",
    "The invoice for last month looks off. Could you verify?",
    "Our team loves the new automation feature. Any beta of the next one?",
    "We're ready to move forward — can you send the contract?",
    "Quick question about the integration with our data warehouse.",
    "Need help onboarding two new users on our workspace.",
    "The AI agent misrouted a ticket. Sharing screenshot now.",
  ];
  return contacts.map((c, i) => ({
    id: `conv-${i}`,
    contact: c,
    channel: pick(CHANNELS, i + 5),
    preview: pick(previews, i + 2),
    unread: seeded(i + 44) > 0.6 ? 1 + Math.floor(seeded(i + 51) * 3) : 0,
    status: pick(["open", "pending", "resolved"] as const, i + 7),
    lastAt: subMinutes(new Date(), Math.floor(seeded(i + 66) * 60 * 48)),
    tags: seeded(i + 3) > 0.5 ? [pick(TAGS, i + 88)] : [],
  }));
}

export type DemoMessage = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  at: Date;
  sender: string;
  isAi?: boolean;
  status?: "sent" | "delivered" | "read";
  attachments?: { name: string; kind: "image" | "file"; size?: string }[];
};

const INBOUND_LINES = [
  "Hi! I wanted to follow up on the demo from last week.",
  "Do you offer volume discounts for teams above 100 seats?",
  "Our procurement needs a signed DPA before we can move forward.",
  "Quick question — does your platform support SSO with Okta?",
  "Attached is the RFP with our requirements, please have a look.",
  "We are comparing you with two other vendors, honest question — why you?",
  "Any chance we can add two more users to our trial workspace?",
  "The dashboard is loading a bit slow for our EU team today.",
  "Can you share the integration docs for the data warehouse connector?",
  "We're aiming to sign this quarter. What does onboarding look like?",
];
const OUTBOUND_LINES = [
  "Absolutely — I can pull that together and share by end of day.",
  "Great question. We have tiered pricing that scales with seats — happy to walk you through it.",
  "Sending our standard DPA over now, let me know if you need any changes.",
  "Yes, SSO with Okta / Azure AD / Google is available on the Pro plan and above.",
  "Thanks for sharing — I'll review with our solutions team and revert tomorrow.",
  "Our differentiator is the built-in AI employees and unified customer OS. Let me set up a deep dive.",
  "Done — I've bumped your workspace to 15 seats for the remainder of the trial.",
  "Looking into the EU latency now, will update you within the hour.",
  "Here's the connector guide: https://docs.orbit.ai/warehouses — ping me if anything is unclear.",
  "Onboarding is a 2-week guided flow with a dedicated CSM. I'll send the plan.",
];

export function demoMessages(conv: DemoConversation): DemoMessage[] {
  const now = new Date();
  const count = 8 + Math.floor(seeded(conv.id.length + conv.contact.id.length) * 6);
  const out: DemoMessage[] = [];
  for (let i = 0; i < count; i++) {
    const inbound = i % 2 === 0;
    const useAi = !inbound && seeded(i + conv.id.length + 3) > 0.7;
    out.push({
      id: `${conv.id}-m${i}`,
      direction: inbound ? "inbound" : "outbound",
      body: inbound
        ? pick(INBOUND_LINES, i + conv.id.length)
        : pick(OUTBOUND_LINES, i + conv.id.length + 5),
      at: subMinutes(now, (count - i) * 35 + Math.floor(seeded(i + 2) * 15)),
      sender: inbound ? conv.contact.name : useAi ? "Orbit Chatbot" : "You",
      isAi: useAi,
      status: inbound ? undefined : "read",
    });
  }
  // Final message reflects the conversation preview so list & thread stay in sync.
  out.push({
    id: `${conv.id}-tail`,
    direction: "inbound",
    body: conv.preview,
    at: conv.lastAt,
    sender: conv.contact.name,
  });
  return out;
}

export const SAVED_REPLIES = [
  { shortcut: "/greet", body: "Hi there! Thanks for reaching out — how can I help today?" },
  { shortcut: "/pricing", body: "You can find our latest pricing at orbit.ai/pricing. Happy to tailor a plan to your team's needs." },
  { shortcut: "/thanks", body: "Thanks so much — really appreciate you taking the time. Let me know if anything else comes up!" },
  { shortcut: "/demo", body: "Would love to show you the platform live. Here's my calendar: cal.com/orbit — grab any slot that works." },
  { shortcut: "/sso", body: "SSO with Okta, Azure AD, and Google is included on Pro and above, along with SAML and SCIM." },
];

export const TEAMMATES = [
  { id: "u1", name: "Amelia Chen",   initials: "AC" },
  { id: "u2", name: "Jordan Patel",  initials: "JP" },
  { id: "u3", name: "Miguel Silva",  initials: "MS" },
  { id: "u4", name: "Aisha Khan",    initials: "AK" },
  { id: "you", name: "You",          initials: "YO" },
];

export const QUICK_EMOJIS = ["👍", "🙏", "🎉", "🔥", "✅", "😄", "❤️", "🚀", "💡", "👀"];

export type DemoNotif = {
  id: string;
  title: string;
  body: string;
  at: Date;
  type: "message" | "deal" | "task" | "system";
  unread: boolean;
};
export function demoNotifications(): DemoNotif[] {
  const now = new Date();
  return [
    { id: "n1", title: "New message from Sofia Rossi", body: "Ready to move forward with the contract.", at: subMinutes(now, 4), type: "message", unread: true },
    { id: "n2", title: "Deal moved to Won 🎉", body: "Northwind Labs — ৳42,500", at: subHours(now, 2), type: "deal", unread: true },
    { id: "n3", title: "Task due today", body: "Send renewal quote to Meridian Health", at: subHours(now, 6), type: "task", unread: true },
    { id: "n4", title: "AI agent handled 24 replies", body: "Average response time 12s.", at: subHours(now, 10), type: "system", unread: false },
    { id: "n5", title: "Automation completed", body: "Trial onboarding flow — 12 contacts enrolled.", at: subDays(now, 1), type: "system", unread: false },
  ];
}

export function revenueSeries() {
  return Array.from({ length: 12 }, (_, i) => ({
    month: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i],
    revenue: Math.floor(30000 + seeded(i + 1) * 60000),
    target: 60000,
  }));
}

export function messagesSeries() {
  return Array.from({ length: 14 }, (_, i) => ({
    day: `D${i + 1}`,
    human: Math.floor(20 + seeded(i + 10) * 60),
    ai: Math.floor(30 + seeded(i + 20) * 90),
  }));
}

export function pieChannels() {
  return [
    { name: "Email", value: 42 },
    { name: "WhatsApp", value: 28 },
    { name: "Web chat", value: 18 },
    { name: "Instagram", value: 8 },
    { name: "Messenger", value: 4 },
  ];
}

export function timeAgo(d: Date) {
  return formatDistanceToNowStrict(d, { addSuffix: true });
}
