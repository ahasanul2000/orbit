import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import {
  createHelperUser,
  deleteHelperUser,
  deleteMyAccount,
  getWorkspaceChannels,
  listWorkspaceActivities,
  listWorkspaceUsers,
  sendUserPasswordReset,
  updateHelperUser,
} from "./users.server";
import { type HelperUserPermissions } from "./types";

const permissionsSchema = z.object({
  inbox: z.boolean().default(true),
  comments: z.boolean().default(false),
  ai_posts: z.boolean().default(false),
  ai_agent: z.boolean().default(false),
  common_replies: z.boolean().default(false),
  knowledge: z.boolean().default(false),
  inventory: z.boolean().default(false),
  billing: z.boolean().default(false),
  accounting: z.boolean().default(false),
  integrations: z.boolean().default(false),
  orders: z.boolean().default(false), // [ORDERS · Ahasanul]
});

export const listWorkspaceUsersFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    return listWorkspaceUsers(data.workspaceId, context.userId);
  });

export const getWorkspaceChannelsFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    return getWorkspaceChannels(data.workspaceId);
  });

export const createHelperUserFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        fullName: z.string().min(2, "Name must be at least 2 characters"),
        roleTitle: z.string().min(2, "Role title must be at least 2 characters"),
        email: z.string().email("Invalid email address"),
        password: z.string().min(6, "Password must be at least 6 characters"),
        permissions: permissionsSchema,
        assignedChannels: z.array(z.string()).default([]),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    return createHelperUser(
      {
        ...data,
        permissions: data.permissions as HelperUserPermissions,
      },
      context.userId,
    );
  });

export const updateHelperUserFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        memberId: z.string().uuid(),
        fullName: z.string().min(2, "Name must be at least 2 characters"),
        roleTitle: z.string().min(2, "Role title must be at least 2 characters"),
        permissions: permissionsSchema,
        assignedChannels: z.array(z.string()).default([]),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    return updateHelperUser(
      {
        ...data,
        permissions: data.permissions as HelperUserPermissions,
      },
      context.userId,
    );
  });

export const deleteHelperUserFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        memberId: z.string().uuid(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    return deleteHelperUser(data.workspaceId, data.memberId, context.userId);
  });

export const sendUserPasswordResetFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        memberId: z.string().uuid(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    return sendUserPasswordReset(data.workspaceId, data.memberId, context.userId);
  });

export const deleteMyAccountFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        password: z.string().min(1, "Password is required"),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    return deleteMyAccount(context.userId, data.password);
  });

export const listWorkspaceActivitiesFn = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        filterUserId: z.string().uuid().nullable().optional(),
        limit: z.number().int().min(1).max(150).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    return listWorkspaceActivities({
      workspaceId: data.workspaceId,
      requesterUserId: context.userId,
      filterUserId: data.filterUserId,
      limit: data.limit,
    });
  });

