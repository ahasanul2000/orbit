// [KNOWLEDGE-IMAGES · Ahasanul] Photos in the knowledge base. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql }));
vi.mock("@/lib/ai-provider.server", () => ({ aiChat: vi.fn() }));
vi.mock("@/lib/embedding.server", () => ({ searchChunks: vi.fn() }));

import { knowledgeNote } from "@/features/knowledge-context/context.server";

import { parseDescription } from "../describe.server";
import { finishReply } from "../reply.server";
import { decodeImage } from "../storage.server";
import { MAX_PHOTOS_PER_REPLY, photoCode, photoTag, readReplyTags } from "../types";

const SUPRO = "3f2a9c1b-0d4e-4f00-9a11-222233334444";
const MAXIMO = "7b6c5d4e-1111-4222-8333-444455556666";

describe("photo codes", () => {
  it("are the id's first 8 hex digits", () => {
    expect(photoCode(SUPRO)).toBe("3f2a9c1b");
    expect(photoTag(SUPRO)).toBe("[photo:3f2a9c1b]");
  });
});

describe("readReplyTags", () => {
  it("takes the photo tags out of the reply, in order, once each", () => {
    const r = readReplyTags(
      "সুপ্রোর দাম ৮,৯৫,০০০ টাকা।\n\n[photo:3F2A9C1B]\n[photo:3f2a9c1b]\n[photo:7b6c5d4e]",
    );
    expect(r.text).toBe("সুপ্রোর দাম ৮,৯৫,০০০ টাকা।");
    expect(r.codes).toEqual(["3f2a9c1b", "7b6c5d4e"]);
    expect(r.handover).toBe(false);
  });

  it(`sends at most ${MAX_PHOTOS_PER_REPLY} photos`, () => {
    const r = readReplyTags("[photo:11111111] [photo:22222222] [photo:33333333]");
    expect(r.codes).toHaveLength(MAX_PHOTOS_PER_REPLY);
    expect(r.text).toBe("");
  });

  it("sees a handover", () => {
    expect(readReplyTags("[handover]")).toEqual({ text: "", codes: [], handover: true });
  });

  it("keeps what the photo shows when it hands over", () => {
    expect(readReplyTags("এটি সুপ্রোর সাইড মিরর।\n[handover]")).toEqual({
      text: "এটি সুপ্রোর সাইড মিরর।",
      codes: [],
      handover: true,
    });
  });

  it("leaves a reply without tags alone", () => {
    expect(readReplyTags("জি, [বিস্তারিত] জানাচ্ছি").text).toBe("জি, [বিস্তারিত] জানাচ্ছি");
  });
});

describe("finishReply", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("sends only photos the agent's knowledge base has, in the order asked", async () => {
    sql.mockResolvedValue({
      rows: [
        { id: MAXIMO, title: "Maximo HD", url: "/uploads/knowledge/w/b.jpg" },
        { id: SUPRO, title: "Supro poster", url: "/uploads/knowledge/w/a.jpg" },
      ],
    });
    const r = await finishReply("এই যে ছবি\n[photo:3f2a9c1b]\n[photo:7b6c5d4e]\n[photo:deadbeef]", {
      agentId: "ag",
      sendsPhotos: true,
    });
    expect(r.text).toBe("এই যে ছবি");
    expect(r.photos.map((p) => p.title)).toEqual(["Supro poster", "Maximo HD"]);
    expect(sql.mock.calls[0][1]).toEqual(["ag", "image", ["3f2a9c1b", "7b6c5d4e"]]);
  });

  it("sends no photos where the channel can't, but still cleans the text", async () => {
    const r = await finishReply("দাম ৮ লাখ\n[photo:3f2a9c1b]", {
      agentId: "ag",
      sendsPhotos: false,
    });
    expect(r).toEqual({ text: "দাম ৮ লাখ", photos: [], handover: false });
    expect(sql).not.toHaveBeenCalled();
  });

  it("sends nothing when the lookup fails", async () => {
    sql.mockRejectedValue(new Error("db down"));
    const r = await finishReply("[photo:3f2a9c1b]", { agentId: "ag", sendsPhotos: true });
    expect(r.photos).toEqual([]);
  });
});

describe("knowledgeNote", () => {
  const withPhoto = `### Supro poster\nPhoto to send: ${photoTag(SUPRO)}\nA blue mini truck.`;

  it("tells the AI how to send photos where replies can carry them", () => {
    expect(knowledgeNote(withPhoto, true)).toContain("PHOTOS:");
  });

  it("says nothing about photos elsewhere, or when there are none", () => {
    expect(knowledgeNote(withPhoto)).not.toContain("PHOTOS:");
    expect(knowledgeNote("### Prices\nSupro 8 lakh", true)).not.toContain("PHOTOS:");
  });
});

describe("parseDescription", () => {
  it("reads the AI's JSON", () => {
    const r = parseDescription(
      '```json\n{"title":"Mahindra Supro Maxi Truck T4 poster","description":"Text on the photo:\\nপেলোড ক্যাপাসিটি ৯০০ কেজি"}\n```',
    );
    expect(r.title).toBe("Mahindra Supro Maxi Truck T4 poster");
    expect(r.description).toContain("৯০০ কেজি");
  });

  it("keeps a reply that isn't JSON as the description", () => {
    expect(parseDescription("A blue truck.")).toEqual({ title: "", description: "A blue truck." });
  });
});

describe("decodeImage", () => {
  it("takes JPG, PNG and WebP", () => {
    expect(decodeImage("data:image/jpg;base64,AAAA").mime).toBe("image/jpeg");
    expect(decodeImage("data:image/png;base64,AAAA").bytes.byteLength).toBe(3);
  });

  it("refuses anything else", () => {
    expect(() => decodeImage("data:image/svg+xml;base64,AAAA")).toThrow();
    expect(() => decodeImage("data:text/html;base64,AAAA")).toThrow();
  });
});
