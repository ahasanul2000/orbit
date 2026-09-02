export const WEBCHAT_CHAT_AGENT_KEYS = ["support", "customer", "billing"] as const;

export type WebChatChatAgentKey = (typeof WEBCHAT_CHAT_AGENT_KEYS)[number];

export type WebChatChatAgentOption = {
  key: WebChatChatAgentKey;
  name: string;
  description: string;
};

const ROLE_INSTRUCTIONS: Record<WebChatChatAgentKey, string> = {
  support:
    "Act as the Support Agent for this Web Chat. Focus on product help, setup, troubleshooting, and support requests.",
  customer:
    "Act as the Customer Agent for this Web Chat. Focus on general enquiries, service guidance, and customer care.",
  billing:
    "Act as the Billing Agent for this Web Chat. Focus on plans, invoices, payments, refunds, and billing policies. Never request passwords, one-time codes, or full payment-card details.",
};

export function isWebChatChatAgentKey(value: unknown): value is WebChatChatAgentKey {
  return WEBCHAT_CHAT_AGENT_KEYS.includes(value as WebChatChatAgentKey);
}

export function resolveWebChatChatAgentSelection(input: {
  availableAgentKeys: WebChatChatAgentKey[];
  requestedAgentKey?: WebChatChatAgentKey | null;
  conversationExists: boolean;
  lockedAgentKey?: WebChatChatAgentKey | null;
}): WebChatChatAgentKey | null {
  const available = new Set(input.availableAgentKeys);

  if (input.conversationExists) {
    if (
      input.lockedAgentKey &&
      input.requestedAgentKey &&
      input.requestedAgentKey !== input.lockedAgentKey
    ) {
      throw new Error(
        "The Chat Agent is locked for this conversation. Start a new chat to choose another Chat Agent.",
      );
    }
    return input.lockedAgentKey ?? null;
  }

  if (input.requestedAgentKey) {
    if (!available.has(input.requestedAgentKey)) {
      throw new Error("The selected Chat Agent is not available for this Web Chat.");
    }
    return input.requestedAgentKey;
  }

  if (input.availableAgentKeys.length > 0) {
    throw new Error("Choose a Chat Agent before sending your first message.");
  }
  return null;
}

export function composeWebChatSystemPrompt(
  mainAgentInstructions: string,
  chatAgentKey: WebChatChatAgentKey,
  chatAgentInstructions: string,
): string {
  return [
    mainAgentInstructions.trim(),
    "Web Chat role:",
    ROLE_INSTRUCTIONS[chatAgentKey],
    "Web Chat role instructions:",
    chatAgentInstructions.trim(),
  ]
    .filter(Boolean)
    .join("\n\n");
}
