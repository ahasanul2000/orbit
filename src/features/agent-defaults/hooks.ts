// [AGENT-DEFAULTS · Ahasanul] The platform's agent defaults, for the
// new-agent form, the channel settings and the admin editor.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getAgentDefaults, saveAgentDefaults } from "./agent-defaults.functions";
import type { AgentDefaults } from "./types";

const KEY = ["agent-defaults"] as const;

export function useAgentDefaults() {
  const fn = useServerFn(getAgentDefaults);
  return useQuery({
    queryKey: KEY,
    queryFn: () => fn() as Promise<AgentDefaults>,
    staleTime: 5 * 60_000,
  });
}

export function useSaveAgentDefaults() {
  const fn = useServerFn(saveAgentDefaults);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (defaults: AgentDefaults) => fn({ data: defaults }) as Promise<AgentDefaults>,
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
  });
}
