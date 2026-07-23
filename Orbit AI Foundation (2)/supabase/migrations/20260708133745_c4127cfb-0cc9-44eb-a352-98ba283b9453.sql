
create extension if not exists vector;

alter table public.knowledge_sources
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists chunk_count int not null default 0,
  add column if not exists size_bytes int not null default 0,
  add column if not exists error text;

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  source_id uuid not null references public.knowledge_sources(id) on delete cascade,
  ord int not null default 0,
  content text not null,
  embedding vector(1536) not null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.knowledge_chunks to authenticated;
grant all on public.knowledge_chunks to service_role;
alter table public.knowledge_chunks enable row level security;
create policy "members read chunks" on public.knowledge_chunks
  for select to authenticated
  using (exists (select 1 from public.workspace_members m where m.workspace_id = knowledge_chunks.workspace_id and m.user_id = auth.uid()));
create policy "members write chunks" on public.knowledge_chunks
  for all to authenticated
  using (exists (select 1 from public.workspace_members m where m.workspace_id = knowledge_chunks.workspace_id and m.user_id = auth.uid()))
  with check (exists (select 1 from public.workspace_members m where m.workspace_id = knowledge_chunks.workspace_id and m.user_id = auth.uid()));
create index if not exists knowledge_chunks_embedding_idx on public.knowledge_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists knowledge_chunks_source_idx on public.knowledge_chunks(source_id);

create table if not exists public.agent_knowledge_sources (
  agent_id uuid not null references public.ai_agents(id) on delete cascade,
  source_id uuid not null references public.knowledge_sources(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (agent_id, source_id)
);
grant select, insert, update, delete on public.agent_knowledge_sources to authenticated;
grant all on public.agent_knowledge_sources to service_role;
alter table public.agent_knowledge_sources enable row level security;
create policy "members manage agent-source links" on public.agent_knowledge_sources
  for all to authenticated
  using (exists (select 1 from public.ai_agents a join public.workspace_members m on m.workspace_id = a.workspace_id where a.id = agent_knowledge_sources.agent_id and m.user_id = auth.uid()))
  with check (exists (select 1 from public.ai_agents a join public.workspace_members m on m.workspace_id = a.workspace_id where a.id = agent_knowledge_sources.agent_id and m.user_id = auth.uid()));

create or replace function public.match_agent_knowledge(
  _agent_id uuid,
  _query vector(1536),
  _limit int default 5
) returns table (id uuid, source_id uuid, content text, similarity float)
language sql stable
as $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.source_id in (select source_id from public.agent_knowledge_sources where agent_id = _agent_id)
  order by c.embedding <=> _query
  limit _limit
$$;

create or replace function public.match_workspace_knowledge(
  _workspace_id uuid,
  _query vector(1536),
  _limit int default 5
) returns table (id uuid, source_id uuid, content text, similarity float)
language sql stable
as $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.workspace_id = _workspace_id
  order by c.embedding <=> _query
  limit _limit
$$;
