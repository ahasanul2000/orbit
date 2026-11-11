// [ACCOUNTING · Ahasanul] The AI balance card on both Accounting pages. Anyone
// logged in may see it; only platform admins get the Add credit button.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { LOW_BALANCE_USD, type AiBalance, type BalanceAlert } from "./balance";

export const getAiBalance = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .handler(async ({ context }): Promise<AiBalance | null> => {
    const { openRouterBalance } = await import("./balance.server");
    const report = await import("./report.server");
    const usd = await openRouterBalance();
    if (usd === null) return null;
    const [rate, canAddCredit] = await Promise.all([
      report.usdToBdt(),
      report.requirePlatformAdmin(context.userId).then(
        () => true,
        () => false,
      ),
    ]);
    return { usd, bdt: usd * rate, low: usd < LOW_BALANCE_USD, canAddCredit };
  });

// [AI-BALANCE-ALERT · Ahasanul] The red alert in the top bar. In the Super Admin
// panel (no workspace): the platform balance. In a workspace: the money its
// replies spend — its own OpenRouter key, or Orbit AI's balance. Null when
// nothing is low, or when it can't be known (own keys of other providers).
export const getBalanceAlert = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i: { workspaceId: string | null }) =>
    z.object({ workspaceId: z.string().uuid().nullable() }).parse(i),
  )
  .handler(async ({ data, context }): Promise<BalanceAlert | null> => {
    const { openRouterBalance, ownOpenRouterBalance } = await import("./balance.server");
    const report = await import("./report.server");
    const isPlatformAdmin = () =>
      report.requirePlatformAdmin(context.userId).then(
        () => true,
        () => false,
      );

    let kind: BalanceAlert["kind"];
    let usd: number | null;
    if (!data.workspaceId) {
      if (!(await isPlatformAdmin())) return null;
      kind = "admin";
      usd = await openRouterBalance();
    } else {
      const { requireAccess } = await import("@/features/users/access.server");
      const { getAiAccess } = await import("@/features/byok/access.server");
      await requireAccess(context.userId, data.workspaceId);
      const access = await getAiAccess(data.workspaceId);
      if (access.effective === "own") {
        kind = "own";
        usd = await ownOpenRouterBalance(data.workspaceId);
      } else if (access.effective === "orbit") {
        kind = (await isPlatformAdmin()) ? "admin" : "orbit";
        usd = await openRouterBalance();
      } else {
        return null;
      }
    }
    if (usd === null || usd >= LOW_BALANCE_USD) return null;
    return { kind, usd, bdt: usd * (await report.usdToBdt()) };
  });
