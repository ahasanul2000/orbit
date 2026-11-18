import { NAV_ITEMS, type NavItem } from "@/lib/navigation";
import type { HelperUserPermissions } from "./types";

export function canAccessNavItem(
  item: NavItem,
  isOwner: boolean,
  canAccess: (perm: keyof HelperUserPermissions) => boolean,
): boolean {
  if (item.hidden) return false;
  if (isOwner) return true;

  const to = item.to;
  if (to === "/dashboard") return false;
  if (to === "/users" || to === "/users-activities") return false;
  if (to === "/inbox") return canAccess("inbox");
  if (to === "/comments") return canAccess("comments");
  if (to === "/youtube") return canAccess("comments");
  if (to === "/leads") return canAccess("inbox") || canAccess("comments");
  if (to === "/posts") return canAccess("ai_posts");
  if (to === "/ai") return canAccess("ai_agent");
  if (to === "/common-replies") return canAccess("common_replies");
  if (to === "/knowledge") return canAccess("knowledge");
  if (to === "/inventory") return canAccess("inventory");
  if (to === "/orders") return canAccess("orders"); // [ORDERS · Ahasanul]
  if (to === "/sales") return canAccess("orders"); // [SHOP · Ahasanul] only their assigned Pages
  if (to === "/billing") return canAccess("billing");
  if (to === "/accounting") return canAccess("accounting");
  // [ROLE-FIX · Ahasanul] Owner only: the workspace's AI keys, and contacts have no channel filter yet.
  if (to === "/ai-keys" || to === "/contacts") return false;
  if (
    to === "/automation" ||
    to === "/emails" ||
    to === "/marketing" ||
    to === "/segments" ||
    to === "/analytics" ||
    to === "/team"
  ) {
    return false;
  }
  return true; // /settings, /help
}

/** [ROLE-FIX · Ahasanul] The same rule as the menu, for a page opened by its URL. */
export function canAccessPath(
  pathname: string,
  isOwner: boolean,
  canAccess: (perm: keyof HelperUserPermissions) => boolean,
): boolean {
  if (isOwner) return true;
  if (pathname === "/journeys" || pathname.startsWith("/journeys/")) return false; // part of Emails
  const item = NAV_ITEMS.find((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));
  return item ? canAccessNavItem(item, isOwner, canAccess) : true;
}

export function getDefaultRouteForUser(
  isOwner: boolean,
  canAccess: (perm: keyof HelperUserPermissions) => boolean,
): string {
  if (isOwner) return "/dashboard";
  if (canAccess("inbox")) return "/inbox";
  if (canAccess("comments")) return "/comments";
  if (canAccess("ai_posts")) return "/posts";
  if (canAccess("ai_agent")) return "/ai";
  if (canAccess("common_replies")) return "/common-replies";
  if (canAccess("knowledge")) return "/knowledge";
  if (canAccess("inventory")) return "/inventory";
  if (canAccess("orders")) return "/orders"; // [ORDERS · Ahasanul]
  return "/settings";
}
