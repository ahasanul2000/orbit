export const ADMIN_SECTION_VALUES = [
  "overview",
  "revenue",
  "health",
  "workspaces",
  "users",
  "connected-channels",
  "subscriptions",
  "plans",
  "billing",
  "coupons",
  "announcements",
  "audit",
  "admins",
  "auth-google",
  "ai-providers",
  "agent-defaults", // [AGENT-DEFAULTS · Ahasanul]
  "knowledge", // [ADMIN-KNOWLEDGE · Ahasanul]
  "workspace-access", // [ADMIN-WORKSPACE · Ahasanul]
  "accounting", // [ACCOUNTING · Ahasanul]
  "social",
  "social-meta",
  "social-accounts",
  "webchat",
  "webchat-config",
  "email",
  "email-broadcasts",
  "email-logs",
  "email-provider",
  "email-senders",
  "email-suppressions",
] as const;

export type AdminSectionValue = (typeof ADMIN_SECTION_VALUES)[number];

export function isAdminSectionValue(value: string): value is AdminSectionValue {
  return (ADMIN_SECTION_VALUES as readonly string[]).includes(value);
}
