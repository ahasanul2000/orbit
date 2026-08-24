-- Switch RAG embeddings from OpenAI text-embedding-3-small (1536-dim) to the
-- local Ollama model nomic-embed-text (768-dim).
--
-- IMPORTANT — READ BEFORE RUNNING:
-- This repo has no local migration history (no supabase/migrations existed
-- before this file) and I have no direct database/psql access to this
-- project, so I could not read the *actual* current source of
-- match_agent_knowledge / match_workspace_knowledge. The function bodies
-- below are a best-effort reconstruction from:
--   - the TS RPC call sites (src/lib/agent-runtime.server.ts,
--     src/routes/api/ai/chat.ts, src/lib/knowledge.functions.ts)
--   - the generated types (src/integrations/supabase/types.ts) for the
--     exact argument names (_agent_id/_workspace_id/_query/_limit) and
--     return shape (content, id, similarity, source_id)
--
-- Before running: open Supabase Dashboard → Database → Functions, compare
-- the existing match_agent_knowledge / match_workspace_knowledge bodies
-- against this file, and adjust table/column names below if they differ.
--
-- This DELETES all existing knowledge_chunks rows (old 1536-dim vectors are
-- meaningless once the embedding model changes — they cannot be reused).
-- After running this, re-index every knowledge source from the app's
-- Knowledge Base page (or call reindexSource for each source id) so chunks
-- get re-embedded with nomic-embed-text at 768 dimensions.

begin;

-- 1. Wipe existing (now-incompatible) embeddings and widen/narrow the column.
delete from public.knowledge_chunks;

alter table public.knowledge_chunks
  alter column embedding type vector(768);

-- 2. Recreate the two match functions against vector(768).
create or replace function public.match_agent_knowledge(
  _agent_id uuid,
  _query text,
  _limit int default 5
)
returns table (
  id uuid,
  source_id uuid,
  content text,
  similarity float
)
language sql
stable
as $$
  select
    kc.id,
    kc.source_id,
    kc.content,
    1 - (kc.embedding <=> (_query::vector(768))) as similarity
  from public.knowledge_chunks kc
  join public.agent_knowledge_sources aks on aks.source_id = kc.source_id
  where aks.agent_id = _agent_id
  order by kc.embedding <=> (_query::vector(768))
  limit _limit;
$$;

create or replace function public.match_workspace_knowledge(
  _workspace_id uuid,
  _query text,
  _limit int default 5
)
returns table (
  id uuid,
  source_id uuid,
  content text,
  similarity float
)
language sql
stable
as $$
  select
    kc.id,
    kc.source_id,
    kc.content,
    1 - (kc.embedding <=> (_query::vector(768))) as similarity
  from public.knowledge_chunks kc
  where kc.workspace_id = _workspace_id
  order by kc.embedding <=> (_query::vector(768))
  limit _limit;
$$;

commit;
