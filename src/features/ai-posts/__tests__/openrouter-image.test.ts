import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No database, no network: the gateway and storage are stubbed, fetch is faked.
const gateway = vi.hoisted(() => ({
  value: null as { apiKey: string; baseUrl: string } | null,
}));
vi.mock("@/lib/ai-provider.server", () => ({
  AiModelUnavailableError: class extends Error {},
  REMOTE_MODELS: {},
  aiChat: vi.fn(),
  aiProviderStatus: vi.fn(),
  openRouterGateway: async () => gateway.value,
  resolveAiModel: vi.fn(async () => {
    throw new Error("native Gemini path used");
  }),
}));
vi.mock("@/lib/db.server", () => ({ sql: vi.fn() }));
const saved = vi.hoisted(() => [] as Array<{ bytes: Buffer; mime: string }>);
vi.mock("../storage.server", () => ({
  saveImage: async (_ws: string, bytes: Buffer, mime: string) => {
    saved.push({ bytes, mime });
    return "/uploads/ai-posts/ws/test.png";
  },
}));

import { ImageGenerationError, generateImage } from "../post-ai.server";

const PNG = Buffer.from("fake-png-bytes");
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const fail = (status: number, message = "nope") =>
  new Response(JSON.stringify({ error: { code: status, message } }), { status });
const withImage = () =>
  ok({
    choices: [
      {
        message: {
          content: "",
          images: [{ image_url: { url: `data:image/png;base64,${PNG.toString("base64")}` } }],
        },
      },
    ],
  });

const fetchMock = vi.fn();
beforeEach(() => {
  gateway.value = { apiKey: "sk-or-test", baseUrl: "https://openrouter.ai/api/v1" };
  saved.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("AI Posts images through OpenRouter", () => {
  it("asks OpenRouter's image model and stores the picture", async () => {
    fetchMock.mockResolvedValueOnce(withImage());
    await expect(generateImage("ws", "a red bike")).resolves.toBe("/uploads/ai-posts/ws/test.png");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("google/gemini-3.1-flash-image");
    expect(body.modalities).toEqual(["image", "text"]);
    expect(init.headers.Authorization).toBe("Bearer sk-or-test");
    expect(saved[0]).toEqual({ bytes: PNG, mime: "image/png" });
  });

  it("moves on to the next model when one isn't available", async () => {
    fetchMock.mockResolvedValueOnce(fail(404)).mockResolvedValueOnce(withImage());
    await generateImage("ws", "a red bike");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).model).toBe(
      "google/gemini-3.1-flash-lite-image",
    );
  });

  it.each([
    [402, /run out of credit/],
    [401, /key was rejected/],
    [429, /busy/],
  ])("explains HTTP %s in plain words", async (status, message) => {
    fetchMock.mockResolvedValueOnce(fail(status));
    const error = await generateImage("ws", "a red bike").catch((e) => e);
    expect(error).toBeInstanceOf(ImageGenerationError);
    expect(error.message).toMatch(message);
  });

  it("says so when no model returns a picture", async () => {
    fetchMock.mockResolvedValue(ok({ choices: [{ message: { content: "I can't draw that" } }] }));
    await expect(generateImage("ws", "x")).rejects.toThrow(/didn't return an image/);
  });

  it("uses the Gemini key directly when OpenRouter is off", async () => {
    gateway.value = null;
    await expect(generateImage("ws", "x")).rejects.toThrow("native Gemini path used");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
