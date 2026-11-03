// [VOICE · Ahasanul] Reading voice messages. No network or AI.
import { beforeEach, describe, expect, it, vi } from "vitest";

const aiChat = vi.hoisted(() => vi.fn());
const downloadUrl = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai-provider.server", () => ({ aiChat }));
vi.mock("@/lib/media.server", () => ({ downloadUrl }));

import { readVoices, voiceNeedsTeam, withoutReadVoices } from "../transcribe.server";
import { audioFormat, cleanTranscript, MAX_VOICE_BYTES, VOICE_MODELS } from "../types";

const usage = { workspaceId: "w", integrationId: "i" };
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0]);
const voice = (over = {}) => ({ type: "audio" as const, url: "/v.ogg", ...over });
const says = (content: string) => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) });

describe("VOICE_MODELS", () => {
  it("never uses the model that invents speech from silence", () => {
    expect(VOICE_MODELS.join()).not.toContain("gemini-3.8-flash");
    expect(VOICE_MODELS.every((m) => m.includes("lite"))).toBe(true);
  });
});

describe("audioFormat", () => {
  it("goes by the file, not the mime Messenger guessed", () => {
    expect(audioFormat(OGG, "audio/mpeg")).toBe("ogg");
    expect(audioFormat(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]), "audio/mpeg")).toBe("m4a");
    expect(audioFormat(new Uint8Array([0x49, 0x44, 0x33, 0]))).toBe("mp3");
    expect(audioFormat(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBe("wav");
    expect(audioFormat(new Uint8Array([0xff, 0xf1, 0]))).toBe("aac");
    expect(audioFormat(new Uint8Array([0xff, 0xfb, 0]))).toBe("mp3");
  });

  it("falls back to the mime", () => {
    expect(audioFormat(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), "audio/mp4")).toBe("m4a");
    expect(audioFormat(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), "audio/ogg; codecs=opus")).toBe("ogg");
  });
});

describe("cleanTranscript", () => {
  it("keeps what was said", () => {
    expect(cleanTranscript(' "দাম কত?" ')).toBe("দাম কত?");
  });

  it("knows when the speech couldn't be made out", () => {
    expect(cleanTranscript("[unclear]")).toBeNull();
    expect(cleanTranscript("  ")).toBeNull();
  });
});

describe("readVoices", () => {
  beforeEach(() => {
    aiChat.mockReset();
    downloadUrl.mockReset();
    downloadUrl.mockResolvedValue({ bytes: OGG, mime: "audio/ogg" });
  });

  it("marks the attachment and returns the words", async () => {
    aiChat.mockResolvedValue(says("দাম কত?"));
    const a = [voice()];
    expect(await readVoices(a, usage)).toBe("দাম কত?");
    expect(a[0]).toMatchObject({ transcript: "দাম কত?" });
    const [body, ctx] = aiChat.mock.calls[0];
    expect(body.model).toBe(VOICE_MODELS[0]);
    expect(body.messages[0].content[1].input_audio.format).toBe("ogg");
    expect(ctx).toEqual({ ...usage, feature: "voice_transcript", exactModel: true });
  });

  it("tries the next model when one fails", async () => {
    aiChat.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    aiChat.mockResolvedValueOnce(says("price koto"));
    expect(await readVoices([voice()], usage)).toBe("price koto");
    expect(aiChat.mock.calls[1][0].model).toBe(VOICE_MODELS[1]);
  });

  it("leaves one nobody could read for the team", async () => {
    aiChat.mockResolvedValue({ ok: false, json: async () => ({}) });
    const a = [voice()];
    expect(await readVoices(a, usage)).toBe("");
    expect(voiceNeedsTeam(a)).toBe(true);
  });

  it("marks speech it couldn't make out, which isn't for the team", async () => {
    aiChat.mockResolvedValue(says("[unclear]"));
    const a = [voice()];
    expect(await readVoices(a, usage)).toBe("");
    expect(a[0]).toMatchObject({ voiceUnclear: true });
    expect(voiceNeedsTeam(a)).toBe(false);
  });

  it("doesn't ask the AI about a voice over the limit", async () => {
    const long = [voice({ durationSec: 121 })];
    await readVoices(long, usage);
    expect(voiceNeedsTeam(long)).toBe(true);
    downloadUrl.mockResolvedValue({ bytes: new Uint8Array(MAX_VOICE_BYTES + 1), mime: "audio/ogg" });
    const big = [voice()];
    await readVoices(big, usage);
    expect(voiceNeedsTeam(big)).toBe(true);
    expect(aiChat).not.toHaveBeenCalled();
  });

  it("leaves other attachments alone", async () => {
    const a = [{ type: "image" as const, url: "/p.jpg" }];
    expect(await readVoices(a, usage)).toBe("");
    expect(downloadUrl).not.toHaveBeenCalled();
    expect(voiceNeedsTeam(a)).toBe(false);
  });
});

describe("withoutReadVoices", () => {
  it("drops only the voices the agent has the words of", () => {
    const read = voice({ transcript: "x" });
    const unclear = voice({ voiceUnclear: true });
    const photo = { type: "image" as const, url: "/p.jpg" };
    expect(withoutReadVoices([read, unclear, photo])).toEqual([unclear, photo]);
  });
});
