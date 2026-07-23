import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  getWorkspaceBranding,
  updateWorkspaceBranding,
} from "@/lib/workspace-branding.functions";

export function useWorkspaceBranding(workspaceId: string | null) {
  const fn = useServerFn(getWorkspaceBranding);
  return useQuery({
    queryKey: ["workspace-branding", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useUpdateWorkspaceBranding() {
  const qc = useQueryClient();
  const fn = useServerFn(updateWorkspaceBranding);
  return useMutation({
    mutationFn: (input: {
      workspaceId: string;
      company_legal_name?: string;
      mailing_address_line1?: string;
      mailing_address_line2?: string;
      mailing_city?: string;
      mailing_state?: string;
      mailing_postal_code?: string;
      mailing_country?: string;
    }) => fn({ data: input as never }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["workspace-branding", v.workspaceId] });
      toast.success("Sender address saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
