# Migration Plan (Detailed) — Chat‑Imob → AION (smart-chat)

Nota: migration/file-map.csv não foi encontrado. Este plano usa o mapeamento padrão do Chat‑Imob; assim que o CSV estiver disponível, atualizaremos os caminhos exatos e o conjunto de patches.

## 1) Mapa 1:1 (origem → destino)
- backend/orchestrator.js → supabase/functions/smart-chat/index.ts
  - Orquestração de provedores, montagem de system prompt dinâmico, fallback e erros.
- backend/orchestrator/providers.js → supabase/functions/smart-chat/index.ts
  - Config/prioridade de provedores, timeouts, retries e adapters.
- backend/lib/embeddings.js → supabase/functions/smart-chat/index.ts
  - `createEmbedding`, `semanticSearch` (via Supabase RPC/pgvector), thresholds.
- backend/clients/openai.js → supabase/functions/smart-chat/index.ts
  - Adapter `callOpenAI`, normalização via gateway (SSE/JSON).
- backend/clients/claude.js → supabase/functions/smart-chat/index.ts
  - Adapter `callClaude`.
- backend/clients/gemini.js (se existir) → supabase/functions/smart-chat/index.ts
  - Adapter `callGemini`.
- backend/server.js → supabase/functions/*
  - Endpoints distribuídos: smart-chat (principal), web-search (busca), chat (simples proxy se aplicável).
- backend/orchestrator/config.js → supabase/functions/smart-chat/index.ts (+ envs)
  - Thresholds, PROVIDER_ORDER, timeouts, retries.
- src/hooks/useIaLogs.js → supabase/functions/smart-chat/index.ts (+ SQL)
  - Telemetria: `ia_logs` (provider, fallback, rag/web, similarity).
- src/data/sample-chats.json → supabase/tests/sample-chats.json
  - Base para smoke tests.
- (se houver) backend/cache/response-cache.* → (opcional) Supabase table `response_cache` (futuro)
- (se houver) metrics/* → `ia_logs` + futura `ia_metrics`

## 2) Justificativas técnicas (por arquivo)
- orchestrator.js → núcleo da inteligência: precisa ser centralizado no Edge Function para reduzir latência e unificar streaming/orquestração.
- providers.js → a orquestração no AION usa gateway + envs; replicar a prioridade, retries e timeouts assegura robustez.
- embeddings.js → RAG local com pgvector no Supabase; reduz custo e aumenta precisão contextual.
- clients/* → adapters mínimos sob o gateway; mantém compatibilidade e possibilidade de troca de modelos por env.
- server.js → endpoints divididos em funções: smart-chat (inteligência), web-search (busca), chat (simples) — compatível com o front AION.
- config.js → convertido para envs (AION) para facilitar calibração sem redeploy.
- useIaLogs.js → envia para `ia_logs`, facilitando tuning de thresholds/ordem e depuração.
- sample-chats.json → smoke tests automatizados garantem regressão mínima durante a migração.

## 3) Lista de alterações atômicas (patches propostos)
- Patch-001 — supabase/functions/smart-chat/index.ts
  - Ajustar `buildSystemPrompt` p/ template imobiliário exato + `injectedContext` (≤ 6000 chars).
  - Testes: pergunta conceitual e sensível a tempo; verificar início com 🔎 quando RAG for usado.
- Patch-002 — supabase/functions/smart-chat/index.ts
  - `needsWebSearch` com heurísticas (quando/preço/entrega/nomes próprios/domínio imobiliário).
  - Testes: frases gatilho; headers `X-Search-Needed` e razão.
- Patch-003 — supabase/functions/smart-chat/index.ts
  - `createEmbedding` + `semanticSearch` (RPC `match_documents`), auto detecção de dimensão (1536/3072).
  - Testes: injetar docs e garantir retorno ≥ RAG_THRESHOLD_OK quando pertinente.
- Patch-004 — supabase/functions/web-search/index.ts
  - Suporte `stream=false` e retorno JSON `{ text }` (fallback do smart-chat).
  - Testes: POST com `stream=false` e verificar JSON.
- Patch-005 — supabase/functions/smart-chat/index.ts
  - Fallback web: se RAG fraco, buscar snippet via `web-search` local; injetar no contexto.
  - Testes: pergunta de preço/entrega c/ RAG fraco; verificar `X-RAG-Used=true` e conteúdo.
- Patch-006 — supabase/functions/smart-chat/index.ts
  - Orquestrador: `PROVIDER_ORDER`, adapters `callOpenAI/Claude/Gemini`, timeout 8s + retry 1×, fallback.
  - Testes: invalidar primário; verificar `X-Provider` e `X-Fallback=true`; `ia_logs.attempt_count>1`.
- Patch-007 — supabase/migrations/*.sql
  - `ia_logs`, `match_documents`, `get_vector_dim`, `documents` (+ índice ivfflat).
  - Testes: executar SQL, checar RPC e inserts em `ia_logs`.
- Patch-008 — supabase/tests/*
  - `ingest-docs.ts` e `smoke-smart-chat.ts` + `sample-chats.json`.
  - Testes: rodar ingest; rodar smoke e validar headers/primeiro chunk.
- Patch-009 — supabase/functions/chat/index.ts (opcional)
  - Tornar proxy do `smart-chat` mantendo payload; ou manter como está.
  - Testes: pergunta simples; latência e compat.
- Patch-010 — (opcional) response cache
  - Tabela `response_cache` + chave por hash(prompt) + expiração.
  - Testes: cache hit/miss.
- Patch-011 — (opcional) métricas
  - Tabela `ia_metrics` para contagens/durações agregadas.
  - Testes: inserts e consultas de agregação.

## 4) Testes mínimos (gerais)
- Sensível a tempo/preço/entrega → `X-Search-Needed=true`, `X-RAG-Used=true` (quando houver RAG ou web), `X-Provider` coerente; fallback quando configurado.
- Conceitual → `X-Search-Needed=false` e resposta direta.
- RAG thresholds: GOOD ≥ 0.75, OK ≥ 0.60; calibrar com `ia_logs`.

---

Este plano será atualizado com os nomes exatos a partir do `migration/file-map.csv` assim que o arquivo estiver disponível.
