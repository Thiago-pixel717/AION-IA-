async function huggingfaceEmbedding(text: string): Promise<number[] | null> {
  const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
  if (!HF_API_KEY) return null;
  const model = process.env.HF_EMBEDDINGS_MODEL || 'sentence-transformers/all-MiniLM-L6-v2';
  const res = await fetch(`https://api-inference.huggingface.co/pipeline/feature-extraction/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const emb = Array.isArray(data?.[0]) ? data[0] : data;
  if (!Array.isArray(emb) || !emb.length) return null;
  return emb as number[];
}

async function openaiEmbedding(text: string): Promise<number[] | null> {
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
  if (!OPENAI_API_KEY) return null;
  const model = process.env.OPENAI_EMBEDDINGS_MODEL || 'text-embedding-3-small';
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: text }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.data?.[0]?.embedding || null;
}

export async function createEmbedding(text: string, preferred: 'huggingface' | 'openai' = 'huggingface'): Promise<number[] | null> {
  const t = (text || '').trim().slice(0, 8000);
  if (!t) return null;
  if (preferred === 'huggingface') {
    const hf = await huggingfaceEmbedding(t); if (hf) return hf; return await openaiEmbedding(t);
  } else {
    const oa = await openaiEmbedding(t); if (oa) return oa; return await huggingfaceEmbedding(t);
  }
}

async function callSupabaseRPC(fn: string, payload: any): Promise<any[] | null> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) return null;
  return await res.json();
}

export type RagDoc = { id?: string; title?: string; content?: string; similarity?: number };

export async function semanticSearch(query: string, topK = 3, similarity_threshold?: number): Promise<RagDoc[]> {
  const embedding = await createEmbedding(query);
  if (!embedding) return [];
  const fn = process.env.RAG_MATCH_FN || 'match_documents';
  const body: any = { query_embedding: embedding, match_count: topK, query_text: query };
  if (typeof similarity_threshold === 'number') body.similarity_threshold = similarity_threshold;
  const data = await callSupabaseRPC(fn, body);
  if (!data) return [];
  return (data as any[]).map((d) => ({ id: d.id ?? d.doc_id, title: d.title ?? d.metadata?.title ?? '', content: d.content ?? d.text ?? d.chunk ?? '', similarity: d.similarity ?? d.score ?? d.distance ?? 0 }));
}

export async function upsertDocument(args: { id?: string; title?: string; content: string; embedding?: number[] }) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('supabase env missing');
  let embedding: number[] | null | undefined = args.embedding;
  if (!embedding) embedding = await createEmbedding(args.content);
  if (!embedding) throw new Error('embedding failed');
  const row: Record<string, any> = { title: args.title || '', content: args.content, embedding };
  if (args.id) row.id = args.id;
  const res = await fetch(`${url}/rest/v1/documents`, {
    method: 'POST',
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json', 'Prefer': 'return=representation' },
    body: JSON.stringify(row)
  });
  if (!res.ok) throw new Error(`supabase insert failed: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data[0] : data;
}
