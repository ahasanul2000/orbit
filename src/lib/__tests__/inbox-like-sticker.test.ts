import { describe, it, expect } from "vitest";

// Extracted pure logic matching MessageBubble rendering behavior in _app.inbox.tsx
function computeBubbleDisplay(m: {
  body?: string;
  attachments?: { url: string; type?: string; mime?: string }[];
}) {
  const atts = (m.attachments ?? []).filter(
    (a, idx, arr) => !a?.url || arr.findIndex((x) => x.url === a.url) === idx
  );
  const isPlaceholderOnly = /^(\[[^\]]*\]\s*)+$/.test(m.body ?? "");
  const isStickerFallback = (isPlaceholderOnly || m.body === "👍" || m.body === "❤️") && atts.length > 0;
  const showBody = Boolean(m.body && !isStickerFallback);

  return {
    showBody,
    renderedText: showBody ? m.body : null,
    renderedAttachmentCount: atts.length,
    renderedAttachmentUrls: atts.map((a) => a.url),
  };
}

describe("Inbox Like Sticker & Attachment Deduplication", () => {
  it("renders exactly 1 blue like sticker image and hides redundant text emoji when duplicate attachments are present", () => {
    const message = {
      body: "👍",
      attachments: [
        { url: "https://orbitchatbot.com/uploads/like-0.jpg", type: "image" },
        { url: "https://orbitchatbot.com/uploads/like-0.jpg", type: "image" }, // duplicate from Meta
      ],
    };

    const result = computeBubbleDisplay(message);
    expect(result.showBody).toBe(false);
    expect(result.renderedText).toBeNull();
    expect(result.renderedAttachmentCount).toBe(1);
    expect(result.renderedAttachmentUrls).toEqual(["https://orbitchatbot.com/uploads/like-0.jpg"]);
  });

  it("renders typed text emoji when customer sends 👍 without any image attachment", () => {
    const message = {
      body: "👍",
      attachments: [],
    };

    const result = computeBubbleDisplay(message);
    expect(result.showBody).toBe(true);
    expect(result.renderedText).toBe("👍");
    expect(result.renderedAttachmentCount).toBe(0);
  });

  it("renders both text and photo when customer sends text caption along with an image", () => {
    const message = {
      body: "This is great 👍",
      attachments: [{ url: "https://orbitchatbot.com/uploads/product.jpg", type: "image" }],
    };

    const result = computeBubbleDisplay(message);
    expect(result.showBody).toBe(true);
    expect(result.renderedText).toBe("This is great 👍");
    expect(result.renderedAttachmentCount).toBe(1);
  });

  it("renders multiple unique photos when customer sends multiple different images", () => {
    const message = {
      body: "[photo] [photo]",
      attachments: [
        { url: "https://orbitchatbot.com/uploads/front.jpg", type: "image" },
        { url: "https://orbitchatbot.com/uploads/back.jpg", type: "image" },
      ],
    };

    const result = computeBubbleDisplay(message);
    expect(result.showBody).toBe(false);
    expect(result.renderedAttachmentCount).toBe(2);
    expect(result.renderedAttachmentUrls).toEqual([
      "https://orbitchatbot.com/uploads/front.jpg",
      "https://orbitchatbot.com/uploads/back.jpg",
    ]);
  });
});
