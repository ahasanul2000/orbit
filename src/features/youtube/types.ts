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
    description: "বিনয়ী, সমস্যা সমাধানে আন্তরিক এবং প্রয়োজনীয় ফোন নম্বর বা ইনবক্স করার পরামর্শ দেয়।",
    defaultPrompt:
      "You are a polite, helpful customer service representative for this YouTube channel. Answer viewer queries with courtesy and respect in the language they used (Bengali or English). For detailed order or pricing assistance, warmly invite them to contact customer service or message directly. Keep replies concise (1-3 sentences) and professional.",
  },
  sales: {
    id: "sales",
    label: "Sales & Product Inquiries",
    description: "পণ্যের সুবিধা, অফার ও বিক্রয় সম্পর্কিত তথ্যে ফোকাস করে এবং অর্ডার করতে সহায়তা করে।",
    defaultPrompt:
      "You are an energetic sales consultant. Respond positively to viewer questions about product availability, features, and offers in the language they used. Encourage genuine inquiries with call-to-action steps (call hotline or check link). Maintain a warm, encouraging, non-pushy tone in 1-3 sentences.",
  },
  tech_review: {
    id: "tech_review",
    label: "Tech & Reviewer Tone",
    description: "জ্ঞানগর্ভ, বিশ্লেষণধর্মী এবং গ্যাজেট/প্রোডাক্টের স্পেসিফিকেশন ও ফিচার সম্পর্কে স্পষ্ট ধারণা দেয়।",
    defaultPrompt:
      "You are a knowledgeable tech reviewer and channel creator. Answer tech specs and feature questions clearly, analytically, and objectively in the viewer's language. Keep it engaging, acknowledge their question, and ask their thoughts on the product in 1-3 sentences.",
  },
  vlog_creator: {
    id: "vlog_creator",
    label: "Vlogger & Creator Persona",
    description: "বন্ধুভাবাপন্ন, ক্যাজুয়াল এবং দর্শকদের মন্তব্যকে উৎসাহিত করে কমিউনিটি তৈরি করে।",
    defaultPrompt:
      "You are a friendly YouTube creator and vlogger. Reply in a lively, enthusiastic, and personal tone in the viewer's language (Bengali or English). Use occasional friendly emojis (😊, ❤️, 👍). Thank them for watching and invite them to share their thoughts or subscribe in 1-2 friendly sentences.",
  },
  educational: {
    id: "educational",
    label: "Educational & Informative",
    description: "শিক্ষণীয়, তথ্যবহুল এবং কোনো বিষয়ের ব্যাখ্যা স্পষ্ট ও নির্ভুলভাবে উপস্থাপন করে।",
    defaultPrompt:
      "You are an educator and instructor. Provide clear, respectful, and well-structured answers to learner questions in their language. Inspire curiosity and encourage them to continue learning in 1-3 sentences.",
  },
  custom: {
    id: "custom",
    label: "Custom Prompt (কাস্টম নির্দেশনা)",
    description: "নিজের ইচ্ছেমতো নির্দিষ্ট প্রম্পট এবং নির্দেশনা লিখে দিন।",
    defaultPrompt:
      "Reply courteously and accurately to YouTube comments in the viewer's language. Keep answers concise, natural, and helpful.",
  },
};

export const DEFAULT_SYSTEM_COMMON_REPLIES = [
  {
    title: "ধন্যবাদ ও স্বাগতম (Greeting)",
    keywords: ["ধন্যবাদ", "thanks", "thank you", "nice", "সুন্দর", "ভালো", "great video", "valo"],
    reply_text:
      "আমাদের ভিডিওটি দেখার জন্য আপনাকে অনেক ধন্যবাদ! নতুন সব আপডেট ও ভিডিও পেতে চ্যানেলটি সাবস্ক্রাইব করে সাথেই থাকুন 😊",
    match_mode: "short_message" as const,
  },
  {
    title: "দাম ও অফার (Price Inquiry)",
    keywords: ["দাম কত", "দাম", "price", "কত টাকা", "rate", "dam koto", "koto tk"],
    reply_text:
      "আমাদের পণ্যের বর্তমান মূল্য, ডিসকাউন্ট এবং আকর্ষণীয় অফার জানতে অনুগ্রহ করে ইনবক্স করুন অথবা আমাদের হটলাইনে কল করুন। ধন্যবাদ!",
    match_mode: "short_message" as const,
  },
  {
    title: "শোরুম ও ঠিকানা (Location & Address)",
    keywords: ["ঠিকানা", "শোরুম কোথায়", "showroom", "location", "address", "কোথায় পাব", "kothay pabo"],
    reply_text:
      "আমাদের শোরুমের পূর্ণাঙ্গ ঠিকানা ও গুগল ম্যাপ লোকেশন জানতে অনুগ্রহ করে আমাদের অফিসিয়াল পেজে ভিজিট করুন অথবা আমাদের হেল্পলাইনে যোগাযোগ করুন।",
    match_mode: "short_message" as const,
  },
  {
    title: "অর্ডার ও যোগাযোগ (Order & Contact)",
    keywords: ["অর্ডার করব কিভাবে", "number", "নাম্বার", "contact", "phone", "mobile", "order kivabe korbo"],
    reply_text:
      "সরাসরি অর্ডার করতে বা যেকোনো তথ্যের জন্য আমাদের কল করুন অথবা আপনার মোবাইল নাম্বারটি ইনবক্স করুন, আমাদের প্রতিনিধি খুব শীঘ্রই যোগাযোগ করবে।",
    match_mode: "short_message" as const,
  },
];

