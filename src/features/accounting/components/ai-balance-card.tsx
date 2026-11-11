// [ACCOUNTING · Ahasanul] What is left to spend on AI, on the admin Accounting
// page, in dollars. Red under $2, with Add credit.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ExternalLink, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { ADD_CREDIT_URL, type AiBalance } from "../balance";
import { getAiBalance } from "../balance.functions";

export function AiBalanceCard({ className = "" }: { className?: string }) {
  const fetchBalance = useServerFn(getAiBalance);
  const { data } = useQuery({
    queryKey: ["ai-balance"],
    queryFn: () => fetchBalance() as Promise<AiBalance | null>,
    refetchInterval: 15 * 60 * 1000,
  });
  if (!data) return null;

  const amount = `$${data.usd.toFixed(2)}`;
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
        <p className="font-semibold">Balance low — add your token</p>
        <p>{amount}</p>
      </div>
      <Button asChild size="sm" variant="destructive" className="h-8 gap-1.5 text-xs">
        <a href={ADD_CREDIT_URL} target="_blank" rel="noreferrer">
          Add credit <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </Button>
    </Card>
  );
}
