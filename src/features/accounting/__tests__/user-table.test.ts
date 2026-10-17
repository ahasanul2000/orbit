// [ACCOUNTING · Ahasanul] Searching, sorting and paging the user list.
import { describe, expect, it } from "vitest";

import type { UserUsage } from "../types";
import { displayName, nextSort, paginateUsers, searchUsers, sortUsers } from "../user-table";

const user = (
  id: string | null,
  name: string | null,
  email: string | null,
  over: Partial<UserUsage> = {},
): UserUsage => ({
  user_id: id,
  name,
  email,
  calls: 0,
  input_tokens: 0,
  output_tokens: 0,
  cost_usd: 0,
  unpriced_calls: 0,
  free_tokens: 0,
  own_key_tokens: 0,
  models: [],
  features: [],
  ...over,
});

const rahim = user("1", "Rahim Uddin", "rahim@aci.test", { calls: 5, cost_usd: 2 });
const karim = user("2", "Karim", "karim@sales.aci.test", { calls: 50, cost_usd: 1 });
const nameless = user("3", null, "zoe@aci.test", { calls: 1, cost_usd: 3 });
const unassigned = user(null, null, null, { calls: 9, cost_usd: 0.5 });
const all = [rahim, karim, nameless, unassigned];

describe("searchUsers", () => {
  it("matches name or email, any case, every word", () => {
    expect(searchUsers(all, "RAHIM").map((u) => u.user_id)).toEqual(["1"]);
    expect(searchUsers(all, "sales.aci").map((u) => u.user_id)).toEqual(["2"]);
    expect(searchUsers(all, "aci rahim").map((u) => u.user_id)).toEqual(["1"]);
    expect(searchUsers(all, "not assigned").map((u) => u.user_id)).toEqual([null]);
    expect(searchUsers(all, "  ")).toHaveLength(4);
    expect(searchUsers(all, "nobody")).toEqual([]);
  });
});

describe("sortUsers", () => {
  it("sorts numbers both ways and names A→Z", () => {
    expect(sortUsers(all, "cost_usd", "desc").map((u) => u.user_id)).toEqual(["3", "1", "2", null]);
    expect(sortUsers(all, "calls", "asc").map((u) => u.user_id)).toEqual(["3", "1", null, "2"]);
    expect(sortUsers(all, "name", "asc").map(displayName)).toEqual([
      "Karim",
      "Not assigned",
      "Rahim Uddin",
      "zoe@aci.test",
    ]);
  });

  it("doesn't change the list it was given", () => {
    const copy = [...all];
    sortUsers(all, "name", "desc");
    expect(all).toEqual(copy);
  });
});

describe("paginateUsers", () => {
  const many = Array.from({ length: 23 }, (_, i) => user(String(i), `U${i}`, null));

  it("cuts pages and says which rows are shown", () => {
    const p3 = paginateUsers(many, 10, 3);
    expect([p3.page, p3.pageCount, p3.total, p3.from, p3.to, p3.items.length]).toEqual([
      3, 3, 23, 21, 23, 3,
    ]);
  });

  it("keeps the page in range, and copes with an empty list", () => {
    expect(paginateUsers(many, 10, 99).page).toBe(3);
    expect(paginateUsers(many, 10, 0).page).toBe(1);
    expect(paginateUsers([], 10, 1)).toMatchObject({
      page: 1,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });
});

describe("nextSort", () => {
  it("flips the same column and starts a new one in the useful direction", () => {
    expect(nextSort({ key: "cost_usd", direction: "desc" }, "cost_usd")).toEqual({
      key: "cost_usd",
      direction: "asc",
    });
    expect(nextSort({ key: "cost_usd", direction: "desc" }, "name")).toEqual({
      key: "name",
      direction: "asc",
    });
    expect(nextSort({ key: "name", direction: "asc" }, "calls")).toEqual({
      key: "calls",
      direction: "desc",
    });
  });
});
