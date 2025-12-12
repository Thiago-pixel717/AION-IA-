-- Documents table for RAG with pgvector (default 3072 dims)
-- Adjust dimension if needed; smart-chat autodetects the dimension at runtime.
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  title text,
  content text,
  embedding vector(3072)
);

create index if not exists documents_embedding_idx
  on documents using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

analyze documents;
