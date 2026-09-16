// Default journey templates. Each template seeds the Journey editor with a
// pre-built email sequence. Users can edit every field before activating.
export type TemplateStep = {
  step_type: "email" | "wait";
  delay_minutes: number;
  subject: string | null;
  body_html: string | null;
  body_text: string | null;
};

export type JourneyTemplate = {
  id: string;
  name: string;
  description: string;
  category: "onboarding" | "sales" | "retention" | "feedback";
  icon: string; // lucide icon name
  trigger_type: "manual" | "signup" | "event" | "tag_added" | "segment";
  trigger_config?: Record<string, unknown>;
  steps: TemplateStep[];
};

const p = (html: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#333333;">${html}</td></tr></table>`;

export const JOURNEY_TEMPLATES: JourneyTemplate[] = [
  {
    id: "welcome-series",
    name: "Welcome series",
    description: "3-email introduction sent to new signups over 5 days.",
    category: "onboarding",
    icon: "Sparkles",
    trigger_type: "signup",
    steps: [
      {
        step_type: "email", delay_minutes: 0,
        subject: "Welcome to {{workspace_name}}, {{first_name}} 👋",
        body_html: p(`<p>Hi {{first_name}},</p><p>Thanks for joining us — we're glad you're here.</p><p>Over the next few days I'll send you a short intro to help you get the most out of {{workspace_name}}.</p><p>— The team</p>`),
        body_text: "Hi {{first_name}}, thanks for joining us. Over the next few days we'll send a short intro to help you get started.",
      },
      { step_type: "wait", delay_minutes: 60 * 24 * 2, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "3 things to try first",
        body_html: p(`<p>Hi {{first_name}},</p><p>Here are three quick wins most people try in their first week:</p><ol><li>Set up your first workflow</li><li>Invite a teammate</li><li>Connect your favorite tool</li></ol><p>Reply to this email if you get stuck — a real human reads every one.</p>`),
        body_text: "Three things to try: 1) Set up a workflow 2) Invite a teammate 3) Connect a tool. Reply if you get stuck.",
      },
      { step_type: "wait", delay_minutes: 60 * 24 * 3, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "How's it going, {{first_name}}?",
        body_html: p(`<p>Hey {{first_name}},</p><p>You've been with us for a week — is there anything I can help with?</p><p>Just hit reply. I'd love to hear what you're building.</p>`),
        body_text: "You've been with us a week — anything I can help with? Just hit reply.",
      },
    ],
  },
  {
    id: "onboarding-checklist",
    name: "Product onboarding",
    description: "5-step activation flow that nudges users through key features.",
    category: "onboarding",
    icon: "Rocket",
    trigger_type: "signup",
    steps: [
      {
        step_type: "email", delay_minutes: 0,
        subject: "Let's set up your account",
        body_html: p(`<p>Hi {{first_name}},</p><p>Your account is ready. The fastest way to see value is to complete these three steps:</p><ol><li><a href="{{app_url}}/onboarding">Finish your profile</a></li><li>Import your first contacts</li><li>Send your first message</li></ol>`),
        body_text: "Complete these steps: 1) Finish profile 2) Import contacts 3) Send first message.",
      },
      { step_type: "wait", delay_minutes: 60 * 24, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "Feature spotlight: Automations",
        body_html: p(`<p>Automations save hours every week by handling repetitive tasks in the background.</p><p><a href="{{app_url}}/automation">See a live example →</a></p>`),
        body_text: "Automations save hours every week. See a live example.",
      },
      { step_type: "wait", delay_minutes: 60 * 24 * 2, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "You're almost there",
        body_html: p(`<p>Hi {{first_name}}, one last nudge — teams that invite a collaborator in the first week are 3× more likely to stick around.</p><p><a href="{{app_url}}/team">Invite a teammate →</a></p>`),
        body_text: "Invite a teammate — teams do that in week 1 are 3x more likely to stick around.",
      },
    ],
  },
  {
    id: "abandoned-cart",
    name: "Abandoned cart",
    description: "Recover lost sales with a 3-touch reminder sequence.",
    category: "sales",
    icon: "ShoppingCart",
    trigger_type: "event",
    trigger_config: { event_name: "cart.abandoned" },
    steps: [
      {
        step_type: "email", delay_minutes: 60,
        subject: "You left something behind",
        body_html: p(`<p>Hi {{first_name}},</p><p>Looks like you left a few items in your cart. Ready to finish up?</p><p><a href="{{cart_url}}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px">Return to cart</a></p>`),
        body_text: "You left items in your cart. Return: {{cart_url}}",
      },
      { step_type: "wait", delay_minutes: 60 * 24, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "Still thinking it over?",
        body_html: p(`<p>Hi {{first_name}}, here's 10% off if you check out today: <strong>COMEBACK10</strong></p><p><a href="{{cart_url}}">Complete your order →</a></p>`),
        body_text: "10% off today with COMEBACK10. Complete: {{cart_url}}",
      },
      { step_type: "wait", delay_minutes: 60 * 48, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "Last chance — cart expiring",
        body_html: p(`<p>Your cart will expire soon. Grab your items before they're gone.</p><p><a href="{{cart_url}}">Checkout now →</a></p>`),
        body_text: "Cart expiring soon. Checkout: {{cart_url}}",
      },
    ],
  },
  {
    id: "re-engagement",
    name: "Win back inactive users",
    description: "Re-engage contacts who haven't opened emails in 30+ days.",
    category: "retention",
    icon: "Heart",
    trigger_type: "tag_added",
    trigger_config: { tag: "inactive" },
    steps: [
      {
        step_type: "email", delay_minutes: 0,
        subject: "We miss you, {{first_name}}",
        body_html: p(`<p>Hey {{first_name}},</p><p>It's been a while. Here's what you've missed at {{workspace_name}}:</p><ul><li>New AI-powered automations</li><li>Faster inbox with keyboard shortcuts</li><li>Native WhatsApp integration</li></ul><p><a href="{{app_url}}">Come check it out →</a></p>`),
        body_text: "We miss you. New: AI automations, faster inbox, WhatsApp. Come check it out.",
      },
      { step_type: "wait", delay_minutes: 60 * 24 * 5, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "Anything we can do better?",
        body_html: p(`<p>If we've dropped the ball, we'd love to know. Just reply with one thing we could improve — I read every response.</p>`),
        body_text: "If we've dropped the ball, reply and let us know what to improve.",
      },
    ],
  },
  {
    id: "post-purchase",
    name: "Post-purchase thank you",
    description: "Thank customers and guide them through first use.",
    category: "sales",
    icon: "PartyPopper",
    trigger_type: "event",
    trigger_config: { event_name: "order.completed" },
    steps: [
      {
        step_type: "email", delay_minutes: 0,
        subject: "Thanks for your order, {{first_name}} 🎉",
        body_html: p(`<p>Your order is confirmed. We'll send tracking as soon as it ships.</p><p>Order ID: <code>{{order_id}}</code></p>`),
        body_text: "Order confirmed. Tracking coming soon. Order: {{order_id}}",
      },
      { step_type: "wait", delay_minutes: 60 * 24 * 3, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "How to get the most out of your purchase",
        body_html: p(`<p>Quick tips to get started:</p><ol><li>Read the setup guide</li><li>Join our community</li><li>Bookmark our help center</li></ol>`),
        body_text: "Tips: read setup guide, join community, bookmark help center.",
      },
      { step_type: "wait", delay_minutes: 60 * 24 * 7, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "Would you leave a review?",
        body_html: p(`<p>Hi {{first_name}}, if you've enjoyed your purchase, a short review really helps us out.</p><p><a href="{{review_url}}">Leave a review →</a></p>`),
        body_text: "Would you leave a review? {{review_url}}",
      },
    ],
  },
  {
    id: "feedback-nps",
    name: "Feedback / NPS survey",
    description: "Ask happy customers for a rating after 14 days.",
    category: "feedback",
    icon: "MessageSquare",
    trigger_type: "signup",
    steps: [
      { step_type: "wait", delay_minutes: 60 * 24 * 14, subject: null, body_html: null, body_text: null },
      {
        step_type: "email", delay_minutes: 0,
        subject: "How likely are you to recommend us?",
        body_html: p(`<p>Hi {{first_name}}, two weeks in — how are we doing?</p><p>On a scale of 0–10, how likely are you to recommend {{workspace_name}} to a friend?</p><p>${[0,1,2,3,4,5,6,7,8,9,10].map(n=>`<a href="{{app_url}}/nps?score=${n}" style="display:inline-block;padding:8px 12px;margin:2px;border:1px solid #ddd;border-radius:4px;text-decoration:none;color:#111">${n}</a>`).join("")}</p>`),
        body_text: "How likely are you to recommend us on a scale of 0-10?",
      },
    ],
  },
];

export function templateToFormSteps(t: JourneyTemplate) {
  return t.steps.map((s, i) => ({
    step_order: i,
    step_type: s.step_type as "email" | "wait" | "condition",
    delay_minutes: s.delay_minutes,
    subject: s.subject,
    body_html: s.body_html,
    body_text: s.body_text,
    condition: null as unknown,
  }));
}
