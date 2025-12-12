#!/usr/bin/env node
import 'dotenv/config';

// Simple CLI args parser
function parseArgs(argv) {
  const args = { docs: [] };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.split('=');
      const key = k.replace(/^--/, '');
      if (key === 'doc') {
        const value = v ?? argv[++i];
        if (value) args.docs.push(value);
      } else {
        args[key] = v ?? argv[++i];
      }
    }
  }
  return args;
}

async function ensureFetch() {
  if (typeof fetch !== 'undefined') return fetch;
  const { default: nodeFetch } = await import('node-fetch');
  return nodeFetch;
}

async function createEmbedding({ text, model, openaiKey }) {
  const f = await ensureFetch();
  const res = await f('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openaiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model, input: text }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI embeddings error: ${res.status} ${t}`);
  }
  const data = await res.json();
  return data?.data?.[0]?.embedding;
}

async function insertDocument({ supabaseUrl, serviceRoleKey, table, title, content, embedding }) {
  const f = await ensureFetch();
  const res = await f(`${supabaseUrl}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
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

function parseDoc(str) {
  const idx = str.indexOf('|');
  if (idx === -1) return { title: 'Documento', content: str };
  return { title: str.slice(0, idx).trim(), content: str.slice(idx + 1).trim() };
}

async function main() {
  const args = parseArgs(process.argv);
  const supabaseUrl = args.url || process.env.SUPABASE_URL;
  const serviceRoleKey = args.key || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const table = args.table || 'documents';
  const model = args.model || process.env.OPENAI_EMBEDDINGS_MODEL || 'text-embedding-3-large';
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!supabaseUrl || !serviceRoleKey || !openaiKey) {
    console.error('Missing required: --url, --key and env OPENAI_API_KEY');
    console.error('Example:');
    console.error('  node tools/ingest-sample-docs.mjs --url "$SUPABASE_URL" --key "$SUPABASE_SERVICE_ROLE_KEY" --table documents \\\n  --model text-embedding-3-large --doc "Titulo|Conteudo..."');
    process.exit(1);
  }
  if (!args.docs.length) {
    console.error('Provide at least one --doc "Title|Content"');
    process.exit(1);
  }

  for (const d of args.docs) {
    const { title, content } = parseDoc(d);
    console.log(`Embedding (${model}): ${title}`);
    const emb = await createEmbedding({ text: content, model, openaiKey });
    console.log(`dims=${emb?.length}`);
    const row = await insertDocument({ supabaseUrl, serviceRoleKey, table, title, content, embedding: emb });
    console.log(`Inserted id=${row?.id}`);
  }

  console.log('Done. You can now test semanticSearch/retrieveInjectedContext.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
