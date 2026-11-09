// [ADMIN-KNOWLEDGE · Ahasanul] Super Admin → Knowledge base: pick an account and
// see, add, edit or delete its knowledge exactly as the account's own Knowledge
// page does. The account isn't told.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WorkspaceOverride } from "@/lib/orbit-context";
import { cn } from "@/lib/utils";
import { KnowledgePage } from "@/routes/_app.knowledge";

import { listKnowledgeAccounts, type KnowledgeAccount } from "../admin-knowledge.functions";

const ownerLabel = (a: KnowledgeAccount) => a.owner_name || a.owner_email || "No owner";

export function AdminKnowledgeTab() {
  const fetchAccounts = useServerFn(listKnowledgeAccounts);
  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ["admin-knowledge-accounts"],
    queryFn: () => fetchAccounts() as Promise<KnowledgeAccount[]>,
  });
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const account = accounts.find((a) => a.id === accountId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Pick an account to see and change what its AI agents know.
        </p>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full justify-between sm:w-80"
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading accounts…
                </span>
              ) : (
                <span className="truncate">{account ? account.name : "Choose an account"}</span>
              )}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] min-w-80 p-0" align="end">
            <Command>
              <CommandInput placeholder="Search by account, owner or email…" />
              <CommandList>
                <CommandEmpty>No account found.</CommandEmpty>
                <CommandGroup>
                  {accounts.map((a) => (
                    <CommandItem
                      key={a.id}
                      value={`${a.name} ${a.owner_name ?? ""} ${a.owner_email ?? ""} ${a.id}`}
                      onSelect={() => {
                        setAccountId(a.id);
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          a.id === accountId ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate">{a.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{ownerLabel(a)}</p>
                      </div>
                      <span className="ml-2 text-xs text-muted-foreground">{a.sources}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {account ? (
        // keyed, so search results and open dialogs don't carry over to the next account
        <WorkspaceOverride key={account.id} workspace={account}>
          <KnowledgePage className="max-w-none p-0 sm:p-0 lg:p-0" />
        </WorkspaceOverride>
      ) : (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Choose an account to see its knowledge base.
        </Card>
      )}
    </div>
  );
}
