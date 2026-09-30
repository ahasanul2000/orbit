import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AiModelUnavailableError,
  REMOTE_MODELS,
  configuredProviders,
  invalidateAiCredentialCache,
  openRouterModelId,
  resolveAiModel,
} from "@/lib/ai-provider.server";

const ENV_NAMES = [
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
  "OPEN_API_KEY",
  "ANTHROPIC_API_KEY",
  "DEEPSEEK_API_KEY",
  "QWEN_API_KEY",
  "QWEN_BASE_URL",
  "OPENAI_BASE_URL",
  "OPENROUTER_API_KEY",
  "OPENROUTER_BASE_URL",
] as const;
const originalEnv = Object.fromEntries(ENV_NAMES.map((name) => [name, process.env[name]]));

// Keys are read from platform_settings first. There is no database in a unit
// test, so stub the admin client to return nothing and let the environment
// fallback — the path a server without stored keys takes.
vi.mock("@/integrations/orbit/client.server", () => ({
  orbitAdmin: {
    from: () => ({ select: () => ({ in: async () => ({ data: [] }) }) }),
  },
}));

beforeEach(() => {
  // A developer's .env may carry an OpenRouter key; an empty value keeps it
  // from being loaded, so these tests see each provider's own routing.
  process.env.OPENROUTER_API_KEY = "";
  invalidateAiCredentialCache();
});

afterEach(() => {
  for (const name of ENV_NAMES) {
    const value = originalEnv[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  invalidateAiCredentialCache();
});

describe("AI provider credentials", () => {
  it.each([
    ["google/gemini-3.6-flash", "gemini-3.6-flash"],
    ["google/gemini-3.5-flash", "gemini-3.5-flash"],
    ["google/gemini-3.5-flash-lite", "gemini-3.5-flash-lite"],
    ["google/gemini-3.1-flash-lite", "gemini-3.1-flash-lite"],
  ])("uses one Gemini key for %s without renaming it", async (requested, upstream) => {
    process.env.GEMINI_API_KEY = "test-gemini-key";

    await expect(resolveAiModel(requested)).resolves.toEqual({
      provider: "gemini",
      model: upstream,
      apiKey: "test-gemini-key",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    });
  });

  it.each([
    ["google/gemini-2.5-flash-lite", "gemini-3.5-flash-lite"],
    ["google/gemini-2.5-flash", "gemini-3.5-flash"],
    ["google/gemini-2.5-pro", "gemini-3.6-flash"],
  ])("upgrades the retired ID %s for saved agents", async (requested, upstream) => {
    process.env.GEMINI_API_KEY = "test-gemini-key";

    await expect(resolveAiModel(requested)).resolves.toMatchObject({ model: upstream });
  });

  it("does not borrow another provider's key", async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.OPENAI_API_KEY = "test-openai-key";

    await expect(resolveAiModel("google/gemini-2.5-pro")).rejects.toBeInstanceOf(
      AiModelUnavailableError,
    );
  });

  it.each([
    ["openai/gpt-5.6-sol", "gpt-5.6-sol"],
    ["openai/gpt-5.6-terra", "gpt-5.6-terra"],
    ["openai/gpt-5.6-luna", "gpt-5.6-luna"],
  ])("uses one OpenAI key for %s", async (requested, upstream) => {
    process.env.OPENAI_API_KEY = "test-openai-key";

    await expect(resolveAiModel(requested)).resolves.toEqual({
      provider: "openai",
      model: upstream,
      apiKey: "test-openai-key",
      endpoint: "https://api.openai.com/v1/chat/completions",
    });
  });

  it.each([
    ["openai/gpt-5", "gpt-5.6-sol"],
    ["openai/gpt-5-mini", "gpt-5.6-terra"],
    ["openai/gpt-5-nano", "gpt-5.6-luna"],
  ])("upgrades the retired ID %s for saved agents", async (requested, upstream) => {
    process.env.OPENAI_API_KEY = "test-openai-key";

    await expect(resolveAiModel(requested)).resolves.toMatchObject({ model: upstream });
  });

  it("accepts OPEN_API_KEY as a compatibility alias", async () => {
    delete process.env.OPENAI_API_KEY;
    process.env.OPEN_API_KEY = "legacy-openai-key";

    await expect(resolveAiModel("openai/gpt-5.6-luna")).resolves.toMatchObject({
      apiKey: "legacy-openai-key",
    });
  });

  it("sends Anthropic and DeepSeek to their own endpoints", async () => {
    process.env.ANTHROPIC_API_KEY = "test-anthropic-key";
    process.env.DEEPSEEK_API_KEY = "test-deepseek-key";

    await expect(resolveAiModel("anthropic/claude-sonnet-5")).resolves.toEqual({
      provider: "anthropic",
      model: "claude-sonnet-5",
      apiKey: "test-anthropic-key",
      endpoint: "https://api.anthropic.com/v1/chat/completions",
    });
    await expect(resolveAiModel("deepseek/deepseek-chat")).resolves.toMatchObject({
      provider: "deepseek",
      endpoint: "https://api.deepseek.com/v1/chat/completions",
    });
  });

  it("lets a base URL be overridden, which is how a gateway is adopted", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    process.env.OPENAI_BASE_URL = "https://openrouter.ai/api/v1";

    await expect(resolveAiModel("openai/gpt-5.6-luna")).resolves.toMatchObject({
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
    });
  });

  it("requires both the Qwen key and its regional base URL", async () => {
    process.env.QWEN_API_KEY = "test-qwen-key";
    delete process.env.QWEN_BASE_URL;
    await expect(resolveAiModel("qwen/qwen-plus")).rejects.toBeInstanceOf(AiModelUnavailableError);

    process.env.QWEN_BASE_URL =
      "https://workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/";
    await expect(resolveAiModel("qwen/qwen-plus")).resolves.toEqual({
      provider: "qwen",
      model: "qwen-plus",
      apiKey: "test-qwen-key",
      endpoint:
        "https://workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions",
    });
  });

  it("keeps self-hosted models working with no key at all", async () => {
    for (const name of ENV_NAMES) delete process.env[name];

    await expect(resolveAiModel("ollama/qwen2.5:3b")).resolves.toMatchObject({
      provider: "local",
      apiKey: null,
    });
  });
});

