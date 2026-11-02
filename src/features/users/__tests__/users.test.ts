import { describe, expect, it } from "vitest";
import { canAccessNavItem, getDefaultRouteForUser } from "../permissions";
import { DEFAULT_HELPER_PERMISSIONS, type HelperUserPermissions } from "../types";
import { Users, History } from "lucide-react";

describe("Users feature & permissions", () => {
  it("defaults helper permissions correctly", () => {
    expect(DEFAULT_HELPER_PERMISSIONS.inbox).toBe(true);
    expect(DEFAULT_HELPER_PERMISSIONS.comments).toBe(false);
    expect(DEFAULT_HELPER_PERMISSIONS.ai_posts).toBe(false);
    expect(DEFAULT_HELPER_PERMISSIONS.ai_agent).toBe(false);
    expect(DEFAULT_HELPER_PERMISSIONS.billing).toBe(false);
    expect(DEFAULT_HELPER_PERMISSIONS.accounting).toBe(false);
  });

  describe("canAccessNavItem", () => {
    const owner = true;
    const helper = false;

    const navItemUsers = {
      title: "Users",
      to: "/users",
      icon: Users,
      section: "system" as const,
    };

    const navItemActivities = {
      title: "Users Activities",
      to: "/users-activities",
      icon: History,
      section: "system" as const,
    };

    const navItemInbox = {
      title: "Inbox",
      to: "/inbox",
      icon: Users,
      section: "workspace" as const,
    };

    const navItemComments = {
      title: "Comments",
      to: "/comments",
      icon: Users,
      section: "workspace" as const,
    };

    const navItemPosts = {
      title: "AI Posts",
      to: "/posts",
      icon: Users,
      section: "workspace" as const,
    };

    const navItemBilling = {
      title: "Billing",
      to: "/billing",
      icon: Users,
      section: "system" as const,
    };

    const navItemSettings = {
      title: "Settings",
      to: "/settings",
      icon: Users,
      section: "system" as const,
    };

    it("allows workspace owner to access all navigation items", () => {
      const mockCanAccess = () => true;
      expect(canAccessNavItem(navItemUsers, owner, mockCanAccess)).toBe(true);
      expect(canAccessNavItem(navItemActivities, owner, mockCanAccess)).toBe(true);
      expect(canAccessNavItem(navItemInbox, owner, mockCanAccess)).toBe(true);
      expect(canAccessNavItem(navItemBilling, owner, mockCanAccess)).toBe(true);
    });

    it("strictly blocks helper users from Users and Users Activities pages", () => {
      const mockCanAccess = () => true;
      expect(canAccessNavItem(navItemUsers, helper, mockCanAccess)).toBe(false);
      expect(canAccessNavItem(navItemActivities, helper, mockCanAccess)).toBe(false);
    });

    it("respects granular permissions for helper users", () => {
      const perms: HelperUserPermissions = {
        ...DEFAULT_HELPER_PERMISSIONS,
        inbox: true,
        comments: true,
        ai_posts: false,
        billing: false,
      };

      const checkPerm = (key: keyof HelperUserPermissions) => perms[key];

      expect(canAccessNavItem(navItemInbox, helper, checkPerm)).toBe(true);
      expect(canAccessNavItem(navItemComments, helper, checkPerm)).toBe(true);
      expect(canAccessNavItem(navItemPosts, helper, checkPerm)).toBe(false);
      expect(canAccessNavItem(navItemBilling, helper, checkPerm)).toBe(false);
      expect(canAccessNavItem(navItemSettings, helper, checkPerm)).toBe(true);
    });

    it("hides navigation items marked as hidden", () => {
      const hiddenItem = {
        title: "Old Team",
        to: "/team",
        icon: Users,
        section: "growth" as const,
        hidden: true,
      };
      expect(canAccessNavItem(hiddenItem, owner, () => true)).toBe(false);
      expect(canAccessNavItem(hiddenItem, helper, () => true)).toBe(false);
    });

    it("hides dashboard from helper users but allows owner", () => {
      const navItemDashboard = {
        title: "Dashboard",
        to: "/dashboard",
        icon: Users,
        section: "workspace" as const,
      };
      expect(canAccessNavItem(navItemDashboard, owner, () => true)).toBe(true);
      expect(canAccessNavItem(navItemDashboard, helper, () => true)).toBe(false);
    });

    it("resolves default route correctly based on user role and permissions", () => {
      expect(getDefaultRouteForUser(true, () => true)).toBe("/dashboard");
      expect(getDefaultRouteForUser(false, (k) => k === "inbox")).toBe("/inbox");
      expect(getDefaultRouteForUser(false, (k) => k === "comments")).toBe("/comments");
      expect(getDefaultRouteForUser(false, (k) => k === "inventory")).toBe("/inventory");
      expect(getDefaultRouteForUser(false, () => false)).toBe("/settings");
    });
  });
});

