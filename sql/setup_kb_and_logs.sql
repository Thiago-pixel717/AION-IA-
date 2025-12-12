-- Setup SQL for AION intelligence logging and (optional) KB primitives
-- Run this in your Supabase/Postgres project via SQL Editor.

-- Enable pgvector if not already enabled (safe to re-run)
create extension if not exists vector;
-- Enable pgcrypto for gen_random_uuid()
create extension if not exists pgcrypto;

-- IA logs table (decision telemetry)
create table if not exists ia_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  question_preview text,
  provider text,
  providers_tried text[],
  rag_used boolean,
  rag_sufficient boolean,
  websearch_needed boolean,
  websearch_used boolean,
  scores numeric[],
  latency_ms int
);

-- Knowledge Base table (1536 dims by default, e.g., text-embedding-3-small)
create table if not exists kb_documents (
  id uuid primary key default gen_random_uuid(),
  title text,
  content text,
  embedding vector(1536)
);

-- IVFFLAT index for ANN search (tune lists as needed)
create index if not exists kb_documents_embedding_idx
  on kb_documents using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);
analyze kb_documents;

-- RPC function: match_documents
-- Usage (via PostgREST):
--   rpc(match_documents, { query_embedding: [...], match_count: 3, query_text: 'optional raw query' })
-- Notes: query_text is optional (kept for API compatibility)
create or replace function match_documents(
  query_embedding vector(1536),
  match_count int,
  query_text text default null
)
returns table (
  id uuid,
  title text,
  content text,
  similarity double precision
)
language sql
stable
as $$
  select
    d.id,
    d.title,
    d.content,
    1 - (d.embedding <=> query_embedding) as similarity
  from kb_documents d
  where d.embedding is not null
  order by d.embedding <=> query_embedding
  limit greatest(1, coalesce(match_count, 3));
$$;

-- Grants & RLS (recommendation): use service_role key for inserts
grant usage on schema public to anon, authenticated;

-- Read access for clients to KB and RPC
grant select on table kb_documents to anon, authenticated;
grant execute on function match_documents(vector(1536), integer, text) to anon, authenticated;

-- Logs: allow authenticated reads; insert via service role only
grant select on table ia_logs to authenticated;
grant insert on table ia_logs to service_role;

-- (Optional) Enable RLS and add simple policies
alter table if exists kb_documents enable row level security;
alter table if exists ia_logs enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'kb_documents' and policyname = 'kb_select_anon_auth'
  ) then
    create policy kb_select_anon_auth on kb_documents for select to anon, authenticated using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'kb_documents' and policyname = 'kb_insert_service_role'
  ) then
    create policy kb_insert_service_role on kb_documents for insert to service_role with check (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'ia_logs' and policyname = 'ia_logs_select_auth'
  ) then
    create policy ia_logs_select_auth on ia_logs for select to authenticated using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'ia_logs' and policyname = 'ia_logs_insert_service_role'
  ) then
    create policy ia_logs_insert_service_role on ia_logs for insert to service_role with check (true);
  end if;
end $$;

-- IMPORTANT: For inserts into kb_documents (embeddings) and ia_logs from Edge Functions,
-- use the Supabase service_role key in the Authorization header to bypass end-user RLS.
