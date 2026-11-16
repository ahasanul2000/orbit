// [CLAIMED-PAGE · Ahasanul]
import { describe, expect, it } from "vitest";

import { claimLabel, maskEmail } from "../owner";

describe("maskEmail", () => {
  it.each([
    ["didar@gmail.com", "di***@gmail.com"],
    ["ab@x.com", "a***@x.com"],
    ["a@x.com", "a***@x.com"],
    ["  rahim.uddin@aci-bd.com ", "ra***@aci-bd.com"],
  ])("%s → %s", (input, out) => expect(maskEmail(input)).toBe(out));

  it.each([null, undefined, "", "no-at-sign", "@x.com"])("nothing for %s", (input) =>
    expect(maskEmail(input)).toBeNull(),
  );
});

describe("claimLabel", () => {
  const owner = { workspace: "Didar's Workspace", email: "didar@gmail.com" };

  it("the Super Admin sees the workspace and the full email", () => {
    expect(claimLabel(owner, true)).toBe("Didar's Workspace · didar@gmail.com");
  });

  it("everyone else sees only a hidden email, never the workspace", () => {
    expect(claimLabel(owner, false)).toBe("di***@gmail.com");
  });

  it("nothing when the owner isn't known", () => {
    expect(claimLabel(undefined, true)).toBeNull();
    expect(claimLabel({ workspace: null, email: null }, false)).toBeNull();
    expect(claimLabel({ workspace: "W", email: null }, true)).toBe("W");
  });
});
