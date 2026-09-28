import { Facebook, Instagram, Loader2, Plug, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { useDisconnectPostAccount, usePostAccounts, useStartPostingConnect } from "../hooks";

/** Which Facebook Pages posts go to, and the button to connect more. */
export function AccountsBar() {
  const { data: accounts = [], isLoading } = usePostAccounts();
  const connect = useStartPostingConnect();
  const disconnect = useDisconnectPostAccount();

  async function startConnect() {
    try {
      const { url } = await connect.mutateAsync();
      window.location.href = url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't start the Facebook connection");
    }
  }

  if (isLoading) return null;

  if (accounts.length === 0) {
    return (
      <Button size="sm" className="gap-1.5" onClick={startConnect} disabled={connect.isPending}>
        {connect.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plug className="h-4 w-4" />
        )}
        Connect Facebook Page
      </Button>
    );
  }

  const first = accounts[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" className="max-w-[260px] gap-1.5">
          <Facebook className="h-4 w-4 shrink-0 text-[#1877F2]" />
          <span className="truncate">
            {accounts.length === 1
              ? (first.page_name ?? "Facebook Page")
              : `${accounts.length} Pages connected`}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Posting to</DropdownMenuLabel>
        {accounts.map((a) => (
          <div key={a.id} className="flex items-center gap-2 px-2 py-1.5 text-sm">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 truncate">
                <Facebook className="h-3.5 w-3.5 shrink-0 text-[#1877F2]" />{" "}
                {a.page_name ?? a.page_id}
              </div>
              <div className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                <Instagram className="h-3.5 w-3.5 shrink-0" />
                {a.ig_username ? `@${a.ig_username}` : "No Instagram linked"}
              </div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label={`Remove ${a.page_name ?? "Page"}`}
              disabled={disconnect.isPending}
              onClick={async () => {
                if (
                  !window.confirm(
                    `Stop posting to ${a.page_name ?? "this Page"}? Scheduled posts for it will fail.`,
                  )
                )
                  return;
                try {
                  await disconnect.mutateAsync(a.id);
                  toast.success("Page removed");
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Couldn't remove the Page");
                }
              }}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={startConnect} disabled={connect.isPending}>
          <Plug className="mr-2 h-4 w-4" /> Connect or refresh Pages
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
