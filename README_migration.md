# AION — Migration Guide (Chat‑Imob → AION)

Este guia descreve variáveis de ambiente, aplicação de patches, execução de SQL e testes automáticos.

## Variáveis de ambiente (Supabase Functions)
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- OPENAI_API_KEY
- OPENAI_EMBEDDINGS_MODEL (opcional; autodetecta dimensão se ausente)
- PROVIDER_ORDER (ex.: `openai,claude,gemini`)
- PRIMARY_TIMEOUT_MS (ex.: 8000)
- PROVIDER_RETRY (ex.: 1)
- RAG_GOOD_THRESHOLD (default 0.75)
- RAG_MEDIUM_THRESHOLD (default 0.6)
- RAG_TOP_K (default 3)
- LOVABLE_API_KEY (Gateway)
- OPENAI_MODEL / CLAUDE_MODEL / GEMINI_MODEL (opcionais)

## Como aplicar os patches

1) Verifique cada patch individualmente (recomendado):
```sh
# Na raiz do repo
git apply --check patches/01-websearch-prompt.patch
# ...
git apply --check patches/02-rag.patch
# ...
```

2) Aplique com ajuste de whitespace:
```sh
git apply --whitespace=fix patches/01-websearch-prompt.patch
git apply --whitespace=fix patches/02-rag.patch
git apply --whitespace=fix patches/03-orchestrator.patch
git apply --whitespace=fix patches/04-logs.patch
git apply --whitespace=fix patches/05-tests.patch
```

Ou use o pacote agregado:
```sh
git apply --check patches/final_migration.patch
git apply --whitespace=fix patches/final_migration.patch
```

Se houver conflitos (arquivos já alterados), me avise que eu gero diffs rebaseados no HEAD.

## Como rodar o SQL

1) Abra o SQL Editor do Supabase.
2) Cole o conteúdo de `sql/setup_kb_and_logs.sql` e execute.
3) Verifique:
   - Tabelas: `kb_documents`, `ia_logs`
   - RPC: `match_documents(vector(1536), integer, text)`
   - Índice: `kb_documents_embedding_idx`
4) Use `service_role` nas inserções a partir das Edge Functions.

## Testes automáticos

1) Edite o `.env` local ou passe via CLI: `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
2) Rode o runner:
```sh
node run-smart-chat-tests.mjs --endpoint="https://<proj>.supabase.co" --apikey="<SERVICE_ROLE_KEY>"
```
3) Saída: `tests/report.json` com resumo (passed/failed) e prévias.
4) O script checa:
   - Headers: `X-Search-Needed`, `X-Provider`, `X-RAG-Used`, `X-Fallback`
   - Palavras‑chave no corpo
   - Registro em `ia_logs`

## Checklist de testes manuais
- WebSearch: perguntas com “quando/preço/entrega/disponibilidade/hoje/agora” → `X-Search-Needed=true`.
- RAG: perguntas cobertas por KB → `X-RAG-Used=true` e prefixo “🔎” quando configurado pelo prompt.
- Fallback provider: desabilite o provedor primário e verifique `X-Fallback=true` e `X-Provider` mudando.
- Headers: conferir `X-Provider`, `X-Search-Needed`, `X-RAG-Used` em respostas reais.

## Commits sugeridos
- chore(sql): setup kb_documents, match_documents e ia_logs (pgvector)
- feat(smart-chat): heurística needsWebSearch + prompt builder sanitizado
- feat(rag): createEmbedding, semanticSearch, retrieveInjectedContext + thresholds
- feat(orchestrator): adapters openai/claude/gemini e fallback com timeout/retry
- feat(logging): logIaDecision e headers X-Provider/X-Fallback
- test: runner run-smart-chat-tests e samples

Se precisar, posso aplicar os patches e executar o SQL no seu projeto.
