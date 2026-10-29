import type { NavItem } from "@/lib/navigation";
import type { HelperUserPermissions } from "./types";

export function canAccessNavItem(
  item: NavItem,
  isOwner: boolean,
  canAccess: (perm: keyof HelperUserPermissions) => boolean,
): boolean {
  if (item.hidden) return false;
  if (isOwner) return true;

  const to = item.to;
  if (to === "/users" || to === "/users-activities") return false;
  if (to === "/inbox") return canAccess("inbox");
  if (to === "/comments") return canAccess("comments");
  if (to === "/posts") return canAccess("ai_posts");
  if (to === "/ai") return canAccess("ai_agent");
  if (to === "/common-replies") return canAccess("common_replies");
  if (to === "/knowledge") return canAccess("knowledge");
  if (to === "/inventory") return canAccess("inventory");
  if (to === "/billing") return canAccess("billing");
  if (to === "/accounting") return canAccess("accounting");
  if (to === "/ai-keys") return canAccess("ai_agent");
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
  return true; // /dashboard, /settings, /help, /contacts
}

