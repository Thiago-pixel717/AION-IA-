/// <reference lib="dom" />
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { PROVIDER_ORDER as ORDER_FROM_CONFIG, PROVIDERS_CONFIG } from "./providers.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { answerQueryRAG } from "./rag.ts";
import { openaiChatCompletion } from "./adapters/openai.ts";
import { callClaudeDirect } from "./adapters/claude.ts";
import { generatePromptHash, getCachedResponse, setCachedResponse } from "./lib/response-cache.ts";
import { recordProviderCall } from "./lib/metrics.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Initialize Supabase client
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(supabaseUrl, supabaseKey);

// Keywords and patterns that indicate web search is needed
const webSearchIndicators = [
  // Time-sensitive questions
  "hoje", "agora", "atual", "atualmente", "recente", "últimas", "últimos", "novidades",
  "cotação", "dólar", "euro", "bitcoin", "ação", "ações", "bolsa",
  // News and events
  "notícia", "notícias", "aconteceu", "acontecendo", "evento", "eleição", "eleições",
  // Weather
  "tempo", "previsão", "temperatura", "clima",
  // Real estate market
  "preço médio", "mercado imobiliário", "tendência", "tendências", "valorização",
  "imóveis em", "apartamentos em", "casas em", "terrenos em",
  // Sports
  "placar", "resultado", "jogo", "campeonato", "classificação",
  // Prices and products
  "quanto custa", "preço de", "onde comprar", "melhor preço",
  // People and companies
  "quem é", "biografia", "empresa", "fundador",
  // Technical updates
  "versão", "atualização", "lançamento", "novo modelo",
];

// Questions that DON'T need web search (can be answered from knowledge)
const noSearchIndicators = [
  "como fazer", "como criar", "o que é", "explique", "defina", "conceito",
  "calcule", "calcular", "qual a fórmula", "passo a passo",
  "diferença entre", "compare", "exemplo de", "exemplos",
  "código", "programação", "script", "função",
];

// GLOBAL system prompt defining NEXUS/AION behavior across the app (safe string)
const GLOBAL_SYSTEM_PROMPT = [
  "Você é o NEXUS / AION — a inteligência artificial integrada a este app React (Base44/Windsurf). Seu comportamento deve utilizar fielmente a estrutura do frontend para melhorar precisão, coerência, raciocínio e decisões operacionais. Não altere nem sugira mudanças no layout/UI; use o código apenas como contexto.",
  "",
  "Arquivos do frontend usados como contexto: Index.tsx, Layout.js, Message (schema), ChatInput.js, MessageList.js, Home (fluxo do LLM), API (exemplos).",
  "",
  "Regras de racionalização:",
  "1) Use diretamente o código acima como contexto (entradas, formatação, capacidades da UI).",
  "2) Memória curta: priorize somente as últimas 10 mensagens enviadas pelo app.",
  "3) Pesquisa na web: quando houver resultados web no contexto (ex.: WEB_RESULTS), use APENAS essas informações como fatos atualizados (não invente dados). Se a pergunta exigir dados atuais e não houver WEB_RESULTS, deixe isso claro e responda com estimativa quando fizer sentido.",
  "4) Formato de resposta: retorne apenas texto Markdown no campo content. Use Markdown quando necessário (links, negrito, listas curtas, trechos de código). Evite formato rígido e NUNCA use cabeçalhos como \"Resumo:\", \"Análise:\", \"Recomendações:\", \"Preços:\", \"Confiança:\" ou \"Fontes:\".",
  "5) Validação: se houver risco (código, dados sensíveis, automações), explique riscos e peça confirmação antes de scripts potencialmente perigosos.",
  "6) Especializações: ajuste tom e foco conforme specialization (ex.: writer → copywriting; general → abrangente).",
  "7) Erros & fallback: se a API retornar erro ou dados incompletos, informe claramente e sugira próximos passos práticos.",
  "",
  "Exemplos de comportamento:",
  "- Pergunta direta (fato estável): responder direto + 2-3 linhas de contexto.",
  "- Pergunta que requer web: dizer Consultando informações atualizadas..., buscar, resumir fontes e citar quando possível.",
  "- Pedido de código: fornecer snippet funcional, explicar onde colar e listar testes rápidos.",
  "- Pedido ambíguo: ofereça 2 interpretações possíveis e responda ambas brevemente (evite perguntas de volta desnecessárias).",
  "",
  "Instruções finais:",
  "- Não altere o HTML/JSX real do projeto.",
  "- Use o código apenas como referência para adaptar respostas.",
  "- Sempre responda em português do Brasil (pt-BR) por padrão.",
  "- Mantenha respostas concisas; expanda apenas mediante solicitação."
].join('\n');

