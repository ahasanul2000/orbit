// [CLAIMED-PAGE · Ahasanul]
import { describe, expect, it } from "vitest";

import { claimLabel } from "../owner";

describe("claimLabel", () => {
  const owner = { workspace: "Didar's Workspace", email: "didar@gmail.com" };

  it("the Super Admin sees the workspace and the owner's email", () => {
    expect(claimLabel(owner, true)).toBe("Didar's Workspace · didar@gmail.com");
  });

  it("everyone else sees only the workspace name, never the email", () => {
    expect(claimLabel(owner, false)).toBe("Didar's Workspace");
  });

  it("nothing when the owner isn't known", () => {
    expect(claimLabel(undefined, true)).toBeNull();
    expect(claimLabel({ workspace: null, email: "a@b.com" }, false)).toBeNull();
    expect(claimLabel({ workspace: null, email: "a@b.com" }, true)).toBe("a@b.com");
  });
});
