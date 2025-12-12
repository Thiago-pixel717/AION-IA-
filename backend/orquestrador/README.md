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
2. Copie o `.env.example` para `.env` e ajuste as chaves
3. Instale e rode:

```bash
npm install
npm run dev
```

Variáveis principais no `.env`:
- `ORCHESTRATOR_PORT` (default 4350)
- `AIGATEWAY_URL` e `AIGATEWAY_API_KEY` (opcional; se ausente, usa fallback local)
- `AIGATEWAY_MODEL` (default `google/gemini-2.5-flash`)
- `WEBSEARCH_API_URL` e `WEBSEARCH_API_KEY` (opcional)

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
