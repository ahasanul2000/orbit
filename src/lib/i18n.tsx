import { createContext, useContext, type ReactNode } from "react";

export type Lang = "en";

const DICT: Record<string, string> = {
  "nav.Dashboard": "Dashboard",
  "nav.Inbox": "Inbox",
  "nav.Contacts": "Contacts",
  "nav.AI Agent": "AI Agent",
  "nav.Automation": "Automation",
  "nav.Marketing": "Marketing",
  "nav.Emails": "Emails",
  "nav.Journeys": "Emails",
  "nav.Analytics": "Analytics",
  "nav.Knowledge Base": "Knowledge Base",
  "nav.Team": "Team",
  "nav.Users": "Users",
  "nav.Users Activities": "Users Activities",
  "nav.Settings": "Settings",
  "nav.Billing": "Billing",
  "nav.Help": "Help",
  "nav.Admin": "Super Admin",
  "section.workspace": "Workspace",
  "section.growth": "Growth",
  "section.system": "System",
  "top.search": "Search anything…",
  "top.searchPlaceholder": "Search contacts, messages, docs…",
  "top.create": "Create",
  "top.notifications": "Notifications",
  "top.markAllRead": "Mark all read",
  "top.profile": "Profile",
  "top.settings": "Settings",
  "top.signout": "Sign out",
  "top.workspaces": "Workspaces",
  "top.createWorkspace": "Create workspace",
  "top.jumpTo": "Jump to",
  "top.noResults": "No results.",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.loading": "Loading…",
};

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string, fallback?: string) => string };
const I18nContext = createContext<Ctx>({
  lang: "en",
  setLang: () => {},
  t: (k, fb) => DICT[k] ?? fb ?? k,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  return <I18nContext.Provider value={{ lang: "en", setLang: () => {}, t: (k, fb) => DICT[k] ?? fb ?? k }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

export function useT() {
  return useI18n().t;
}
