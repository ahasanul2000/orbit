// [HUMAN-TOUCH · Ahasanul] An agent's human-touch switches.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import { getHumanTouchSettings, saveHumanTouchSettings } from "./human-touch.functions";
import type { HumanTouch } from "./types";

const key = (agentId: string) => ["human-touch", agentId] as const;

export function useHumanTouch(agentId: string) {
  const fn = useServerFn(getHumanTouchSettings);
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: key(agentId),
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId: workspaceId!, agentId } }) as Promise<HumanTouch>,
  });
}

export function useSaveHumanTouch(agentId: string) {
  const fn = useServerFn(saveHumanTouchSettings);
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: HumanTouch) =>
      fn({ data: { workspaceId: workspaceId!, agentId, settings } }) as Promise<HumanTouch>,
    onMutate: (settings) => qc.setQueryData(key(agentId), settings),
    onSuccess: (saved) => qc.setQueryData(key(agentId), saved),
    onError: () => qc.invalidateQueries({ queryKey: key(agentId) }),
  });
}
