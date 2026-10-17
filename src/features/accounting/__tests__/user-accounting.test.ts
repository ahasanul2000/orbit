// [ACCOUNTING · Ahasanul] The workspace Accounting page: who may see what, and
// the files it makes. No database: sql is faked.
import { describe, expect, it, vi } from "vitest";

const roles = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/db.server", () => ({
  sql: vi.fn(async (text: string, params: unknown[]) => {
    if (text.includes("from public.workspace_members") && text.includes("user_id = $2")) {
      const role = roles.get(String(params[1]));
      return { rows: role ? [{ role }] : [] };
    }
    if (text.includes("from public.workspace_members")) {
      return { rows: [...roles].map(([user_id, role]) => ({ user_id, role })) };
    }
    if (text.includes("from public.platform_settings"))
      return { rows: [{ value: { value: "120" } }] };
    if (text.includes("from auth.users")) return { rows: [] };
    if (
      text.includes("count(*) as calls, coalesce(sum(input_tokens)") &&
      text.includes("billed = $4")
    ) {
      return {
        rows: [
          { calls: "2", input_tokens: "30", output_tokens: "10", cost_usd: "0.5", unpriced: "0" },
        ],
      };
    }
    if (text.includes("group by billed")) {
      return {
        rows: [
          { billed: "owner", calls: "2", input_tokens: "30", output_tokens: "10", cost_usd: "0.5" },
        ],
      };
    }
    return { rows: [] };
  }),
}));

import { myUsage, teamUsage } from "../user-report.server";
import { invoiceInputs, myExcelRows, teamExcelRows } from "../user-export";
import type { MyUsage } from "../user-types";

const range = { workspaceId: "ws", from: "2026-10-01", to: "2026-10-17", page: 1, pageSize: 25 };
roles.set("owner", "owner");
roles.set("member", "member");

describe("who may see what", () => {
  it("lets everyone see their own usage, in taka", async () => {
    const m = await myUsage({ ...range, viewerId: "member" });
    expect(m.can_see_team).toBe(false);
    expect(m.total).toMatchObject({ calls: 2, cost_bdt: 60 }); // $0.50 × 120
  });

  it("lets owners and admins see the team and a member's details", async () => {
    expect((await myUsage({ ...range, viewerId: "owner" })).can_see_team).toBe(true);
    await expect(myUsage({ ...range, viewerId: "owner", userId: "member" })).resolves.toBeTruthy();
    const team = await teamUsage({
      workspaceId: "ws",
      from: range.from,
      to: range.to,
      viewerId: "owner",
    });
    expect(team.members.map((m) => [m.user_id, m.role, m.cost_bdt])).toEqual([
      ["owner", "owner", 60],
      ["member", "member", 0],
    ]);
  });

  it("stops members from seeing the team or anyone else, and outsiders entirely", async () => {
    await expect(
      teamUsage({ workspaceId: "ws", from: range.from, to: range.to, viewerId: "member" }),
    ).rejects.toThrow(/owners and admins/);
    await expect(myUsage({ ...range, viewerId: "member", userId: "owner" })).rejects.toThrow(
      /owners and admins/,
    );
    await expect(myUsage({ ...range, viewerId: "stranger" })).rejects.toThrow(/access/);
  });
});

describe("files", () => {
  const usage: MyUsage = {
    from: "2026-10-01",
    to: "2026-10-17",
    user: { id: "u1", name: "Rahim", email: "r@aci.test" },
    can_see_team: false,
    total: { calls: 3, input_tokens: 40, output_tokens: 20, cost_bdt: 12.5, unpriced_calls: 0 },
    by_feature: [{ feature: "agent_reply", calls: 3, cost_bdt: 12.5 }],
    by_connection: [
      { integration_id: "i1", name: "ACI Dhaka", provider: "messenger", calls: 3, cost_bdt: 12.5 },
    ],
    by_day: [{ day: "2026-10-12", calls: 3, cost_bdt: 12.5 }],
    lines: [],
    lines_total: 3,
    lines_sum: { calls: 3, input_tokens: 40, output_tokens: 20, cost_bdt: 12.5 },
    by_source: [],
    plan_tokens: null,
    page: 1,
    page_size: 25,
  };

  it("summarises by feature, Page and day, with a total, in taka", () => {
    const rows = myExcelRows(usage);
    expect(rows.map((r) => r[4])).toEqual(["Group", "Feature", "Page / channel", "Day", ""]);
    expect(rows.at(-1)).toEqual(["Total", "", "", "", "", "", 3, 12.5]);
  });

  it("lists every member with a total", () => {
    const rows = teamExcelRows({
      from: "2026-10-01",
      to: "2026-10-17",
      total: { calls: 3, cost_bdt: 12.5 },
      members: [
        {
          user_id: "u1",
          name: "Rahim",
          email: "r@aci.test",
          role: "owner",
          calls: 3,
          input_tokens: 40,
          output_tokens: 20,
          cost_bdt: 12.5,
        },
        {
          user_id: "u2",
          name: null,
          email: "k@aci.test",
          role: null,
          calls: 0,
          input_tokens: 0,
          output_tokens: 0,
          cost_bdt: 0,
        },
      ],
    });
    expect(rows[2]).toEqual([
      "2026-10-01",
      "2026-10-17",
      "k@aci.test",
      "k@aci.test",
      "left",
      0,
      0,
      0,
      0,
    ]);
    expect(rows.at(-1)).toEqual(["Total", "", "", "", "", 3, 40, 20, 12.5]);
  });

  it("hands the invoice taka at a rate of 1, so it prints the same taka", () => {
    const { user, report } = invoiceInputs(usage);
    expect(report.usd_to_bdt).toBe(1);
    expect(user.cost_usd).toBe(12.5);
    expect(user.features).toEqual([{ feature: "agent_reply", calls: 3, cost_usd: 12.5 }]);
  });
});

describe("reply filters", () => {
  it("builds conditions numbered after the fixed parameters", async () => {
    const { lineConditions } = await import("../user-report.server");
    expect(lineConditions(undefined, 5)).toEqual({ sql: "", params: [] });
    const all = lineConditions(
      {
        feature: "agent_reply",
        connection: "11111111-1111-1111-1111-111111111111",
        day: "2026-10-12",
      },
      5,
    );
    expect(all.params).toEqual([
      "agent_reply",
      "11111111-1111-1111-1111-111111111111",
      "2026-10-12",
    ]);
    expect(all.sql).toContain("b.feature = $5");
    expect(all.sql).toContain("b.integration_id = $6");
    expect(all.sql).toContain("= $7");
  });

  it("treats 'own' as replies with no Page, without a parameter", async () => {
    const { lineConditions } = await import("../user-report.server");
    expect(lineConditions({ connection: "own", day: "2026-10-12" }, 5)).toEqual({
      sql: " and b.integration_id is null and to_char(b.created_at at time zone 'Asia/Dhaka', 'YYYY-MM-DD') = $5",
      params: ["2026-10-12"],
    });
  });
});
