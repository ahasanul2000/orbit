// [AI-POSTS · Ahasanul] What AI Posts knows about the business. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.hoisted(() => vi.fn());
const graphGet = vi.hoisted(() => vi.fn());
const targetsFor = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql }));
vi.mock("@/lib/meta.server", () => ({ graphGet, graphPost: vi.fn() }));
vi.mock("../targets.server", () => ({ targetsFor }));

import { businessProfile } from "../business.server";

const PAGE = {
  name: "Mahindra Mini Pickup - ACI Motors Ltd.",
  category: "Automotive",
  about: "Mahindra pickups in Bangladesh",
  phone: "16533",
};

beforeEach(() => {
  sql.mockReset();
  graphGet.mockReset();
  targetsFor.mockReset();
  sql.mockImplementation(async (q: string) => {
    if (q.includes("from public.workspaces"))
      return { rows: [{ name: "ACI Motors Razib's Workspace" }] };
    if (q.includes("catalog_items"))
      return { rows: [{ name: "Supro Maxi Truck T4", price: "1330000", currency: "BDT" }] };
    if (q.includes("knowledge_sources"))
      return { rows: [{ title: "Maxximo", content: "Credit Price: 11,70,000 taka" }] };
    return { rows: [] };
  });
});

describe("businessProfile", () => {
  it("brings the Page, its latest posts, the products and the knowledge together", async () => {
    targetsFor.mockResolvedValue([{ pageId: "p1", target: { page_id: "p1", page_token: "tok" } }]);
    graphGet.mockImplementation(async (path: string) =>
      path.includes("/posts")
        ? {
            ok: true,
            body: {
              data: [{ message: "Supro-r notun offer!" }, { story: "updated their cover photo" }],
            },
          }
        : { ok: true, body: PAGE },
    );
    const text = await businessProfile("ws1");
    expect(text).toContain("Facebook Page: Mahindra Mini Pickup - ACI Motors Ltd.");
    expect(text).toContain("Category: Automotive");
    expect(text).toContain("- Supro-r notun offer!");
    expect(text).not.toContain("cover photo");
    expect(text).toContain("- Supro Maxi Truck T4 — 1330000 BDT");
    expect(text).toContain("Credit Price: 11,70,000 taka");
  });

  it("still writes with what it has when no Page is connected", async () => {
    targetsFor.mockResolvedValue([]);
    const text = await businessProfile("ws2");
    expect(text).toContain("Supro Maxi Truck T4");
    expect(graphGet).not.toHaveBeenCalled();
  });

  it("doesn't pass Orbit's default workspace name off as the business", async () => {
    targetsFor.mockResolvedValue([]);
    const text = await businessProfile("ws2");
    expect(text).not.toContain("Business name");
    sql.mockImplementation(async (q: string) =>
      q.includes("from public.workspaces")
        ? { rows: [{ name: "Arham IT Solution" }] }
        : { rows: [] },
    );
    expect(await businessProfile("ws3")).toBe("Business name: Arham IT Solution");
  });
});
