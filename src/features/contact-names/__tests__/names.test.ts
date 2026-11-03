// [CONTACT-NAMES · Ahasanul] No database or network.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.hoisted(() => vi.fn());
const profileName = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql }));
vi.mock("@/features/human-touch/human-touch.server", () => ({
  profileName,
  usableName: (n: string | null | undefined) => {
    const t = (n ?? "").trim();
    return t && !/^(messenger|instagram|whatsapp|facebook|tiktok)\b/i.test(t) ? t : null;
  },
}));

import { fillNamesFromSync, isPlaceholderName, withRealName } from "../names.server";

const contact = (full_name = "messenger 4233") => ({ id: "c1", full_name, phone: "x" });
const who = { workspaceId: "w", provider: "messenger", threadId: "t4233", token: "tok" };

/** Comment names to answer the lookup with; any update just succeeds. */
function comments(...names: Array<string | null>) {
  sql.mockImplementation(async (q: string) =>
    q.includes("social_comments") ? { rows: names.map((sender_name) => ({ sender_name })) } : { rows: [] },
  );
}
const updates = () => sql.mock.calls.filter(([q]) => String(q).includes("update public.contacts"));

describe("isPlaceholderName", () => {
  it("knows only the generated form", () => {
    for (const n of ["messenger 4233", "Instagram 12ab", "WhatsApp 7788", "TikTok 99zz"]) {
      expect(isPlaceholderName(n)).toBe(true);
    }
    for (const n of ["Messenger Rahim", "messenger", "Rahim Uddin", "messenger 42335", "", null]) {
      expect(isPlaceholderName(n)).toBe(false);
    }
  });
});

describe("withRealName", () => {
  beforeEach(() => {
    sql.mockReset();
    profileName.mockReset();
    profileName.mockResolvedValue(null);
    comments();
  });

  it("leaves a real or typed-in name alone, without looking anything up", async () => {
    const c = contact("Rahim Uddin");
    expect(await withRealName(c, who)).toBe(c);
    expect(profileName).not.toHaveBeenCalled();
    expect(sql).not.toHaveBeenCalled();
  });

  it("uses the name that came with the message first", async () => {
    const r = await withRealName(contact(), { ...who, known: "Sharmin Akter" });
    expect(r.full_name).toBe("Sharmin Akter");
    expect(profileName).not.toHaveBeenCalled();
    expect(updates()[0][1]).toEqual(["Sharmin Akter", "c1", "messenger 4233"]);
  });

  it("then the profile", async () => {
    profileName.mockResolvedValue("Tasnuva Tavasum");
    expect((await withRealName(contact(), who)).full_name).toBe("Tasnuva Tavasum");
  });

  it("then their comments, skipping the 'User' stand-in", async () => {
    comments("User", "Tasnuva Tavasum");
    expect((await withRealName(contact(), who)).full_name).toBe("Tasnuva Tavasum");
  });

  it("keeps the placeholder when nothing is known", async () => {
    comments("User");
    const c = contact();
    expect(await withRealName(c, { ...who, known: "messenger 4233" })).toBe(c);
    expect(updates()).toHaveLength(0);
  });

  it("only overwrites the placeholder it read", async () => {
    await withRealName(contact(), { ...who, known: "Rahim" });
    expect(String(updates()[0][0])).toContain("and full_name = $3");
  });

  it("never fails the message", async () => {
    profileName.mockRejectedValue(new Error("graph down"));
    const c = contact();
    expect(await withRealName(c, who)).toBe(c);
  });
});

describe("fillNamesFromSync", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("does nothing when the threads have no usable name", async () => {
    await fillNamesFromSync("w", "messenger", [{ threadId: "t", name: "messenger 4233" }, { threadId: "u" }]);
    expect(sql).not.toHaveBeenCalled();
  });

  it("reads once and writes only the placeholders that matched", async () => {
    sql.mockImplementation(async (q: string) =>
      q.includes("select id") ? { rows: [{ id: "c1", full_name: "messenger 4233", thread: "t1" }] } : { rows: [] },
    );
    await fillNamesFromSync("w", "messenger", [
      { threadId: "t1", name: "Rahim Uddin" },
      { threadId: "t2", name: "Karim" },
    ]);
    expect(sql).toHaveBeenCalledTimes(2);
    expect(sql.mock.calls[0][1]).toEqual(["w", "psid", ["t1", "t2"]]);
    expect(sql.mock.calls[1][1]).toEqual(["Rahim Uddin", "c1", "messenger 4233"]);
  });

  it("uses Instagram's id for Instagram", async () => {
    sql.mockResolvedValue({ rows: [] });
    await fillNamesFromSync("w", "instagram", [{ threadId: "t", name: "rahim" }]);
    expect(sql.mock.calls[0][1][1]).toBe("ig_user_id");
  });

  it("never fails the sync", async () => {
    sql.mockRejectedValue(new Error("db down"));
    await expect(fillNamesFromSync("w", "messenger", [{ threadId: "t", name: "R" }])).resolves.toBeUndefined();
  });
});