/** A provider can be switched off from Settings without its key being
 *  discarded, so these cover the stored-settings path rather than the env
 *  fallback the tests above use. */
describe("provider on/off switch", () => {
  const withSettings = (rows: Array<{ key: string; value: unknown }>) => {
    vi.doMock("@/integrations/orbit/client.server", () => ({
      orbitAdmin: { from: () => ({ select: () => ({ in: async () => ({ data: rows }) }) }) },
    }));
  };

  afterEach(() => {
    vi.doUnmock("@/integrations/orbit/client.server");
    vi.resetModules();
  });

  it("keeps a switched-off provider working, but out of the model list", async () => {
    withSettings([
      { key: "ai_google_api_key", value: { value: "stored-gemini-key" } },
      { key: "ai_google_enabled", value: { value: "false" } },
    ]);
    const mod = await import("@/lib/ai-provider.server");
    mod.invalidateAiCredentialCache();

    // Off means "do not offer", not "break": vision handover still needs it.
    await expect(mod.resolveAiModel("google/gemini-3.6-flash")).resolves.toMatchObject({
      apiKey: "stored-gemini-key",
    });
    await expect(mod.configuredProviders()).resolves.not.toContain("gemini");
  });

  it("uses the stored key ahead of the environment, and reports where it came from", async () => {
    process.env.GEMINI_API_KEY = "env-gemini-key";
    withSettings([{ key: "ai_google_api_key", value: { value: "stored-gemini-key" } }]);
    const mod = await import("@/lib/ai-provider.server");
    mod.invalidateAiCredentialCache();

    await expect(mod.resolveAiModel("google/gemini-3.6-flash")).resolves.toMatchObject({
      apiKey: "stored-gemini-key",
    });
    // No _enabled row is stored, and the provider still reports as on — that
    // is the "absent means enabled" rule an env-only server depends on.
    const status = await mod.aiProviderStatus();
    expect(status.gemini).toMatchObject({ hasKey: true, keySource: "settings", enabled: true });
  });

  it("says a key came from the environment when none is saved", async () => {
    process.env.GEMINI_API_KEY = "env-gemini-key";
    withSettings([]);
    const mod = await import("@/lib/ai-provider.server");
    mod.invalidateAiCredentialCache();

    const status = await mod.aiProviderStatus();
    expect(status.gemini).toMatchObject({ hasKey: true, keySource: "env", enabled: true });
    expect(status.anthropic).toMatchObject({ hasKey: false, keySource: null });
  });
});