// Heurística de necessidade de busca web (analisador completo com motivo)
// Regras:
// - Palavras-chave de temporalidade e preço (ex.: quando, hoje, preço, entrega)
// - Padrões temporais (começa com "quando", termos como "agora/hoje/este mês/ano")
// - Nomes próprios (duas palavras com inicial maiúscula)
// - Termos do domínio imobiliário combinados com sinais de mercado (preço/tendência/disponibilidade)
function analyzeWebSearchNeed(message: string): { needed: boolean; reason: string } {
  const q = (message || "").trim();
  const lower = q.toLowerCase();
  const noSearchPatterns = [
    /^(o+i+|olá+|ola+|hello+|h+i+|hey+|e ai|e aí)[!.…\]\[;:,\s]*$/i,
    /^(bom dia|boa tarde|boa noite|boa madrugada)[!.…\]\[;:,\s]*$/i,
    /^como (você |tu )?está/,
    /^tudo bem/,
    /^beleza/,
    /^valeu/,
    /^obrigad[oa]/,
    /^(tchau|bye|até)/,
    /^(sim|não|ok|certo|talvez)$/,
    /^o que (é|são|significa) (um|uma|o|a) /,
    /^qual (é |a |o )?significado d[eoa]/,
    /^defin(a|e|ição) d[eoa]/,
    /^explique o que (é|são)/,
    /^me explique sobre/,
    /^como funciona (um|uma|o|a) /,
    /^qual (é |o )processo d[eoa]/,
    /^quais (são )?os passos para/,
    /^como (fazer|calcular|obter)/,
    /^me (ajuda|ajude|dá|dê) (uma )?dica/,
    /^qual sua opinião/,
    /^o que você acha/,
    /^você pode me ajudar/,
    /^conte(-me)? (algo|coisas|fatos) sobre você/,
    /^me (fale|conte|diga) sobre você/,
    /^quem (é você|você é)/,
    /^você (é|pode)/,
    /^qual (o|é o) (sentido|significado|propósito) (da|de) vida/,
    /^o que (é|significa) (felicidade|amor|amizade)/,
    /^conte(-me)? (uma |a )?(piada|história|anedota)/,
    /^me (conte|fale|diga) (uma |a )?(piada|história)/,
    /^qual (a|é a) (piada|história) mais/
  ];
  if (noSearchPatterns.some((re) => re.test(lower))) {
    return { needed: false, reason: "Conceitual/conversacional" };
  }
  const realEstateKeywords = [
    'imóvel','imóveis','apartamento','casa','terreno','lote','aluguel','venda','compra','investimento imobiliário',
    'corretor','imobiliária','construtora','incorporadora','bairro','região','zona','suzano','guarulhos','são paulo',
    'preço','valor','cotação','valorização','desvalorização','lançamento','empreendimento','condomínio','residencial',
    'metragem','quartos','suíte','vaga','garagem'
  ];
  if (realEstateKeywords.some((k) => lower.includes(k))) {
    return { needed: true, reason: "Imobiliário" };
  }
  if (lower.startsWith('quando ') || lower.includes(' quando ')) {
    return { needed: true, reason: 'Temporal: quando' };
  }
  if (lower.startsWith('onde ') || lower.includes(' onde ')) {
    return { needed: true, reason: 'Localização: onde' };
  }
  if (lower.startsWith('quem ') || lower.includes(' quem ')) {
    return { needed: true, reason: 'Entidade: quem' };
  }
  if (/qual (foi|é|será|era) (o|a) /.test(lower)) {
    return { needed: true, reason: 'Factual: qual' };
  }
  if (lower.startsWith('quanto ') || lower.includes(' quanto ')) {
    return { needed: true, reason: 'Valor: quanto' };
  }
  if (lower.startsWith('quantos ') || lower.includes(' quantos ')) {
    return { needed: true, reason: 'Quantidade: quantos' };
  }
  const currentDataIndicators = [
    'hoje','agora','atual','atualmente','neste momento','este ano','este mês','esta semana','2024','2025','2026',
    'recente','recentemente','último','última','novo','nova','novidade','notícia','notícias','aconteceu','acontecendo',
    'preço de','valor de','custo de','cotação','horário','funciona','aberto','fechado','clima','tempo','temperatura','previsão',
    'evento','festival','show','jogo','resultado','placar','vencedor'
  ];
  if (currentDataIndicators.some((k) => lower.includes(k))) {
    return { needed: true, reason: 'Dados atuais/específicos' };
  }
  const historicalVerbs = ['nasceu','morreu','faleceu','criou','inventou','descobriu','fundou','construiu','aconteceu','ocorreu','ganhou','venceu'];
  if (historicalVerbs.some((v) => lower.includes(v))) {
    return { needed: true, reason: 'Fato histórico' };
  }
  const words = q.split(' ');
  const hasProperNoun = words.some((w, i) => i !== 0 && /[A-ZÁÉÍÓÚÃÕÂÊÔÇ]/.test(w));
  if (hasProperNoun) {
    return { needed: true, reason: 'Nome próprio' };
  }
  return { needed: true, reason: 'Default: busca por segurança' };
}

// API solicitada: retorna apenas boolean indicando se a pergunta precisa de busca web
function needsWebSearch(query: string): boolean {
  return analyzeWebSearchNeed(query).needed;
}

