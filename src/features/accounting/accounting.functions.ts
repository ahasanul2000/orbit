// [ACCOUNTING · Ahasanul] Server functions behind the Accounting page in the
// admin panel. Platform admins only. Server modules are imported inside each
// handler so none of them reach the browser bundle.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import type { UsageReport } from "./types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

export const getAiUsageReport = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ from: day, to: day }).parse(i))
  .handler(async ({ data, context }): Promise<UsageReport> => {
    const report = await import("./report.server");
    await report.requirePlatformAdmin(context.userId);
    return report.usageReport(data.from, data.to);
  });

/** Who pays for a connection's automatic replies. */
export const setAiUsageOwner = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ integrationId: z.string().uuid(), userId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const report = await import("./report.server");
    await report.requirePlatformAdmin(context.userId);
    await report.setConnectionOwner(data.integrationId, data.userId);
    return { ok: true };
  });

/** [BYOK · Ahasanul] Whether running out of plan tokens turns AI replies off.
 *  Off by default, so no workspace loses replies until an admin decides. */
export const setAiTokenEnforcement = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ enabled: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const report = await import("./report.server");
    await report.requirePlatformAdmin(context.userId);
    await report.setTokenEnforcement(data.enabled, context.userId);
    return { ok: true };
  });

export const setAiUsageRate = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ rate: z.number().positive().max(10_000) }).parse(i))
  .handler(async ({ data, context }) => {
    const report = await import("./report.server");
    await report.requirePlatformAdmin(context.userId);
    await report.setUsdToBdt(data.rate, context.userId);
    return { ok: true };
  });
