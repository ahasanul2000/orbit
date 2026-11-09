// [ACCOUNTING · Ahasanul] What is left to spend on AI, always shown on the
// Accounting pages. Red under $2, with Add credit for platform admins.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ExternalLink, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { ADD_CREDIT_URL, type AiBalance } from "../balance";
import { getAiBalance } from "../balance.functions";

const usd = (n: number) => `$${n.toFixed(2)}`;
const bdt = (n: number) =>
  `৳${new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(n)}`;

export function AiBalanceCard({ className = "" }: { className?: string }) {
  const fetchBalance = useServerFn(getAiBalance);
  const { data } = useQuery({
    queryKey: ["ai-balance"],
    queryFn: () => fetchBalance() as Promise<AiBalance | null>,
    refetchInterval: 15 * 60 * 1000,
  });
  if (!data) return null;

  const amount = `${usd(data.usd)} · ${bdt(data.bdt)}`;
  if (!data.low) {
    return (
      <Card
        className={`inline-flex items-center gap-2 border-success/30 bg-success/10 px-4 py-2.5 text-sm ${className}`}
      >
        <Wallet className="h-4 w-4 text-success" />
        <span className="text-muted-foreground">AI balance</span>
        <span className="font-semibold">{amount}</span>
      </Card>
    );
  }
  return (
    <Card
      role="alert"
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-destructive/50 bg-destructive/5 px-4 py-3 text-sm text-destructive ${className}`}
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {data.canAddCredit
            ? "Balance low — add your token"
            : "AI balance low — please contact admin"}
        </p>
        <p>{amount}</p>
      </div>
      {data.canAddCredit && (
        <Button asChild size="sm" variant="destructive" className="h-8 gap-1.5 text-xs">
          <a href={ADD_CREDIT_URL} target="_blank" rel="noreferrer">
            Add credit <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Button>
      )}
    </Card>
  );
}