/** The check that keeps a documented-but-dead model id out of the agent list. */
describe("model verification", () => {
  it("keeps only the ids a provider actually answers on", async () => {
    vi.doMock("@/integrations/orbit/client.server", () => ({
      orbitAdmin: {
        from: () => ({
          select: () => ({
            in: async () => ({ data: [{ key: "ai_google_api_key", value: { value: "k" } }] }),
          }),
        }),
      },
    }));
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { model: string };
      // Stand in for Gemini 3.1 Pro: priced, documented, and not served.
      if (body.model === "gemini-3.6-flash") return new Response("{}", { status: 200 });
      return new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const mod = await import("@/lib/ai-provider.server");
    mod.invalidateAiCredentialCache();
    const results = await mod.probeProviderModels("gemini");

    const ok = results.filter((r) => r.ok).map((r) => r.model);
    const dead = results.filter((r) => !r.ok);
    expect(ok).toContain("google/gemini-3.6-flash");
    expect(ok).not.toContain("google/gemini-3.5-flash");
    expect(dead.find((r) => r.model === "google/gemini-3.5-flash")?.error).toContain("not found");

    vi.unstubAllGlobals();
    vi.doUnmock("@/integrations/orbit/client.server");
    vi.resetModules();
  });

  it("offers everything when the check has never been run", async () => {
    vi.doMock("@/integrations/orbit/client.server", () => ({
      orbitAdmin: { from: () => ({ select: () => ({ in: async () => ({ data: [] }) }) }) },
    }));
    const mod = await import("@/lib/ai-provider.server");
    mod.invalidateAiCredentialCache();

    await expect(mod.verifiedModelsFor("gemini")).resolves.toBeNull();

    vi.doUnmock("@/integrations/orbit/client.server");
    vi.resetModules();
  });
});

// [AI-POSTS · Ahasanul]
describe("OpenRouter gateway", () => {
  it("carries a model on its own key, under OpenRouter's id", async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";

    await expect(resolveAiModel("google/gemini-3.6-flash")).resolves.toEqual({
      provider: "gemini",
      model: "google/gemini-3.6-flash",
      apiKey: "test-openrouter-key",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      via: "openrouter",
    });
  });

  it.each([
    ["google/gemini-2.5-pro", "google/gemini-3.6-flash"],
    ["openai/gpt-5-mini", "openai/gpt-5.6-terra"],
    ["anthropic/claude-haiku-4.5", "anthropic/claude-haiku-4.5"],
    ["deepseek/deepseek-chat", "deepseek/deepseek-chat"],
  ])("sends %s to OpenRouter as %s", async (requested, expected) => {
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    await expect(resolveAiModel(requested)).resolves.toMatchObject({ model: expected });
  });

  it("takes over from a provider's own key while it is on", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    await expect(resolveAiModel("google/gemini-3.5-flash")).resolves.toMatchObject({
      apiKey: "test-openrouter-key",
      via: "openrouter",
    });
  });

  it("makes every model owner available without their keys", async () => {
    for (const name of [
      "GEMINI_API_KEY",
      "OPENAI_API_KEY",
      "OPEN_API_KEY",
      "ANTHROPIC_API_KEY",
      "DEEPSEEK_API_KEY",
      "QWEN_API_KEY",
    ]) {
      process.env[name] = "";
    }
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    await expect(configuredProviders()).resolves.toEqual(
      expect.arrayContaining(["gemini", "openai", "anthropic", "deepseek", "qwen"]),
    );
  });

  it("has an OpenRouter id for every model", () => {
    for (const id of Object.keys(REMOTE_MODELS)) {
      expect(openRouterModelId(id)).toMatch(/^[a-z]+\/[a-z0-9.-]+$/);
    }
    expect(openRouterModelId("not-a-model")).toBeNull();
  });
});
