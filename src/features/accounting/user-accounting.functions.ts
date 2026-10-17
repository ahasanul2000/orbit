// [ACCOUNTING · Ahasanul] Server functions behind the workspace Accounting
// page. Who may see what is decided on the server from the caller's login:
// everyone sees their own usage, owners and admins also their team's.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { USAGE_FEATURES } from "./types";
import {
  LINE_PAGE_SIZE,
  LINE_PAGE_SIZES,
  MAX_ALL_LINES,
  type MyUsage,
  type TeamUsage,
} from "./user-types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const range = { workspaceId: z.string().uuid(), from: day, to: day };

export const getMyAccounting = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        ...range,
        page: z.number().int().min(1).max(100_000).default(1),
        pageSize: z
          .number()
          .int()
          .refine((n) => (LINE_PAGE_SIZES as readonly number[]).includes(n))
          .default(LINE_PAGE_SIZE),
        /** Another member's, for owners and admins. */
        userId: z.string().uuid().nullable().default(null),
        /** Filters on the list of replies. "own" is the person's own use. */
        feature: z.enum(USAGE_FEATURES).nullable().default(null),
        connection: z
          .union([z.literal("own"), z.string().uuid()])
          .nullable()
          .default(null),
        day: day.nullable().default(null),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<MyUsage> => {
    const report = await import("./user-report.server");
    return report.myUsage({
      workspaceId: data.workspaceId,
      viewerId: context.userId,
      userId: data.userId,
      from: data.from,
      to: data.to,
      // "All" (0) is one page of up to MAX_ALL_LINES.
      page: data.pageSize === 0 ? 1 : data.page,
      pageSize: data.pageSize === 0 ? MAX_ALL_LINES : data.pageSize,
      filter: { feature: data.feature, connection: data.connection, day: data.day },
    });
  });

export const getTeamAccounting = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object(range).parse(i))
  .handler(async ({ data, context }): Promise<TeamUsage> => {
    const report = await import("./user-report.server");
    return report.teamUsage({
      workspaceId: data.workspaceId,
      viewerId: context.userId,
      from: data.from,
      to: data.to,
    });
  });
