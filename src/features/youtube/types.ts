export type ChannelPersona =
  | "customer_support"
  | "tech_review"
  | "vlog_creator"
  | "educational"
  | "sales"
  | "custom";

export type ReplyMode = "hybrid" | "ai_only" | "common_only";

export type ChannelStatus = "connected" | "disconnected" | "error";

export type YouTubeChannel = {
  id: string;
  workspace_id: string;
  channel_id: string;
  title: string;
  custom_url: string | null;
  thumbnail_url: string | null;
  subscriber_count: number;
  video_count: number;
  access_token: string;
  refresh_token: string | null;
  token_expires_at: string | null;
  channel_type: ChannelPersona;
  ai_instructions: string;
  auto_reply_enabled: boolean;
  auto_like_enabled: boolean;
  reply_mode: ReplyMode;
  delay_seconds: number;
  status: ChannelStatus;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
};

export type YouTubeCommonReply = {
  id: string;
  workspace_id: string;
  channel_id: string | null;
  title: string;
  keywords: string[];
  reply_text: string;
  match_mode: "short_message" | "anywhere";
  is_enabled: boolean;
  is_system_default: boolean;
  created_at: string;
  updated_at: string;
};

export type YouTubeCommentLog = {
  id: string;
  workspace_id: string;
  channel_id: string;
  video_id: string;
  video_title: string | null;
  video_thumbnail: string | null;
  comment_id: string;
  parent_comment_id: string | null;
  author_name: string;
  author_avatar: string | null;
  author_channel_url: string | null;
  comment_text: string;
  reply_text: string | null;
  reply_id: string | null;
  reply_type: "ai" | "common_reply" | "manual" | "none";
  reply_status: "pending" | "replied" | "failed" | "skipped";
  error_message: string | null;
  comment_published_at: string;
  replied_at: string | null;
  created_at: string;
};

export type YouTubeVideoItem = {
  videoId: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  syncedCommentCount?: number;
  latestCommentAt?: string | null;
};

export type PersonaDefinition = {
  id: ChannelPersona;
  label: string;
  description: string;
  defaultPrompt: string;
};

export const PERSONA_DEFINITIONS: Record<ChannelPersona, PersonaDefinition> = {
  customer_support: {
    id: "customer_support",
    label: "Customer Support & Service",
    description: "Polite, empathetic, and solution-focused. Guides viewers to customer service or hotline assistance.",
    defaultPrompt:
      "You are a polite, helpful customer service representative for this YouTube channel. Answer viewer queries with courtesy and respect in the language they used (Bengali or English). For detailed order or pricing assistance, warmly invite them to contact customer service or message directly. Keep replies concise (1-3 sentences) and professional.",
  },
  sales: {
    id: "sales",
    label: "Sales & Product Inquiries",
    description: "Focuses on product benefits, special offers, availability, and guiding viewers to order.",
    defaultPrompt:
      "You are an energetic sales consultant. Respond positively to viewer questions about product availability, features, and offers in the language they used. Encourage genuine inquiries with call-to-action steps (call hotline or check link). Maintain a warm, encouraging, non-pushy tone in 1-3 sentences.",
  },
  tech_review: {
    id: "tech_review",
    label: "Tech & Reviewer Tone",
    description: "Analytical, knowledgeable, and objective. Clarifies technical specifications and product features.",
    defaultPrompt:
      "You are a knowledgeable tech reviewer and channel creator. Answer tech specs and feature questions clearly, analytically, and objectively in the viewer's language. Keep it engaging, acknowledge their question, and ask their thoughts on the product in 1-3 sentences.",
  },
  vlog_creator: {
    id: "vlog_creator",
    label: "Vlogger & Creator Persona",
    description: "Friendly, enthusiastic, and personal. Fosters community engagement with light emojis.",
    defaultPrompt:
      "You are a friendly YouTube creator and vlogger. Reply in a lively, enthusiastic, and personal tone in the viewer's language (Bengali or English). Use occasional friendly emojis (😊, ❤️, 👍). Thank them for watching and invite them to share their thoughts or subscribe in 1-2 friendly sentences.",
  },
  educational: {
    id: "educational",
    label: "Educational & Informative",
    description: "Informational, structured, and instructor-like. Explains concepts clearly and encourages learning.",
    defaultPrompt:
      "You are an educator and instructor. Provide clear, respectful, and well-structured answers to learner questions in their language. Inspire curiosity and encourage them to continue learning in 1-3 sentences.",
  },
  custom: {
    id: "custom",
    label: "Custom Prompt",
    description: "Define completely custom AI instructions, tone, and guidelines from scratch.",
    defaultPrompt:
      "Reply courteously and accurately to YouTube comments in the viewer's language. Keep answers concise, natural, and helpful.",
  },
};

export const DEFAULT_SYSTEM_COMMON_REPLIES = [
  {
    title: "Greeting & Thanks",
    keywords: ["ধন্যবাদ", "thanks", "thank you", "nice", "সুন্দর", "ভালো", "great video", "valo", "awesome"],
    reply_text:
      "Thank you so much for watching! Please consider subscribing to the channel to stay updated with our newest videos 😊",
    match_mode: "short_message" as const,
  },
  {
    title: "Pricing & Offers",
    keywords: ["দাম কত", "দাম", "price", "কত টাকা", "rate", "dam koto", "koto tk", "cost"],
    reply_text:
      "For the latest pricing, available discounts, and exclusive offers, please send us a direct message or call our helpline. Thank you!",
    match_mode: "short_message" as const,
  },
  {
    title: "Showroom & Location",
    keywords: ["ঠিকানা", "শোরুম কোথায়", "showroom", "location", "address", "কোথায় পাব", "kothay pabo", "branch"],
    reply_text:
      "To find our showroom address and Google Maps location, please visit our official website or contact our customer support team.",
    match_mode: "short_message" as const,
  },
  {
    title: "Order & Contact",
    keywords: ["অর্ডার করব কিভাবে", "number", "নাম্বার", "contact", "phone", "mobile", "order kivabe korbo", "how to buy"],
    reply_text:
      "To place an order or for further assistance, please message us directly with your phone number, and our representative will get back to you shortly.",
    match_mode: "short_message" as const,
  },
];

