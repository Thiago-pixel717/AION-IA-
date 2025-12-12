# Patch 02 — RAG e integração com vetor DB (AION)

Este patch adiciona utilitários de embeddings e busca semântica (RAG) ao smart‑chat:

- `createEmbedding(text: string): Promise<number[]>` — gera embedding (OpenAI por padrão; autodetecta modelo por dimensão via RPC `get_vector_dim`).
- `semanticSearch(query: string, topK = RAG_TOP_K|3): Promise<Array<{id,title,content,similarity}>>` — usa Supabase RPC `match_documents` (pgvector) para retornar topK documentos.
- `retrieveInjectedContext(query: string): Promise<{snippets: string[], ragUsed: boolean, ragSufficient: boolean, scores: number[]}>`
  - Lógica de decisão:
    - maxScore ≥ RAG_GOOD_THRESHOLD (default 0.75) → `ragSufficient=true` (usar topK snippets)
    - RAG_MEDIUM_THRESHOLD (default 0.6) ≤ maxScore < GOOD → `ragUsed=true` e `ragSufficient=false`
    - maxScore < RAG_MEDIUM_THRESHOLD → `ragUsed=false` e fallback para `web-search` (server‑side) e combina snippets

Config (env no Supabase):
- RAG_GOOD_THRESHOLD (default 0.75)
- RAG_MEDIUM_THRESHOLD (default 0.6)
- RAG_TOP_K (default 3)
- OPENAI_API_KEY (obrigatório para embeddings)
- (opcional) OPENAI_EMBEDDINGS_MODEL — se ausente, autodetecta comparando a dimensão do vetor (1536→3‑small; 3072→3‑large)

Arquivo alvo: `supabase/functions/smart-chat/index.ts`
Arquivo do patch (unified diff): `patches/02-rag.patch`

## Como aplicar

```bash
# Aplicar no diretório raiz do repo
git apply --whitespace=fix patches/02-rag.patch
```

## Exemplos de payloads e limites

- `retrieveInjectedContext("Qual o preço médio do m² em São Paulo hoje?")` → quando docs similares existirem, retorna array de snippets (cada um até ~800 chars) e o conjunto final é limitado a 6000 chars na hora de injetar no prompt.

- `semanticSearch("FGTS para compra de apartamento 2 quartos")` → retorna objetos `{ id, title, content, similarity }` (similarity em [0..1]).

## Testes rápidos

- Verifique se a função SQL `match_documents` está criada e a tabela `documents|kb_documents` possui coluna `embedding vector(...)`.
- Com `OPENAI_API_KEY` configurado, rode uma query sensível a tempo/preço/entrega — deve acionar RAG e/ou fallback web conforme thresholds.
- Para ingestão de documentos de teste, use o utilitário em `tools/ingest-sample-docs.mjs` (abaixo).

## Utilitário de ingestão local

Criei `tools/ingest-sample-docs.mjs` que insere documentos em `kb_documents` (ou `documents`) com embeddings gerados para testes locais.

```bash
node tools/ingest-sample-docs.mjs --url "$SUPABASE_URL" --key "$SUPABASE_SERVICE_ROLE_KEY" \
  --table documents --model text-embedding-3-large \
  --doc "Financiamento Imobiliário|O sistema SAC tem parcelas decrescentes..." \
  --doc "Custos de Compra|Considerar IPTU, condomínio, taxas cartoriais..."
```

> Observação: ajuste o `--table` para `documents` (migration padrão) ou `kb_documents` se você já possui essa tabela.
