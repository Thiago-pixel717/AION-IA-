import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function huggingfaceEmbedding(text: string): Promise<number[] | null> {
  const HF_API_KEY = Deno.env.get("HUGGINGFACE_API_KEY");
  if (!HF_API_KEY) return null;
  const model = Deno.env.get("HF_EMBEDDINGS_MODEL") || "sentence-transformers/all-MiniLM-L6-v2";
  const res = await fetch(`https://api-inference.huggingface.co/pipeline/feature-extraction/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${HF_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const emb = Array.isArray(data?.[0]) ? data[0] : data;
  if (!Array.isArray(emb) || !emb.length) return null;
  return emb as number[];
}

async function openaiEmbedding(text: string): Promise<number[] | null> {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) return null;
  const model = Deno.env.get("OPENAI_EMBEDDINGS_MODEL") || "text-embedding-3-small";
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: text }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.data?.[0]?.embedding || null;
}

export async function createEmbedding(text: string, preferred: "huggingface" | "openai" = "huggingface"): Promise<number[] | null> {
  const t = (text || "").trim().slice(0, 8000);
  if (!t) return null;
  if (preferred === "huggingface") {
    const hf = await huggingfaceEmbedding(t);
    if (hf) return hf;
    const oa = await openaiEmbedding(t);
    return oa;
  } else {
    const oa = await openaiEmbedding(t);
    if (oa) return oa;
    const hf = await huggingfaceEmbedding(t);
    return hf;
  }
}

export async function upsertDocument(args: { id?: string; title?: string; content: string; embedding?: number[] }) {
  const { id, title = "", content } = args;
  let embedding: number[] | null | undefined = args.embedding;
  if (!embedding) {
    const generated = await createEmbedding(content);
    embedding = generated || undefined;
  }
  if (!embedding) throw new Error("Embedding generation failed");
  const row: Record<string, any> = { title, content, embedding: embedding as number[] };
  if (id) row.id = id;
  const { data, error } = await supabase.from("documents").upsert(row).select("id,title,content").single();
  if (error) throw error;
  return data;
}

export type RagDoc = { id?: string; title?: string; content?: string; similarity?: number };

export async function semanticSearch(query: string, topK = 3, similarity_threshold?: number): Promise<RagDoc[]> {
  const embedding = await createEmbedding(query);
  if (!embedding) return [];
  const params: Record<string, any> = {
    query_embedding: embedding,
    match_count: topK,
  };
  if (typeof similarity_threshold === "number") params.similarity_threshold = similarity_threshold;
  const fn = Deno.env.get("RAG_MATCH_FN") || "match_documents";
  const { data, error } = await supabase.rpc(fn, { ...params, query_text: query });
  if (error || !data) return [];
  return (data as any[]).map((d) => ({ id: d.id ?? d.doc_id, title: d.title ?? d.metadata?.title ?? "", content: d.content ?? d.text ?? d.chunk ?? "", similarity: d.similarity ?? d.score ?? d.distance ?? 0 }));
}
