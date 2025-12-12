/// <reference lib="dom" />
/// <reference path="../functions/_types.d.ts" />
import "https://deno.land/std@0.168.0/dotenv/load.ts";
// Deno script: ingest sample documents with OpenAI embeddings into 'documents' table (pgvector)
// Usage:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... OPENAI_API_KEY=... deno run -A supabase/tests/ingest-docs.ts
// Optional:
//   OPENAI_EMBEDDINGS_MODEL (default: text-embedding-3-large)

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const OPENAI_EMBEDDINGS_MODEL = Deno.env.get("OPENAI_EMBEDDINGS_MODEL") || "text-embedding-3-large";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !OPENAI_API_KEY) {
  console.error("Missing required env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY");
  Deno.exit(1);
}

const docs: Array<{ title: string; content: string }> = [
  {
    title: "Financiamento Imobiliário - Conceitos Básicos",
    content:
      "O financiamento imobiliário no Brasil pode usar sistemas SAC e PRICE. No SAC as parcelas são decrescentes; no PRICE, fixas. O uso do FGTS pode reduzir a entrada e o saldo devedor.",
  },
  {
    title: "Custos de Compra - IPTU e Condomínio",
    content:
      "Ao comprar um imóvel, considerar IPTU, condomínio, taxas cartoriais e registros. Custos recorrentes impactam a viabilidade financeira do comprador.",
  },
  {
    title: "Características de Imóveis Urbanos",
    content:
      "Apartamentos com 2-3 quartos, suítes, vagas de garagem e áreas de lazer (piscina, academia, segurança) são comuns em grandes capitais brasileiras.",
  },
];

async function createEmbedding(text: string): Promise<number[]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: OPENAI_EMBEDDINGS_MODEL, input: text }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI embeddings error: ${res.status} ${t}`);
  }
  const data = await res.json();
  return data?.data?.[0]?.embedding;
}

async function insertDocument(title: string, content: string, embedding: number[]) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/documents`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify([{ title, content, embedding }]),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Supabase insert error: ${res.status} ${t}`);
  }
  const j = await res.json();
  return j?.[0];
}

if (import.meta.main) {
  for (const d of docs) {
    console.log(`Embedding: ${d.title}`);
    const emb = await createEmbedding(d.content);
    console.log(`Inserting: ${d.title} (dims=${emb.length})`);
    const row = await insertDocument(d.title, d.content, emb);
    console.log(`Inserted id=${row?.id}`);
  }
  console.log("Done. You can now test smart-chat RAG.");
}
