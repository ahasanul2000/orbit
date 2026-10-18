-- [KNOWLEDGE-BASE] Fix missing knowledge_chunks table and provide safe RPC functions
-- Additive only: Creates knowledge_chunks if not exists, along with performance indexes.
-- Replaces match_agent_knowledge and match_workspace_knowledge with safe functions that do not depend on pgvector.

CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES public.knowledge_sources(id) ON DELETE CASCADE,
  ord integer NOT NULL DEFAULT 0,
  content text NOT NULL,
  embedding text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_workspace_id ON public.knowledge_chunks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_source_id ON public.knowledge_chunks(source_id);

-- Safe fallback RPC functions (safe against missing pgvector extension)
CREATE OR REPLACE FUNCTION public.match_agent_knowledge(
  _agent_id uuid,
  _query text,
  _limit int DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  source_id uuid,
  content text,
  similarity float
)
LANGUAGE sql STABLE AS $$
  SELECT
    kc.id,
    kc.source_id,
    kc.content,
    CASE 
      WHEN _query IS NOT NULL AND _query != '' AND kc.content ILIKE '%' || _query || '%' THEN 0.95
      ELSE 0.5
    END::float AS similarity
  FROM public.knowledge_chunks kc
  JOIN public.agent_knowledge_sources aks ON aks.source_id = kc.source_id
  WHERE aks.agent_id = _agent_id
  ORDER BY similarity DESC, kc.created_at DESC
  LIMIT _limit;
$$;

CREATE OR REPLACE FUNCTION public.match_workspace_knowledge(
  _workspace_id uuid,
  _query text,
  _limit int DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  source_id uuid,
  content text,
  similarity float
)
LANGUAGE sql STABLE AS $$
  SELECT
    kc.id,
    kc.source_id,
    kc.content,
    CASE 
      WHEN _query IS NOT NULL AND _query != '' AND kc.content ILIKE '%' || _query || '%' THEN 0.95
      ELSE 0.5
    END::float AS similarity
  FROM public.knowledge_chunks kc
  WHERE kc.workspace_id = _workspace_id
  ORDER BY similarity DESC, kc.created_at DESC
  LIMIT _limit;
$$;
