import { afterEach, describe, expect, it, vi } from "vitest";

// No database, no network: OpenRouter is on, and fetch is faked.
const aiChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai-provider.server", () => ({
  AiModelUnavailableError: class extends Error {},
  REMOTE_MODELS: {
    "openai/gpt-5.6-sol": { provider: "openai" },
    "anthropic/claude-opus-5.5": { provider: "anthropic" },
    "google/gemini-3.8-flash": { provider: "gemini" },
    "google/gemini-3.6-flash": { provider: "gemini" },
  },
  aiChat,
  aiProviderStatus: async () => ({}),
  openRouterGateway: async () => ({ apiKey: "or-key", baseUrl: "https://openrouter.test/api/v1" }),
  openRouterModelId: (id: string) => id,
  resolveAiModel: vi.fn(),
}));
vi.mock("@/lib/db.server", () => ({ sql: vi.fn(async () => ({ rows: [] })) }));
vi.mock("../storage.server", () => ({ saveImage: vi.fn() }));

import { writePost } from "../post-ai.server";

const params = {
  workspaceId: "ws",
  history: [],
  message: "A post about our new bike",
  imageDataUrl: null,
  hasUpload: false,
  hasPreviousImage: false,
  timeZone: "Asia/Dhaka",
};

const answer = (reply: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply }) } }] }), {
    status: 200,
  });

function fakeOpenRouter(replies: Array<Response | Error>) {
  const models: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      models.push(JSON.parse(String(init.body)).model);
      const next = replies.shift();
      if (!next || next instanceof Error) throw next ?? new Error("no reply");
      return next;
    }),
  );
  return models;
}

afterEach(() => {
  vi.unstubAllGlobals();
  aiChat.mockReset();
});

describe("writePost with OpenRouter on", () => {
  it("asks OpenRouter's strongest model by exact name, not the brand chain", async () => {
    const models = fakeOpenRouter([answer("Here you go")]);
    const result = await writePost(params);
    expect(result.reply).toBe("Here you go");
    expect(models).toEqual(["google/gemini-3.8-flash"]);
    expect(aiChat).not.toHaveBeenCalled();
  });

  it("moves to the next model when one is busy or times out", async () => {
    const models = fakeOpenRouter([
      new Response("busy", { status: 429 }),
      new DOMException("The operation was aborted due to timeout", "TimeoutError"),
      answer("Claude wrote it"),
    ]);
    const result = await writePost(params);
    expect(result.reply).toBe("Claude wrote it");
    expect(models).toEqual([
      "google/gemini-3.8-flash",
      "openai/gpt-5.6-sol",
      "anthropic/claude-opus-5.5",
    ]);
  });
});
