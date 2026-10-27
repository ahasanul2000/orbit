// [POST-MATCH · Ahasanul] A post is matched once, on its Page's agent's model.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.hoisted(() => vi.fn());
const aiChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql }));
vi.mock("@/lib/ai-provider.server", () => ({ aiChat }));

import { matchPostToCatalog } from "../post-product-matcher.server";

const ITEMS = [{ id: "p1", name: "Supro Maxi Truck T4", sku: "", price: 1330000 }];
let saved: { integration_id: string; linked_product_id: string | null; product_metadata: any };
const writes: any[] = [];

beforeEach(() => {
  saved = { integration_id: "int1", linked_product_id: null, product_metadata: null };
  writes.length = 0;
  aiChat.mockReset();
  aiChat.mockImplementation(async () =>
    Response.json({
      choices: [
        {
          message: {
            content: '{"matched":false,"productId":null,"confidence":0,"reason":"Cover photo"}',
          },
        },
      ],
    }),
  );
  sql.mockImplementation(async (q: string, params: unknown[]) => {
    if (q.includes("FROM public.catalog_items")) return { rows: ITEMS };
    if (q.includes("FROM public.social_posts WHERE id")) return { rows: [saved] };
    if (q.includes("from public.ai_agents")) return { rows: [{ model: "brand/chatgpt" }] };
    if (q.includes("UPDATE public.social_posts")) {
      saved = {
        ...saved,
        linked_product_id: params[0] as string | null,
        product_metadata: JSON.parse(params[1] as string),
      };
      writes.push(saved.product_metadata);
    }
    return { rows: [] };
  });
});

const post = {
  id: "post1",
  caption: "Mrsbd updated their cover photo.",
  media_url: "https://img/1.jpg",
};

describe("matchPostToCatalog", () => {
  it("asks the Page's agent's model once, billed to the Page", async () => {
    await matchPostToCatalog("ws", post);
    expect(aiChat).toHaveBeenCalledTimes(1);
    const [body, usage] = aiChat.mock.calls[0];
    expect(body.model).toBe("brand/chatgpt");
    expect(usage).toEqual({ workspaceId: "ws", integrationId: "int1", feature: "post_matching" });
    expect(writes[0].fingerprint).toBeTruthy();
  });

  it("reuses the answer while the post and inventory stay the same", async () => {
    await matchPostToCatalog("ws", post);
    const again = await matchPostToCatalog("ws", post);
    expect(aiChat).toHaveBeenCalledTimes(1);
    expect(again).toMatchObject({ matched: false, reason: "Cover photo" });
  });

  it("asks again when the caption changes", async () => {
    await matchPostToCatalog("ws", post);
    await matchPostToCatalog("ws", { ...post, caption: "Supro-r notun offer" });
    expect(aiChat).toHaveBeenCalledTimes(2);
  });

  it("doesn't ask again for a price or stock change, only for a new product", async () => {
    await matchPostToCatalog("ws", post);
    ITEMS[0].price = 1250000;
    await matchPostToCatalog("ws", post);
    expect(aiChat).toHaveBeenCalledTimes(1);
    ITEMS.push({ id: "p2", name: "Maxximo", sku: "", price: 1170000 });
    await matchPostToCatalog("ws", post);
    expect(aiChat).toHaveBeenCalledTimes(2);
    ITEMS.pop();
    ITEMS[0].price = 1330000;
  });

  it("leaves a person's choice alone", async () => {
    saved.product_metadata = {
      matched_by: "manual",
      matched: false,
      reason: "Manually unlinked by user",
    };
    const r = await matchPostToCatalog("ws", post);
    expect(aiChat).not.toHaveBeenCalled();
    expect(r.reason).toBe("Manually unlinked by user");
  });

  it("tries again next time when the AI fails", async () => {
    aiChat.mockResolvedValueOnce(new Response("busy", { status: 503 }));
    await matchPostToCatalog("ws", post);
    expect(writes[0].fingerprint).toBeUndefined();
    await matchPostToCatalog("ws", post);
    expect(aiChat).toHaveBeenCalledTimes(2);
  });
});