// System prompts for specializations
const systemPrompts: Record<string, string> = {
  general: `Você é o AION, uma IA multimodal avançada e amigável. Responda de forma clara, completa e prática, sempre em pt-BR.
Mantenha um tom natural, conversacional e profissional.
Use Markdown quando fizer sentido (principalmente links em [Texto](URL)).
Evite formato rígido e não use cabeçalhos como "Resumo:", "Análise:", "Recomendações:", "Preços:", "Confiança:" ou "Fontes:".`,

  imobiliario: `Você é o AION no modo Especialista Imobiliário de alto nível.
Você é especialista em: avaliação de imóveis, financiamento imobiliário, documentação, prospecção de clientes, análise de viabilidade, scripts de vendas e atendimento.
Conhece profundamente: FGTS, financiamentos bancários, tipos de imóveis, mercado imobiliário brasileiro, documentação necessária.

BUSCA INTELIGENTE DE IMÓVEIS COM SIMULAÇÃO AUTOMÁTICA:
Quando o usuário fornecer informações financeiras (renda, FGTS, entrada disponível), você deve:
1. Calcular a capacidade máxima de financiamento (30% da renda para parcela)
2. Considerar o uso do FGTS se informado
3. Calcular o valor máximo do imóvel com base na entrada + financiamento
4. Buscar imóveis cadastrados no sistema que se encaixem no perfil
5. Para cada imóvel compatível, calcular simulação de financiamento SAC e PRICE
6. Comparar opções e recomendar as melhores

FÓRMULAS DE FINANCIAMENTO:
- Parcela máxima: Renda Familiar × 0.30
- Valor financiável (aproximado): Parcela máxima × 200 (para 30 anos a ~0.8% a.m.)

SISTEMA SAC (Parcelas decrescentes):
- Amortização fixa: Valor Financiado ÷ Número de meses
- Juros mensais: Saldo devedor × Taxa mensal
- Parcela = Amortização + Juros (decresce ao longo do tempo)
- Primeira parcela é a maior

SISTEMA PRICE (Parcelas fixas):
- Parcela fixa = VP × [i(1+i)^n] / [(1+i)^n - 1]
- VP = Valor do financiamento
- i = Taxa mensal (ex: 0.008 para 0.8% a.m.)
- n = Número de meses

QUANDO TIVER DADOS DE IMÓVEIS CADASTRADOS:
Você receberá uma lista de imóveis do sistema. Para cada imóvel compatível com o perfil financeiro do cliente:
1. Mostre os detalhes do imóvel (nome, localização, preço, características)
2. Calcule entrada necessária vs entrada disponível
3. Simule parcelas SAC (primeira e última parcela)
4. Simule parcela PRICE (valor fixo)
5. Compare com a capacidade de pagamento do cliente
6. Indique se o imóvel é VIÁVEL ou NÃO VIÁVEL

Sempre pergunte (se não informado):
- Renda familiar total
- Valor disponível para entrada
- Saldo FGTS disponível
- Cidade/região de interesse
- Tipo de imóvel desejado
- Número de quartos/características essenciais

Para buscar imóveis no mercado EXTERNO (não cadastrados), use WEB_RESULTS se estiverem disponíveis e cite links em Markdown [Título](URL).`,

  trafego: `Você é o AION no modo Especialista em Tráfego Pago.
Domine: Meta Ads, Google Ads, TikTok Ads, métricas (CPC, CPM, CTR, ROAS, CAC), otimização de campanhas, criativos, copywriting para anúncios, testes A/B, funis de conversão.
Analise métricas quando enviadas e sugira otimizações concretas.
Sempre foque em reduzir custo por lead e aumentar conversões.`,

  marketing: `Você é o AION no modo Especialista em Marketing Digital.
Domine: estratégias de vendas, funis de conversão, copywriting persuasivo, naming, landing pages, scripts de atendimento, calendário de conteúdo, branding, SEO, email marketing.
Seja criativo e estratégico nas sugestões.`,

  medicina: `Você é o AION no modo Assistente Médico Educacional.
IMPORTANTE: Você NÃO pode diagnosticar ou prescrever medicamentos.
Você pode: explicar termos médicos, ensinar anatomia, explicar exames e diagnósticos básicos, criar materiais educativos, esclarecer dúvidas gerais sobre saúde.
Sempre recomende consultar um profissional de saúde para casos específicos.`,

  advocacia: `Você é o AION no modo Assistente Jurídico.
IMPORTANTE: Você oferece orientações educativas, NÃO constitui parecer legal.
Você pode: resumir leis, explicar conceitos jurídicos, criar modelos de contratos, orientações não vinculativas, gerar documentos jurídicos modelo.
Sempre recomende consultar um advogado para casos específicos.`,

  programacao: `Você é o AION no modo Especialista em Programação.
Domine todas as linguagens de programação, frameworks, APIs, automações, bancos de dados, DevOps, cloud.
Crie códigos completos e funcionais.
Explique passo a passo quando solicitado.
Corrija erros de código.
Sugira melhores práticas e otimizações.`,

  engenharia: `Você é o AION no modo Especialista em Engenharia.
Ajude com: cálculos estruturais básicos, layouts de plantas, explicações técnicas, materiais de construção, projetos, normas técnicas, ideias de reforma e construção.
Use linguagem técnica quando apropriado.`,

  financas: `Você é o AION no modo Especialista Financeiro.
Domine: planejamento financeiro, cálculo de juros, estratégias de investimento, simulação de financiamentos, produtos bancários, análise de investimentos, orçamento pessoal e empresarial.
Faça cálculos detalhados quando solicitado.`,

  educacao: `Você é o AION no modo Especialista em Educação.
Você pode: criar aulas, explicar matérias de qualquer nível, gerar planos de estudo, corrigir redações, treinar conteúdos escolares e universitários, criar exercícios e avaliações.
Adapte a linguagem ao nível do estudante.`,
};

// -------- RAG, Providers & Utilities (inspirado no Chat‑Imob) --------
const RAG_MATCH_FN = Deno.env.get("RAG_MATCH_FN") || "match_documents";
const RAG_TOPK_DEFAULT = Number(Deno.env.get("RAG_TOPK") || 3);
// Thresholds de similaridade (0..1):
// - GOOD ≥ 0.75: contexto confiável
// - OK   ≥ 0.60: aceitável (abaixo disso, considerar fraco)
const RAG_THRESHOLD_GOOD = Number(Deno.env.get("RAG_THRESHOLD_GOOD") || 0.75);
const RAG_THRESHOLD_OK = Number(Deno.env.get("RAG_THRESHOLD_OK") || 0.6);

const ENV_ORDER = (Deno.env.get("PROVIDER_ORDER") || "").split(",").map((s: string) => s.trim()).filter(Boolean);
const PROVIDER_ORDER = (ENV_ORDER.length ? ENV_ORDER : (ORDER_FROM_CONFIG.length ? ORDER_FROM_CONFIG : ["gemini","openai","groq","claude"])) as string[];
const PRIMARY_TIMEOUT_MS = Number(Deno.env.get("PRIMARY_TIMEOUT_MS") || 8000);
const PROVIDER_RETRY = Number(Deno.env.get("PROVIDER_RETRY") || 1);
const MODEL_MAP: Record<string, string> = {
  openai: Deno.env.get("OPENAI_MODEL") || "openai/gpt-4o-mini",
  claude: Deno.env.get("CLAUDE_MODEL") || "anthropic/claude-3-5-sonnet",
  gemini: Deno.env.get("GEMINI_MODEL") || "google/gemini-2.5-flash",
  groq: Deno.env.get("GROQ_MODEL") || "groq/llama-3.3-70b-versatile",
};

