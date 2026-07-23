// Shared agent tool registry. Client-safe (definitions only; executors live in the chat route).
// Each tool follows OpenAI function-calling format.

export type AgentToolDef = {
  id: string;
  label: string;
  description: string;
  icon: string; // lucide-react icon name
  openai: {
    type: "function";
    function: {
      name: string;
      description: string;
      parameters: {
        type: "object";
        properties: Record<string, { type: string; description: string; enum?: string[] }>;
        required: string[];
      };
    };
  };
};

export const AGENT_TOOLS: AgentToolDef[] = [
  {
    id: "search_knowledge",
    label: "Search knowledge base",
    description: "Semantic search over the agent's linked knowledge sources.",
    icon: "BookOpen",
    openai: {
      type: "function",
      function: {
        name: "search_knowledge",
        description:
          "Search the agent's knowledge base for relevant passages. Use when the user asks about product docs, policies, or FAQs.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "The search query in natural language." },
          },
          required: ["query"],
        },
      },
    },
  },
  {
    id: "get_current_time",
    label: "Get current time",
    description: "Returns the current UTC time in ISO 8601 format.",
    icon: "Clock",
    openai: {
      type: "function",
      function: {
        name: "get_current_time",
        description: "Get the current UTC date and time in ISO 8601 format.",
        parameters: { type: "object", properties: {}, required: [] },
      },
    },
  },
  {
    id: "list_contacts",
    label: "Look up contacts",
    description: "Search workspace contacts by name, email, or phone.",
    icon: "Users",
    openai: {
      type: "function",
      function: {
        name: "list_contacts",
        description:
          "Search workspace contacts by name, email, or phone. Returns up to 10 matches.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Partial name, email, or phone to search for.",
            },
          },
          required: ["query"],
        },
      },
    },
  },
  {
    id: "create_task",
    label: "Create task",
    description: "Create a task in the workspace task list.",
    icon: "CheckSquare",
    openai: {
      type: "function",
      function: {
        name: "create_task",
        description: "Create a new task in the workspace.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short task title." },
            description: { type: "string", description: "Optional longer description." },
            priority: {
              type: "string",
              description: "Task priority.",
              enum: ["low", "medium", "high", "urgent"],
            },
          },
          required: ["title"],
        },
      },
    },
  },
  {
    id: "web_search",
    label: "Web search",
    description: "Search the public web via DuckDuckGo for up-to-date info.",
    icon: "Globe",
    openai: {
      type: "function",
      function: {
        name: "web_search",
        description:
          "Search the public web for current information. Use for news, prices, or facts not in the knowledge base.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "The web search query." },
          },
          required: ["query"],
        },
      },
    },
  },
  {
    id: "escalate_to_human",
    label: "Escalate to human",
    description: "Hand the conversation off to a human teammate when the agent can't help.",
    icon: "UserRound",
    openai: {
      type: "function",
      function: {
        name: "escalate_to_human",
        description:
          "Escalate the current conversation to a human teammate. Use when the user asks for a human, is frustrated, or the request is outside your knowledge or ability.",
        parameters: {
          type: "object",
          properties: {
            reason: { type: "string", description: "Short reason for escalation." },
          },
          required: ["reason"],
        },
      },
    },
  },
];

export function getToolDefs(ids: string[]): AgentToolDef[] {
  const set = new Set(ids);
  return AGENT_TOOLS.filter((t) => set.has(t.id));
}
