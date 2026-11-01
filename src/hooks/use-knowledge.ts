import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  createSource,
  deleteSource,
  getAgentSources,
  listSources,
  reindexSource,
  searchKnowledge,
  setAgentSources,
  updateSourceContent,
} from "@/lib/knowledge.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export type KnowledgeSource = {
  id: string;
  workspace_id: string;
  title: string;
  kind: string;
  url: string | null;
  content: string | null;
  status: string;
  chunk_count: number;
  size_bytes: number;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export function useKnowledgeSources() {
  const ws = useWorkspaceId();
  const fn = useServerFn(listSources);
  return useQuery<KnowledgeSource[]>({
    queryKey: ["knowledge", ws],
    queryFn: () => fn({ data: { workspaceId: ws! } }) as Promise<KnowledgeSource[]>,
    enabled: !!ws,
    refetchInterval: (q) => {
      const rows = (q.state.data ?? []) as KnowledgeSource[];
      return rows.some((r) => r.status === "indexing" || r.status === "pending") ? 2500 : false;
    },
  });
}

export function useCreateSource() {
  const ws = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(createSource);
  return useMutation({
    mutationFn: (p: { title: string; kind: "text" | "website" | "faq" | "document"; url?: string | null; content?: string | null }) =>
      fn({ data: { workspaceId: ws!, ...p } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["knowledge", ws] });
      // [KNOWLEDGE-UPLOAD · Ahasanul] A new source is linked to the agents; show it ticked.
      qc.invalidateQueries({ queryKey: ["agent-sources"] });
    },
  });
}

export function useDeleteSource() {
  const ws = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(deleteSource);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["knowledge", ws] }),
  });
}

export function useReindexSource() {
  const ws = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(reindexSource);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["knowledge", ws] }),
  });
}

export function useUpdateSource() {
  const ws = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(updateSourceContent);
  return useMutation({
    // [KNOWLEDGE-TABLE · Ahasanul] url; onSettled so a failed re-index shows its error in the list.
    mutationFn: (p: { id: string; title?: string; url?: string; content?: string }) => fn({ data: p }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["knowledge", ws] }),
  });
}

export function useKnowledgeSearch() {
  const ws = useWorkspaceId();
  const fn = useServerFn(searchKnowledge);
  return useMutation({
    mutationFn: (query: string) => fn({ data: { workspaceId: ws!, query } }) as Promise<Array<{ id: string; source_id: string; content: string; similarity: number }>>,
  });
}

export function useAgentSources(agentId: string | null) {
  const fn = useServerFn(getAgentSources);
  return useQuery({
    queryKey: ["agent-sources", agentId],
    queryFn: () => fn({ data: { agentId: agentId! } }) as Promise<string[]>,
    enabled: !!agentId,
  });
}

export function useSetAgentSources() {
  const qc = useQueryClient();
  const fn = useServerFn(setAgentSources);
  return useMutation({
    mutationFn: (p: { agentId: string; sourceIds: string[] }) => fn({ data: p }),
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ["agent-sources", v.agentId] }),
  });
}
