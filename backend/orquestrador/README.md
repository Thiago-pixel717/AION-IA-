# AION Orchestrator

Backend orquestrador da IA AION. Implementa a lógica central: BrainEngine, ContextManager, MemoryManager, PipelineEngine, AgentSystem, Services e Router.

## Stack
- Node.js + TypeScript
- Fastify
- Clean Architecture/DDD-inspired
- SOLID e modularidade
- Zod para validações

## Estrutura de pastas
```
/orquestrador
  /src
    /api          -> servidor Fastify, rotas
    /brain        -> BrainEngine
    /context      -> ContextManager
    /memory       -> MemoryManager
    /agents       -> AgentSystem e agentes
    /pipelines    -> PipelineEngine
    /services     -> NLS, WebSearch, Validation, Database
    /router       -> RouterService
    /validators   -> Schemas Zod
    /models       -> Tipos base
    /utils        -> logger, http
```

## Instalação
1. Entre na pasta `orquestrador`
2. Copie o `../.env.example` para `../.env` e ajuste as chaves (o orquestrador lê `backend/.env` como fonte única)
3. Instale e rode:

```bash
npm install
npm run dev
```

Variáveis principais no `.env` (arquivo `backend/.env`):
- `ORCHESTRATOR_PORT` (default 4350)
- `BACKEND_PORT`, `CORS_ORIGIN`, `LOG_LEVEL`
- `AIGATEWAY_URL`, `AIGATEWAY_API_KEY`, `AIGATEWAY_MODEL` (opcional)
- `GEMINI_API_KEY_1..4`, `GEMINI_MODEL_1..4` (funil Gemini)
- `GOOGLE_SEARCH_KEY_1..4`, `GOOGLE_CX_1..4` (Google Custom Search)
- `GROQ_API_KEY`, `GROQ_MODEL` (fallback)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (opcional; usado para RAG local e/ou proxy)
- `RAG_TOPK`, `RAG_THRESHOLD_OK`, `RAG_MEDIUM_THRESHOLD`, `RAG_GOOD_THRESHOLD`

## Endpoints
- `GET /health` -> status simples
- `POST /orchestrate` -> orquestra uma solicitação

### POST /orchestrate
Body:
```json
{
  "sessionId": "abc-123",
  "messages": [
    { "role": "user", "content": "Calcule 10 * (2+3) e pesquise notícias do dólar hoje" }
  ],
  "specialization": "general",
  "metadata": {}
}
```
Resposta (exemplo):
```json
{
  "reply": "...markdown...",
  "reasoning": ["...sinais resumidos..."],
  "activeAgents": ["research","calculation","reasoning","analyst"],
  "logs": [{"ts":"...","level":"info","msg":"intent_classified", "data": {"intent":"research"}}]
}
```

## Integração com o app atual
- Sem alterar o frontend, é possível criar uma função no backend (Supabase) que repasse o payload atual para `POST /orchestrate` e devolva a resposta como Markdown.
- O hook atual `useAionChat` pode continuar chamando sua função; a função, por sua vez, chama este orquestrador.

## Observações
- Cadeias de pensamento internas não são expostas; apenas sinais/resumos.
- Memória longa simples em memória de processo; substitua por DB/vetores quando desejar.
- Agentes: pesquisa, cálculo, raciocínio, planejador, analista e automação (stub).

## Scripts de teste (funis)
- `npx tsx backend/test-gemini-funnel.ts`
- `npx tsx backend/test-google-search-funnel.ts`
