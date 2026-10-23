export const WEBCHAT_PROVIDER = "webchat" as const;

export type WebChatPosition = "left" | "right";

export type WebChatConfig = {
  website_url: string;
  allowed_hostname: string;
  display_name: string;
  welcome_message: string;
  offline_message: string;
  primary_color: string;
  position: WebChatPosition;
};

export const DEFAULT_WEBCHAT_CONFIG: Omit<WebChatConfig, "website_url" | "allowed_hostname"> = {
  display_name: "Chat with us",
  welcome_message: "Hi! How can we help you today?",
  offline_message: "Thanks for your message. A teammate will reply here shortly.",
  primary_color: "#4f46e5",
  position: "right",
};

export function normalizeWebsiteUrl(value: string): { origin: string; hostname: string } {
  const raw = value.trim();
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Website URL must use http or https");
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!hostname) throw new Error("Enter a valid website URL");
  return { origin: url.origin, hostname };
}

export function readWebChatConfig(metadata: unknown): WebChatConfig {
  const value =
    metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>) : {};
  return {
    website_url: typeof value.website_url === "string" ? value.website_url : "",
    allowed_hostname: typeof value.allowed_hostname === "string" ? value.allowed_hostname : "",
    display_name:
      typeof value.display_name === "string" && value.display_name.trim()
        ? value.display_name
        : DEFAULT_WEBCHAT_CONFIG.display_name,
    welcome_message:
      typeof value.welcome_message === "string" && value.welcome_message.trim()
        ? value.welcome_message
        : DEFAULT_WEBCHAT_CONFIG.welcome_message,
    offline_message:
      typeof value.offline_message === "string" && value.offline_message.trim()
        ? value.offline_message
        : DEFAULT_WEBCHAT_CONFIG.offline_message,
    primary_color:
      typeof value.primary_color === "string" && /^#[0-9a-f]{6}$/i.test(value.primary_color)
        ? value.primary_color
        : DEFAULT_WEBCHAT_CONFIG.primary_color,
    position: value.position === "left" ? "left" : "right",
  };
}

function getApexDomain(host: string): string {
  const clean = host.toLowerCase().replace(/^www\./, "");
  const parts = clean.split(".");
  if (parts.length <= 2) return clean;
  return parts.slice(-2).join(".");
}

export function isAllowedWebChatOrigin(origin: string | null, config: WebChatConfig): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(/^https?:\/\//i.test(origin) ? origin : `https://${origin}`);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const allowed = config.allowed_hostname.toLowerCase().replace(/^www\./, "");
    if (!allowed || allowed === "*") return true;
    if (hostname === allowed) return true;
    if (hostname.endsWith(`.${allowed}`)) return true;
    if (allowed.endsWith(`.${hostname}`)) return true;
    if (getApexDomain(hostname) === getApexDomain(allowed)) return true;
    if ((hostname === "localhost" || hostname === "127.0.0.1") && (allowed === "localhost" || allowed === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
