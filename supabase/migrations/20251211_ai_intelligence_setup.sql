-- AI Intelligence setup: logs and RAG similarity function
-- Note: Requires pgvector extension and a documents table with an 'embedding' vector column.
-- Adjust the table/column names in the function if your schema differs.

-- Enable pgvector
create extension if not exists vector;

-- Telemetry table for IA decisions
create table if not exists ia_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  specialization text,
  provider text,
  rag_used boolean,
  web_search_used boolean,
  search_needed boolean,
  similarity_best float8,
  attempt_count int
);

-- Similarity search RPC over a 'documents' table.
-- Expected minimal schema:
--   create table documents (
--     id uuid primary key default gen_random_uuid(),
--     title text,
--     content text,
--     embedding vector(3072) -- dimension must match your embeddings model
--   );

create or replace function match_documents(
  query_embedding vector,
  match_count int default 3,
  similarity_threshold float8 default 0.6
) returns table (
  id uuid,
  title text,
  content text,
  similarity float8
) language sql stable as $$
  select d.id, d.title, d.content,
         1 - (d.embedding <=> query_embedding) as similarity
  from documents d
  where 1 - (d.embedding <=> query_embedding) >= similarity_threshold
  order by d.embedding <=> query_embedding
  limit match_count
$$;

-- Helper: get vector dimension for a given table/column
create or replace function get_vector_dim(tbl text, col text)
returns int language plpgsql stable as $$
declare
  ft text;
  dim int;
begin
  select format_type(a.atttypid, a.atttypmod)
    into ft
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where c.relname = tbl
    and a.attname = col
    and a.attnum > 0
    and not a.attisdropped
  limit 1;

  if ft is null then
    return null;
  end if;

  -- ft example: 'vector(3072)'
  select (regexp_matches(ft, '^vector\((\d+)\)$'))[1]::int into dim;
  return dim;
end;
$$;
