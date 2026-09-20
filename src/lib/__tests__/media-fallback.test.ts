import { afterEach, describe, expect, it, vi } from "vitest";

/** What happens to a photo when the vision provider is switched off: the
 *  customer must still get an answer, from the agent's own model, saying the
 *  photo cannot be seen — rather than silence. */
describe("media turn falls back when vision is unavailable", () => {
  const QWEN = "ollama/qwen2.5:3b";
  const IMAGE = [{ type: "image" as const, url: "https://example.test/p.jpg" }];

  const mockSettings = (rows: Array<{ key: string; value: unknown }>) => {
    vi.doMock("@/integrations/orbit/client.server", () => ({
      orbitAdmin: { from: () => ({ select: () => ({ in: async () => ({ data: rows }) }) }) },
    }));
  };

  afterEach(() => {
    vi.doUnmock("@/integrations/orbit/client.server");
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses the vision model when the provider is on", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    mockSettings([]);
    const media = await import("@/lib/media.server");

    await expect(media.modelForMediaTurn(QWEN, IMAGE)).resolves.toEqual({
      model: "google/gemini-3.6-flash",
      canReadMedia: true,
    });
  });

  it("still reads a photo when the provider is only hidden from customers", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    mockSettings([{ key: "ai_google_enabled", value: { value: "false" } }]);
    const media = await import("@/lib/media.server");

    // Hidden means customers cannot pick Gemini, not that the key stops
    // working — the self-hosted agent still hands photos to it.
    await expect(media.modelForMediaTurn(QWEN, IMAGE)).resolves.toEqual({
      model: "google/gemini-3.6-flash",
      canReadMedia: true,
    });
  });

  it("falls back when no key is configured at all", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    mockSettings([]);
    const media = await import("@/lib/media.server");

    await expect(media.modelForMediaTurn(QWEN, IMAGE)).resolves.toMatchObject({
      model: QWEN,
      canReadMedia: false,
    });
  });

  it("describes the photo in words instead of sending it", async () => {
    mockSettings([]);
    const media = await import("@/lib/media.server");

    const parts = await media.buildMediaContent("", IMAGE, false);
    expect(parts.every((p) => p.type === "text")).toBe(true);
    expect(JSON.stringify(parts)).toMatch(/could not be read|describe/i);
  });

  it("leaves an agent already on a cloud model alone", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    mockSettings([]);
    const media = await import("@/lib/media.server");

    await expect(media.modelForMediaTurn("google/gemini-3.5-flash", IMAGE)).resolves.toEqual({
      model: "google/gemini-3.5-flash",
      canReadMedia: true,
    });
  });
});
