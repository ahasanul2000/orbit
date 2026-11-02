// [ROLE-FIX · Ahasanul] Who may do what on the server. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql }));

import { requireAccess, requireCatalogItem, requireChannel, requireOwner } from "../access.server";

const helper = {
  role: "member",
  permissions: { inbox: true, inventory: true },
  assigned_channels: ["page-a"],
};

/** Answers each query by the table it reads. */
function db(tables: { member?: unknown; admin?: boolean; integration?: boolean; item?: unknown }) {
  sql.mockImplementation(async (q: string) => {
    if (q.includes("from public.workspace_members")) {
      return { rows: tables.member ? [tables.member] : [] };
    }
    if (q.includes("platform_admins")) return { rows: tables.admin ? [{}] : [] };
    if (q.includes("from public.integrations")) return { rows: tables.integration ? [{}] : [] };
    if (q.includes("select workspace_id")) {
      return { rows: [{ workspace_id: "w", integration_id: null }] };
    }
    if (q.includes("from public.catalog_items")) return { rows: [tables.item] };
    return { rows: [] };
  });
}

describe("requireAccess", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("refuses someone from another workspace", async () => {
    db({});
    await expect(requireAccess("u", "w")).rejects.toThrow("don't have access");
  });

  it("lets a platform admin through", async () => {
    db({ admin: true });
    await expect(requireAccess("u", "w", "billing")).resolves.toBeNull();
  });

  it("gives the owner everything", async () => {
    db({ member: { role: "owner", permissions: {}, assigned_channels: [] } });
    await expect(requireAccess("u", "w", "billing")).resolves.toBeNull();
  });

  it("holds a helper to their permissions", async () => {
    db({ member: helper });
    await expect(requireAccess("u", "w", "inbox")).resolves.toBeTruthy();
    await expect(requireAccess("u", "w", "billing")).rejects.toThrow("permission");
    await expect(requireAccess("u", "w", "billing", "inbox")).resolves.toBeTruthy();
    await expect(requireAccess("u", "w")).resolves.toBeTruthy();
  });

  it("treats a missing permission as no", async () => {
    db({ member: { role: "admin", permissions: {}, assigned_channels: [] } });
    await expect(requireAccess("u", "w", "inbox")).rejects.toThrow("permission");
  });
});

describe("requireOwner", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("is only for the owner", async () => {
    db({ member: helper });
    await expect(requireOwner("u", "w")).rejects.toThrow("permission");
    db({ member: { role: "owner" } });
    await expect(requireOwner("u", "w")).resolves.toBeUndefined();
  });
});

describe("requireChannel", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("lets a helper use an assigned channel only", async () => {
    db({ member: helper, integration: true });
    await expect(requireChannel("u", "page-a", "w", "inbox")).resolves.toBeUndefined();
    await expect(requireChannel("u", "page-b", "w", "inbox")).rejects.toThrow("permission");
  });

  it("needs the permission too", async () => {
    db({ member: helper, integration: true });
    await expect(requireChannel("u", "page-a", "w", "comments")).rejects.toThrow("permission");
  });

  it("refuses a channel of another workspace, even for the owner", async () => {
    db({ member: { role: "owner" }, integration: false });
    await expect(requireChannel("u", "page-x", "w", "inbox")).rejects.toThrow("don't have access");
  });

  it("refuses a helper a row with no channel", async () => {
    db({ member: helper, integration: true });
    await expect(requireChannel("u", null, "w", "inbox")).rejects.toThrow("permission");
  });
});

describe("requireCatalogItem", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("lets a helper change common products and their own channel's", async () => {
    db({ member: helper, item: { assigned_channels: [] } });
    await expect(requireCatalogItem("u", "i")).resolves.toBeUndefined();
    db({ member: helper, item: { assigned_channels: ["page-a"] } });
    await expect(requireCatalogItem("u", "i")).resolves.toBeUndefined();
  });

  it("stops a helper at another channel's product", async () => {
    db({ member: helper, item: { assigned_channels: ["page-b"] } });
    await expect(requireCatalogItem("u", "i")).rejects.toThrow("permission");
  });
});
