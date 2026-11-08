// [ACCOUNTING · Ahasanul] The AI balance card on both Accounting pages. Anyone
// logged in may see it; only platform admins get the Add credit button.

import { createServerFn } from "@tanstack/react-start";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { LOW_BALANCE_USD, type AiBalance } from "./balance";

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