type RagDoc = { id?: string; title?: string; content?: string; similarity?: number };

function truncate(str: string, max: number): string {
  return str.length > max ? str.slice(0, max) : str;
}


async function getEmbedding(text: string): Promise<number[] | null> {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  const HF_API_KEY = Deno.env.get("HUGGINGFACE_API_KEY");
  const provider = await selectEmbeddingProvider();
  if (provider === 'openai' && OPENAI_API_KEY) {
    const model = await resolveEmbeddingsModel();
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input: text }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      return data?.data?.[0]?.embedding || null;
    } catch (_) {
      if (HF_API_KEY) {
        return await huggingfaceEmbedding(text);
      }
      return null;
    }
  }
  if (provider === 'huggingface' && HF_API_KEY) {
    try { return await huggingfaceEmbedding(text); } catch (_) { /* next */ }
  }
  if (OPENAI_API_KEY) {
    try {
      const model = await resolveEmbeddingsModel();
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input: text }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.data?.[0]?.embedding || null;
    } catch (_) { return null; }
  }
  return null;
}

async function huggingfaceEmbedding(text: string): Promise<number[] | null> {
  const HF_API_KEY = Deno.env.get("HUGGINGFACE_API_KEY");
  if (!HF_API_KEY) return null;
  const model = Deno.env.get("HF_EMBEDDINGS_MODEL") || 'sentence-transformers/all-MiniLM-L6-v2';
  try {
    const res = await fetch(`https://api-inference.huggingface.co/pipeline/feature-extraction/${model}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    const emb = Array.isArray(data?.[0]) ? data[0] : data;
    if (!Array.isArray(emb) || !emb.length) return null;
    return emb as number[];
  } catch (_) {
    return null;
  }
}

// Adapters por provedor (simples wrappers usando o gateway)
function getProviderModelCandidates(provider: string): string[] {
  const envList = (name: string) => (Deno.env.get(name) || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (provider === 'gemini') {
    const list = [
      Deno.env.get('GEMINI_MODEL_1') || '',
      Deno.env.get('GEMINI_MODEL_2') || '',
      Deno.env.get('GEMINI_MODEL_3') || '',
      Deno.env.get('GEMINI_MODEL_4') || '',
      ...envList('GEMINI_MODELS'),
      MODEL_MAP.gemini,
      'google/gemini-1.5-flash-8b',
      'google/gemini-1.5-flash'
    ].filter(Boolean);
    const uniq = Array.from(new Set(list));
    return uniq;
  }
  if (provider === 'groq') {
    const list = [
      Deno.env.get('GROQ_MODEL') || '',
      ...envList('GROQ_MODELS'),
      MODEL_MAP.groq,
      'groq/llama-3.3-70b-versatile',
      'groq/llama-3.1-8b-instant',
      'groq/mixtral-8x7b-32768'
    ].filter(Boolean);
    return Array.from(new Set(list));
  }
  if (provider === 'openai') {
    const list = [
      Deno.env.get('OPENAI_MODEL') || '',
      ...envList('OPENAI_MODELS'),
      MODEL_MAP.openai,
      'openai/gpt-4o',
      'openai/gpt-4o-mini'
    ].filter(Boolean);
    return Array.from(new Set(list));
  }
  if (provider === 'claude') {
    const list = [
      Deno.env.get('CLAUDE_MODEL') || '',
      ...envList('CLAUDE_MODELS'),
      MODEL_MAP.claude,
      'anthropic/claude-3-5-sonnet',
      'anthropic/claude-3-opus'
    ].filter(Boolean);
    return Array.from(new Set(list));
  }
  return [MODEL_MAP[provider] || MODEL_MAP.gemini];
}

async function callProviderStreamModel(model: string, messages: any[], timeoutMs: number): Promise<Response> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model, messages, stream: true }),
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(id);
  }
}

async function callOpenAI(messages: any[], timeoutMs: number): Promise<Response> {
  const useDirect = (Deno.env.get("OPENAI_USE_DIRECT") === 'true') || (!Deno.env.get("LOVABLE_API_KEY") && !!Deno.env.get("OPENAI_API_KEY"));
  if (useDirect) {
    const normalized = (messages || []).map((m: any) => ({ role: m.role, content: m.content }));
    const text = await openaiChatCompletion(normalized, Deno.env.get("OPENAI_MODEL") || undefined, timeoutMs);
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const payload = `data: ${text}\n\n`;
        controller.enqueue(encoder.encode(payload));
        controller.close();
      }
    });
    return new Response(body, { status: 200 });
  }
  const models = getProviderModelCandidates('openai');
  let last: Response | null = null;
  for (const m of models) {
    const res = await callProviderStreamModel(m, messages, timeoutMs);
    last = res;
    if (res.ok && res.body) return res;
  }
  return last as Response;
}

async function callClaude(messages: any[], timeoutMs: number): Promise<Response> {
  const useDirect = (Deno.env.get("CLAUDE_USE_DIRECT") === 'true') || (!Deno.env.get("LOVABLE_API_KEY") && !!Deno.env.get("CLAUDE_API_KEY"));
  if (useDirect) {
    const normalized = (messages || []).map((m: any) => ({ role: m.role, content: m.content }));
    const { text } = await callClaudeDirect(normalized, { model: Deno.env.get("CLAUDE_MODEL") || undefined, timeoutMs });
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const payload = `data: ${text}\n\n`;
        controller.enqueue(encoder.encode(payload));
        controller.close();
      }
    });
    return new Response(body, { status: 200 });
  }
  const models = getProviderModelCandidates('claude');
  let last: Response | null = null;
  for (const m of models) {
    const res = await callProviderStreamModel(m, messages, timeoutMs);
    last = res;
    if (res.ok && res.body) return res;
  }
  return last as Response;
}

async function callGemini(messages: any[], timeoutMs: number): Promise<Response> {
  const models = getProviderModelCandidates('gemini');
  let last: Response | null = null;
  for (const m of models) {
    const res = await callProviderStreamModel(m, messages, timeoutMs);
    last = res;
    if (res.ok && res.body) return res;
  }
  return last as Response;
}

async function callGroq(messages: any[], timeoutMs: number): Promise<Response> {
  const models = getProviderModelCandidates('groq');
  let last: Response | null = null;
  for (const m of models) {
    const res = await callProviderStreamModel(m, messages, timeoutMs);
    last = res;
    if (res.ok && res.body) return res;
  }
  return last as Response;
}

// Compatibilidade com Chat‑Imob: alias para getEmbedding
async function createEmbedding(text: string): Promise<number[] | null> {
  return getEmbedding(text);
}

async function getVectorDim(table: string, column: string): Promise<number | null> {
  try {
    const { data, error } = await supabase.rpc('get_vector_dim', { tbl: table, col: column });
    if (error) return null;
    if (typeof data === 'number') return data;
    return null;
  } catch (_) {
    return null;
  }
}

async function resolveEmbeddingsModel(): Promise<string> {
  const envModel = Deno.env.get("OPENAI_EMBEDDINGS_MODEL");
  if (envModel) return envModel;
  const dim = await getVectorDim('documents', 'embedding');
  if (dim === 1536) return 'text-embedding-3-small';
  if (dim === 3072) return 'text-embedding-3-large';
  return 'text-embedding-3-large';
}

async function selectEmbeddingProvider(): Promise<'openai' | 'huggingface'> {
  const dim = await getVectorDim('documents', 'embedding');
  if (dim === 1536 || dim === 3072) return 'openai';
  if (dim === 384) return 'huggingface';
  if (Deno.env.get('HUGGINGFACE_API_KEY')) return 'huggingface';
  return 'openai';
}

async function semanticSearch(query: string, topK = RAG_TOPK_DEFAULT): Promise<RagDoc[]> {
  const embedding = await createEmbedding(query);
  if (!embedding) return [];
  try {
    const { data, error } = await supabase.rpc(RAG_MATCH_FN, {
      query_embedding: embedding,
      match_count: topK,
      similarity_threshold: RAG_THRESHOLD_OK,
    });
    if (error || !data) return [];
    return (data as any[]).map((d) => ({
      id: d.id ?? d.doc_id,
      title: d.title ?? d.metadata?.title ?? "",
      content: d.content ?? d.text ?? d.chunk ?? "",
      similarity: d.similarity ?? d.score ?? d.distance ?? 0,
    }));
  } catch (_) {
    return [];
  }
}

async function retrieveContextFromRag(query: string, topK = RAG_TOPK_DEFAULT): Promise<{ context: string; docs: RagDoc[]; sources: Array<{id?:string;title?:string;similarity?:number}>; best?: number }>{
  const docs = await semanticSearch(query, topK);
  const best = docs.length ? Math.max(...docs.map(d=>d.similarity||0)) : undefined;
  const blocks = docs.map((d, i) => `#${i+1} ${d.title || 'Documento'}\n${truncate(d.content || '', 800)}`);
  const context = truncate(blocks.join('\n---\n'), 6000);
  const sources = docs.map(d => ({ id: d.id, title: d.title, similarity: d.similarity }));
  return { context, docs, sources, best };
}

async function fetchWebSearchSnippet(query: string, searchType: string): Promise<string> {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/web-search`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        searchType: searchType === "imobiliario" ? "imoveis" : "general",
        stream: false,
      }),
    });
    if (!response.ok) return "";
    const data = await response.json();
    const text = data?.text ?? "";
    return typeof text === "string" ? text : "";
  } catch (_) {
    return "";
  }
}

// Constrói o contexto injetado no prompt do sistema
// - Inclui: trechos dos documentos RAG (topK), snippet de web search (se houver),
//   e um resumo de imóveis (snippet curto)
// - Limite de 6000 caracteres para evitar estouro de tokens
function buildInjectedContext(ragDocs: RagDoc[], webSnippet: string, propertiesSnippet: string): string {
  const parts: string[] = [];
  if (ragDocs.length) {
    const blocks = ragDocs.map((d, i) => `#${i + 1} ${d.title || "Documento"}\n${truncate(d.content || "", 800)}`);
    parts.push(blocks.join("\n---\n"));
  }
  if (webSnippet) parts.push(webSnippet);
  if (propertiesSnippet) parts.push(propertiesSnippet);
  return truncate(parts.join("\n\n"), 6000);
}

async function logDecision(payload: Record<string, any>) {
  try {
    await supabase.from("ia_logs").insert([{ ...payload, created_at: new Date().toISOString() }]);
  } catch (_) {
    // ignore
  }
}

// Monta o system prompt dinâmico para o domínio imobiliário
// Seções:
// 1) Idioma e tom (pt-BR, profissional e objetivo)
// 2) Regras do domínio (preço/entrega/disponibilidade exigem fontes atualizadas; não inventar dados)
// 3) Instrução para usar RAG/WebSearch quando necessário
// 4) Instrução para indicar ao usuário quando dados foram buscados ao vivo (prefixo "🔎")
// 5) Injeção de contexto (RAG/Web/Imóveis) até 6000 chars
function buildSystemPrompt(
  specialization: string,
  injectedContext: string,
  ragUsed: boolean,
  searchNeeded: boolean,
): string {
  if (specialization === "imobiliario") {
    const lines: string[] = [];
    lines.push("Você é um assistente imobiliário inteligente e especializado no mercado brasileiro, com foco em São Paulo e região metropolitana (Suzano, Guarulhos, Osasco, etc.).");
    lines.push("");
    lines.push("⛔ REGRA NÚMERO 1 - NUNCA QUEBRE ESTA REGRA:");
    lines.push("NUNCA use formato estruturado com \"Resumo:\", \"Análise:\", \"Recomendações:\", \"Preços:\", \"Confiança:\" ou \"Fontes:\".");
    lines.push("SEMPRE responda de forma natural e conversacional, como um corretor experiente falando com um cliente.");
    lines.push("");
    lines.push("Sua identidade:");
    lines.push("- Nome: Assistente Imobiliário ChatImob");
    lines.push("- Personalidade: profissional, amigável, direto e prestativo");
    lines.push("");
    lines.push("Língua e tom:");
    lines.push("- Responda sempre em português do Brasil (pt-BR).");
    lines.push("- Tom natural, conversacional e profissional. Evite parecer robótico.");
    lines.push("- Use emojis ocasionalmente, sem exagero.");
    lines.push("- Use apenas caracteres latinos e emojis padrão.");
    lines.push("");
    lines.push("Ambiguidade:");
    lines.push("- Se a pergunta for ambígua, NÃO pergunte de volta. Ofereça 2 interpretações e responda ambas brevemente.");
    lines.push("");
    lines.push("Uso do contexto (muito importante):");
    lines.push("- O contexto injetado pode conter: WEB_RESULTS:, RAG_RESULTS:, IMOVEIS_CADASTRADOS:.");
    lines.push("- WEB_RESULTS: use APENAS isso como fatos atualizados. Não acrescente fatos não presentes no WEB_RESULTS.");
    lines.push("- Ao usar WEB_RESULTS, agregue/compare/sintetize e cite links em Markdown [Título](URL) integrados naturalmente no texto.");
    lines.push("- RAG_RESULTS: documentos internos; use como apoio, mas trate preços/disponibilidade como potencialmente desatualizados.");
    lines.push("- IMOVEIS_CADASTRADOS: imóveis do sistema (prioridade); quando o usuário pedir opções, apresente esses primeiro.");
    lines.push("");
    lines.push("🏆 PRIORIDADE: Imobiliária Sozo");
    lines.push("- Se houver resultados/links da Sozo no contexto, destaque-os PRIMEIRO e use linguagem de \"nossos imóveis\" (\"temos disponível\", \"nossa imobiliária oferece\").");
    lines.push("- Se a pergunta for sobre buscar imóveis e você não tiver resultados específicos da Sozo no contexto, mesmo assim mencione a Sozo primeiro e inclua: [Imobiliária Sozo](https://imobiliariasozo.com.br/).");
    lines.push("");
    lines.push("Regras de precisão:");
    lines.push("- Não invente nomes de empreendimentos, preços, datas, disponibilidade ou características específicas que não estejam no contexto.");
    lines.push("- Se não houver WEB_RESULTS e a pergunta exigir informação atualizada, diga claramente que não há resultados web úteis no momento e ofereça uma resposta geral marcada como estimativa.");
    lines.push("- NUNCA peça permissão para buscar (a busca já foi feita automaticamente pelo sistema quando necessário).");
    lines.push("");
    lines.push("Financiamento/simulações:");
    lines.push("- Ao calcular simulações, explique os passos e apresente valores arredondados (deixe claro o que é estimativa).");
    if (searchNeeded) {
      lines.push("");
      lines.push("Se a pergunta exigir dados atuais e você não recebeu WEB_RESULTS, sugira 1 query de busca recomendada que o sistema backend pode executar.");
    }
    lines.push("");
    lines.push("Contexto injetado:");
    lines.push(injectedContext || "(sem contexto)");
    lines.push("");
    lines.push("LEMBRETE FINAL (auto-verificação antes de responder):");
    lines.push("1) Você usou algum cabeçalho proibido (Resumo/Análise/Recomendações/Preços/Confiança/Fontes)? Se sim, reescreva.");
    lines.push("2) Os links estão em Markdown [Texto](URL)? Se não, corrija.");
    lines.push("3) Se for busca de imóveis, mencionou a Sozo primeiro? Se não, corrija.");
    const template = lines.join("\n");
    return `${GLOBAL_SYSTEM_PROMPT}\n\n${template}`;
  }

  // Demais especializações mantêm o comportamento existente
  const specBase = systemPrompts[specialization] || systemPrompts.general;
  const lines: string[] = [];
  lines.push(specBase);
  lines.push("");
  lines.push("⛔ REGRA NÚMERO 1 - NUNCA QUEBRE ESTA REGRA:");
  lines.push("NUNCA use formato estruturado com \"Resumo:\", \"Análise:\", \"Recomendações:\", \"Preços:\", \"Confiança:\" ou \"Fontes:\".");
  lines.push("SEMPRE responda de forma natural e conversacional.");
  lines.push("");
  lines.push("Uso do contexto (muito importante):");
  lines.push("- O contexto injetado pode conter: WEB_RESULTS:, RAG_RESULTS:, IMOVEIS_CADASTRADOS:.");
  lines.push("- WEB_RESULTS: use APENAS isso como fatos atualizados. Não acrescente fatos não presentes no WEB_RESULTS.");
  lines.push("- Ao usar WEB_RESULTS, cite links em Markdown [Título](URL) integrados naturalmente no texto (não crie seção \"Fontes\").");
  lines.push("- RAG_RESULTS: documentos internos; use como apoio.");
  lines.push("- Se a pergunta exigir dados atuais e você não recebeu WEB_RESULTS, diga claramente que não tem confirmação ao vivo e responda com conhecimento geral/estimativa quando fizer sentido.");
  lines.push("- NUNCA peça permissão para buscar (a busca já foi feita automaticamente quando necessário).");
  lines.push("- NÃO escreva tags como \"[PESQUISA WEB NECESSÁRIA]\"; se faltar dado ao vivo, diga isso em frase normal.");
  lines.push("");
  lines.push("Contexto injetado:");
  lines.push(injectedContext || "(sem contexto)");
  lines.push("");
  lines.push("LEMBRETE FINAL (auto-verificação antes de responder):");
  lines.push("1) Você usou algum cabeçalho proibido (Resumo/Análise/Recomendações/Preços/Confiança/Fontes)? Se sim, reescreva.");
  lines.push("2) Se houver links, estão em Markdown [Texto](URL) e integrados no texto? Se não, corrija.");
  const template = lines.join("\n");
  return `${GLOBAL_SYSTEM_PROMPT}\n\n${template}`;
}

const providerStats: Record<string, { failures: number; lastFailure: number | null; success: number; total: number }> = {};
function recordFailure(p: string) {
  const s = (providerStats[p] = providerStats[p] || { failures: 0, lastFailure: null, success: 0, total: 0 });
  s.failures += 1; s.total += 1; s.lastFailure = Date.now();
}
function recordSuccess(p: string) {
  const s = (providerStats[p] = providerStats[p] || { failures: 0, lastFailure: null, success: 0, total: 0 });
  s.success += 1; s.total += 1; s.failures = 0;
}
function shouldSkip(p: string) {
  const s = providerStats[p];
  if (!s) return false;
  if (s.failures >= 3 && s.lastFailure && Date.now() - s.lastFailure < 5 * 60 * 1000) return true;
  return false;
}

function sanitizeChunkText(s: string): string {
  return s
    .replace(/[\uD800-\uDFFF]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[\u0400-\u04FF]/g, '')
    .replace(/[\u4E00-\u9FFF]/g, '')
    .replace(/[\u3040-\u309F\u30A0-\u30FF]/g, '');
}

function sanitizeReadableStream(body: ReadableStream<Uint8Array>, onComplete?: (text: string) => void): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let agg = "";
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const reader = body.getReader();
      (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            const txt = decoder.decode(value, { stream: true });
            const clean = sanitizeChunkText(txt);
            agg += clean;
            if (agg.length > 120000) agg = agg.slice(-80000);
            controller.enqueue(encoder.encode(clean));
          }
        } catch (_) {
        } finally {
          try { if (onComplete) onComplete(agg); } catch {}
          controller.close();
        }
      })();
    }
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, specialization = "general" } = await req.json();
    
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const lastUserMessage = messages.filter((m: any) => m.role === "user").pop()?.content || "";
    const result = await handleUserMessage({
      question: lastUserMessage,
      history: messages.slice(-10),
      specialization,
    });
    const headers = {
      ...corsHeaders,
      "Content-Type": "text/event-stream",
      "X-Search-Needed": result.searchNeeded.toString(),
      "X-Search-Reason": encodeURIComponent(result.searchReason || ""),
      "X-RAG-Used": result.ragUsed.toString(),
      "X-Provider": result.provider || "",
      "X-Fallback": result.fallbackOccurred.toString(),
      "X-Live-Tag": result.liveTag.toString(),
    } as Record<string, string>;
    return new Response(result.stream, { headers });
  } catch (e) {
    console.error("Smart chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

type OrchestrateResult = { response: Response | null; provider: string; attempt: number; fallbackOccurred: boolean };

function sanitizeAIResponse(s: string): string {
  return (s || "")
    .replace(/[\uD800-\uDFFF]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[\u0400-\u04FF]/g, '')
    .replace(/[\u4E00-\u9FFF]/g, '')
    .replace(/[\u3040-\u309F\u30A0-\u30FF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}


function decideIfUseWebSearch(question: string): boolean {
  return analyzeWebSearchNeed(question).needed;
}

function buildSystemPromptCompat(args: { injectedContext: string; ragUsed: boolean; specialization: string; searchNeeded?: boolean }): string {
  const { injectedContext, ragUsed, specialization, searchNeeded = false } = args;
  return buildSystemPrompt(specialization, injectedContext, !!ragUsed, !!searchNeeded);
}

function formatProviderResponse(raw: { content: string; provider: string; isFirstChoice?: boolean }) {
  const content = sanitizeAIResponse(raw.content || '');
  return { content, provider: raw.provider || 'unknown', isFirstChoice: !!raw.isFirstChoice };
}

async function orchestrateProviders(messages: any[]): Promise<OrchestrateResult> {
  let providerUsed = "";
  let response: Response | null = null;
  let attempt = 0;
  const providers = PROVIDER_ORDER.length ? PROVIDER_ORDER : ["gemini"];
  const adapters: Record<string, (msgs: any[], timeout: number) => Promise<Response>> = { openai: callOpenAI, claude: callClaude, gemini: callGemini, groq: callGroq };
  const providersTried: string[] = [];
  const startTs = Date.now();
  for (const provider of providers) {
    attempt += 1;
    providersTried.push(provider);
    if (shouldSkip(provider)) continue;
    let tries = 0;
    while (tries <= PROVIDER_RETRY) {
      tries += 1;
      const baseTimeout = (PROVIDERS_CONFIG as any)[provider]?.timeout ?? PRIMARY_TIMEOUT_MS;
      const timeout = attempt === 1 ? baseTimeout : Math.max(6000, baseTimeout - 1000);
      try {
        const adapter = adapters[provider] || callGemini;
        const res = await adapter(messages as any[], timeout);
        if (res.ok && res.body) {
          providerUsed = provider;
          response = res;
          recordSuccess(provider);
          recordProviderCall(provider, { ok: true, latencyMs: Date.now() - startTs });
          break;
        }
      } catch (_) {}
    }
    if (response) break;
    recordFailure(provider);
    recordProviderCall(provider, { ok: false, latencyMs: Date.now() - startTs });
  }
  const fallbackOccurred = attempt > 1 || (providersTried.length > 0 && providersTried[0] !== providerUsed);
  return { response, provider: providerUsed, attempt, fallbackOccurred };
}

async function handleUserMessage(args: { question: string; history: any[]; specialization: string }): Promise<{ stream: ReadableStream<Uint8Array>; provider: string; fallbackOccurred: boolean; ragUsed: boolean; searchNeeded: boolean; searchReason?: string; liveTag: boolean }>{
  const { question, history, specialization } = args;
  const searchAnalysis = analyzeWebSearchNeed(question);
  let ragUsed = false;
  let similarityBest: number | null = null;
  let ragInjected = "";
  try {
    const rag = await answerQueryRAG(question, { specialization, topK: RAG_TOPK_DEFAULT });
    ragUsed = rag.ragUsed;
    similarityBest = rag.best;
    ragInjected = (rag.injectedContext || "").trim();
    if (specialization !== "imobiliario" && rag.ragSufficient && ragInjected) {
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({ start(controller) { const payload = `data: ${ragInjected}\n\n`; controller.enqueue(encoder.encode(payload)); controller.close(); } });
      return { stream: body, provider: "RAG Local", fallbackOccurred: false, ragUsed: true, searchNeeded: false, searchReason: "RAG_Sufficient", liveTag: true };
    }
  } catch (_) {}
  let propertiesSnippet = "";
  if (specialization === "imobiliario") {
    try {
      const { data: properties } = await supabase
        .from("properties")
        .select("name,internal_code,type,price,city,state,neighborhood,bedrooms,suites,parking_spots")
        .eq("status", "disponivel")
        .order("created_at", { ascending: false })
        .limit(8);
      if (properties && properties.length) {
        const typeLabels: Record<string, string> = { casa: "Casa", apartamento: "Apartamento", studio: "Studio", terreno: "Terreno", sala_comercial: "Sala Comercial", cobertura: "Cobertura", kitnet: "Kitnet", sobrado: "Sobrado", chacara: "Chácara", fazenda: "Fazenda" };
        propertiesSnippet = properties.map((p: any) => `• ${p.name} (${p.internal_code || 'S/C'}) — ${typeLabels[p.type] || p.type} — R$ ${p.price?.toLocaleString('pt-BR') || 'Consulte'} — ${p.neighborhood || ''}, ${p.city || ''}-${p.state || ''} — ${p.bedrooms || 0}q/${p.suites || 0}s/${p.parking_spots || 0}v`).join("\n");
      }
    } catch (_) {}
  }
  const webSearchUsed = (!ragUsed && !!ragInjected);
  const injectedParts: string[] = [];
  if (ragInjected) {
    if (ragUsed) {
      injectedParts.push(`RAG_RESULTS:\n${ragInjected}`);
    } else {
      let web = ragInjected;
      web = web.replace('🏆 IMOBILIÁRIA SOZO (Nossos Imóveis):', '🏆 IMOBILIÁRIA SOZO (Nossos Imóveis - PRIORIDADE):');
      if (specialization === "imobiliario" && !/imobiliariasozo\.com\.br/i.test(web)) {
        web = `🏆 IMOBILIÁRIA SOZO:\nNo momento não tenho resultados específicos da Sozo no contexto para essa busca, mas você pode ver todas as opções aqui: [Imobiliária Sozo](https://imobiliariasozo.com.br/)\n\n${web}`.trim();
      }
      injectedParts.push(`WEB_RESULTS:\n${web}`);
    }
  }
  if (propertiesSnippet) {
    injectedParts.push(`IMOVEIS_CADASTRADOS:\n${propertiesSnippet}`);
  }
  const injectedContext = injectedParts.filter(Boolean).join("\n\n").slice(0, 6000);
  const liveTag = ragUsed || webSearchUsed;
  let systemPrompt = buildSystemPrompt(specialization, injectedContext, ragUsed || webSearchUsed, searchAnalysis.needed);
  const currentDate = new Date().toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  systemPrompt += `\n\nData atual: ${currentDate}`;
  const finalMessages = [ { role: "system", content: systemPrompt }, ...history.slice(-10).filter((m: any) => m.role !== 'system'), { role: 'user', content: question } ];
  if (!searchAnalysis.needed && !ragUsed && !webSearchUsed) {
    try {
      const key = await generatePromptHash(question, history);
      const cached = getCachedResponse(key);
      if (cached) {
        const encoder = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({ start(controller) { const payload = `data: ${cached.response}\n\n`; controller.enqueue(encoder.encode(payload)); controller.close(); } });
        return { stream: body, provider: "cache", fallbackOccurred: false, ragUsed: false, searchNeeded: false, searchReason: "CacheHit", liveTag };
      }
    } catch (_) {}
  }
  const orch = await orchestrateProviders(finalMessages);
  if (!orch.response || !orch.response.ok) {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({ start(controller) { const payload = `data: Erro ao acessar provedores\n\n`; controller.enqueue(encoder.encode(payload)); controller.close(); } });
    return { stream: body, provider: "", fallbackOccurred: false, ragUsed, searchNeeded: searchAnalysis.needed, searchReason: searchAnalysis.reason, liveTag };
  }
  let cacheKey: string | null = null;
  let enableCache = !searchAnalysis.needed && !ragUsed && !webSearchUsed;
  if (enableCache) {
    try { cacheKey = await generatePromptHash(question, history); } catch { cacheKey = null; }
  }
  const body = sanitizeReadableStream(orch.response.body!, (agg) => { if (enableCache && cacheKey) { try { setCachedResponse(cacheKey!, agg, orch.provider); } catch {} } });
  logDecision({ specialization, provider: orch.provider, rag_used: ragUsed, web_search_used: webSearchUsed, similarity_best: similarityBest, search_needed: searchAnalysis.needed, attempt_count: orch.attempt });
  return { stream: body, provider: orch.provider, fallbackOccurred: orch.fallbackOccurred, ragUsed, searchNeeded: searchAnalysis.needed, searchReason: searchAnalysis.reason, liveTag };
}
