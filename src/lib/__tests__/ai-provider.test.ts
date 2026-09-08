import { afterEach, describe, expect, it } from "vitest";

import { AiModelUnavailableError, resolveAiModel } from "@/lib/ai-provider.server";

const ENV_NAMES = [
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
  "OPEN_API_KEY",
  "QWEN_API_KEY",
  "QWEN_BASE_URL",
] as const;
const originalEnv = Object.fromEntries(ENV_NAMES.map((name) => [name, process.env[name]]));

afterEach(() => {
  for (const name of ENV_NAMES) {
    const value = originalEnv[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("AI provider credentials", () => {
  it.each([
    ["google/gemini-3.6-flash", "gemini-3.6-flash"],
    ["google/gemini-3.5-flash", "gemini-3.5-flash"],
    ["google/gemini-3.5-flash-lite", "gemini-3.5-flash-lite"],
  ])("uses one Gemini key for %s without renaming it", (requested, upstream) => {
    process.env.GEMINI_API_KEY = "test-gemini-key";

    expect(resolveAiModel(requested)).toEqual({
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
  ])("upgrades the retired ID %s for saved agents", (requested, upstream) => {
    process.env.GEMINI_API_KEY = "test-gemini-key";

    expect(resolveAiModel(requested).model).toBe(upstream);
  });

  it("does not borrow another provider's key", () => {
    delete process.env.GEMINI_API_KEY;
    process.env.OPENAI_API_KEY = "test-openai-key";

    expect(() => resolveAiModel("google/gemini-2.5-pro")).toThrow(AiModelUnavailableError);
  });

  it.each([
    ["openai/gpt-5", "gpt-5"],
    ["openai/gpt-5-mini", "gpt-5-mini"],
    ["openai/gpt-5-nano", "gpt-5-nano"],
  ])("uses one OpenAI key for %s", (requested, upstream) => {
    process.env.OPENAI_API_KEY = "test-openai-key";

    expect(resolveAiModel(requested)).toEqual({
      provider: "openai",
      model: upstream,
      apiKey: "test-openai-key",
      endpoint: "https://api.openai.com/v1/chat/completions",
    });
  });

  it("accepts OPEN_API_KEY as a compatibility alias", () => {
    delete process.env.OPENAI_API_KEY;
    process.env.OPEN_API_KEY = "legacy-openai-key";

    expect(resolveAiModel("openai/gpt-5-mini").apiKey).toBe("legacy-openai-key");
  });

  it("requires both the Qwen key and its regional base URL", () => {
    process.env.QWEN_API_KEY = "test-qwen-key";
    delete process.env.QWEN_BASE_URL;
    expect(() => resolveAiModel("qwen/qwen-plus")).toThrow(AiModelUnavailableError);

    process.env.QWEN_BASE_URL =
      "https://workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/";
    expect(resolveAiModel("qwen/qwen-plus")).toEqual({
      provider: "qwen",
      model: "qwen-plus",
      apiKey: "test-qwen-key",
      endpoint:
        "https://workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions",
    });
  });
});
