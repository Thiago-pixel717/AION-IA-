/// <reference lib="dom" />

import { upsertDocument, semanticSearch } from "../functions/smart-chat/embeddings.ts";

async function main() {
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error("Missing SUPABASE_URL or KEY env vars");
    Deno.exit(1);
  }

  const now = new Date().toISOString();
  const docs = Array.from({ length: 10 }).map((_, i) => ({
    title: `Doc ${i+1} — apartamentos em São Paulo`,
    content: `Exemplo ${i+1}: informações de apartamentos em São Paulo (SP), bairros ${i%2===0? 'Moema':'Santana'}, preço médio e características. Data ${now}.`,
  }));

  for (const d of docs) {
    try {
      const row = await upsertDocument({ title: d.title, content: d.content });
      console.log("Upserted doc:", row?.id || row);
    } catch (e) {
      console.error("Upsert error:", e);
    }
  }

  const hits = await semanticSearch("apartamentos em sp", 3, 0.6);
  console.log("Top 3 hits (>= 0.6):");
  for (const h of hits) {
    console.log({ id: h.id, title: h.title, similarity: h.similarity });
  }
}

if (import.meta.main) {
  main();
}
