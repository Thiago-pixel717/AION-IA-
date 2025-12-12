# Patch 01 — WebSearch detection + System Prompt builder (AION)

Este patch adiciona:
- Heurística de detecção de necessidade de busca web (keywords, datas, moeda+número, nomes próprios, termos imobiliários), com API:
  - `needsWebSearch(query: string): boolean`
  - `analyzeWebSearch(query: string): { needed: boolean; reasons: string[] }`
- Novo builder de prompt:
  - `buildSystemPrompt(opts: { language: 'pt-BR'; tone: 'profissional'; injectedContext?: string; ragUsed?: boolean }): string`
  - Inclui instrução “🔎 Busquei informações atualizadas...” quando `ragUsed=true`
  - Sanitiza e limita `injectedContext` a 6000 chars.
- Mantém o builder legado para compatibilidade interna do fluxo atual.

Arquivo alvo: `supabase/functions/smart-chat/index.ts`
Arquivo do patch (unified diff): `patches/01-websearch-prompt.patch`

## Como aplicar

No diretório raiz do projeto AION:

```bash
# Git
git apply --whitespace=fix patches/01-websearch-prompt.patch
```

Se preferir, copie manualmente o conteúdo para o arquivo alvo.

## Pontos de entrada no código
- `analyzeWebSearch(query)` e `needsWebSearch(query)` substituem/estendem a detecção atual.
- `buildSystemPrompt(opts)` monta o prompt dinâmico (usa `GLOBAL_SYSTEM_PROMPT` + regras + bloco de contexto).
- `sanitizeInjectedContext` remove padrões de segredo e trunca o contexto para 6000 chars.
- O handler troca a chamada do builder para `buildSystemPromptLegacy(...)` (compat); depois é só migrar gradualmente para o `buildSystemPrompt(opts)`.

## Validação local (cURL)

1) Pergunta conceitual (não deve precisar web)
```bash
curl -sS -X POST "$SUPABASE_URL/functions/v1/smart-chat" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "specialization": "imobiliario",
    "messages": [{"role":"user","content":"Explique o que é o sistema SAC."}]
  }' -D - | head -n 40
```
Verifique headers `X-Search-Needed: false`.

2) Sensível a tempo/preço/entrega (deve precisar web/RAG)
```bash
curl -sS -X POST "$SUPABASE_URL/functions/v1/smart-chat" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "specialization": "imobiliario",
    "messages": [{"role":"user","content":"Quando será entregue o empreendimento X em Curitiba?"}]
  }' -D - | head -n 40
```
Verifique headers `X-Search-Needed: true` e, quando RAG for usado, a resposta iniciando com “🔎”.

3) Injete contexto manualmente (teste builder)
```bash
# Simular injeção (via alteração temporária do código, se desejado) ou observar quando RAG/web retornarem snippets.
```

## Observações
- O patch não altera a UI nem os contratos; apenas lógica de detecção e montagem de prompt.
- Se quiser migrar completamente para o novo builder `buildSystemPrompt(opts)`, é só trocar a chamada no handler.
