export type HelperUserPermissions = {
  inbox: boolean;
  comments: boolean;
  ai_posts: boolean;
  ai_agent: boolean;
  common_replies: boolean;
  knowledge: boolean;
  inventory: boolean;
  billing: boolean;
  accounting: boolean;
  integrations: boolean;
  orders: boolean; // [ORDERS · Ahasanul] Orders page and Create order in the inbox
};

export const DEFAULT_HELPER_PERMISSIONS: HelperUserPermissions = {
  inbox: true,
  comments: false,
  ai_posts: false,
  ai_agent: false,
  common_replies: false,
  knowledge: false,
  inventory: false,
  billing: false,
  accounting: false,
  integrations: false,
  orders: false, // [ORDERS · Ahasanul]
};

export type WorkspaceChannelDTO = {
  id: string;
  provider: "messenger" | "instagram" | "whatsapp" | "webchat" | "tiktok";
  external_account_id: string;
  display_name: string;
  status: string;
  page_id?: string | null;
};

export type WorkspaceUserDTO = {
  id: string; // workspace_members id
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: "owner" | "admin" | "member" | "viewer";
  role_title: string;
  permissions: HelperUserPermissions;
  assigned_channels: string[];
  is_owner: boolean;
  created_at: string;
};

export type WorkspaceActivityDTO = {
  id: string;
  workspace_id: string;
  actor_id: string | null;
  actor_name: string;
  actor_email: string;
  actor_avatar: string | null;
  actor_role_title: string;
  action: string;
  target: string | null;
  metadata: Record<string, any>;
  created_at: string;
};

export type CreateHelperUserInput = {
  workspaceId: string;
  fullName: string;
  roleTitle: string;
  email: string;
  password: string;
  permissions: HelperUserPermissions;
  assignedChannels: string[];
};

export type UpdateHelperUserInput = {
  workspaceId: string;
  memberId: string;
  fullName: string;
  roleTitle: string;
  permissions: HelperUserPermissions;
  assignedChannels: string[];
};

