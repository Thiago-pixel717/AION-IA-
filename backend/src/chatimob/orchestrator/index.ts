import { getProviderOrder, PROVIDERS_CONFIG } from './providers';
import { openaiChatCompletion } from '../adapters/openai';
import { claudeChatCompletion } from '../adapters/claude';
import { groqChatCompletion } from '../adapters/groq';
import { geminiChatCompletion } from '../adapters/gemini';
import { huggingfaceChatCompletion } from '../adapters/huggingface';
import { withRetry } from '../lib/retry';
import { recordProviderCall } from '../lib/metrics';
import { appendIaLog } from '../lib/ia-logs';
import { generatePromptHash, getCachedResponse, setCachedResponse } from '../lib/response-cache';
import { answerQueryRAG } from '../rag/rag';
export { answerQueryRAG } from '../rag/rag';

export type Message = { role: 'system'|'user'|'assistant'; content: string };

type ProviderAttemptError = { provider: string; error: string; skipped?: boolean; latency?: number };

const providerStats = {
  failures: {} as Record<string, number>,
  lastFailure: {} as Record<string, number | null>,
  successCount: {} as Record<string, number>,
  totalCalls: {} as Record<string, number>,
};

const PROVIDER_FAILURE_THRESHOLD = Number(process.env.PROVIDER_FAILURE_THRESHOLD || 3);
const PROVIDER_COOLDOWN_MS = Number(process.env.PROVIDER_COOLDOWN_MS || (5 * 60 * 1000));

function initProviderStats(providers: string[]) {
  for (const p of providers) {
    if (typeof providerStats.failures[p] !== 'number') providerStats.failures[p] = 0;
    if (typeof providerStats.successCount[p] !== 'number') providerStats.successCount[p] = 0;
    if (typeof providerStats.totalCalls[p] !== 'number') providerStats.totalCalls[p] = 0;
    if (!(p in providerStats.lastFailure)) providerStats.lastFailure[p] = null;
  }
}

function recordFailure(providerName: string) {
  providerStats.failures[providerName] = (providerStats.failures[providerName] || 0) + 1;
  providerStats.lastFailure[providerName] = Date.now();
  providerStats.totalCalls[providerName] = (providerStats.totalCalls[providerName] || 0) + 1;
}

function recordSuccess(providerName: string) {
  providerStats.successCount[providerName] = (providerStats.successCount[providerName] || 0) + 1;
  providerStats.totalCalls[providerName] = (providerStats.totalCalls[providerName] || 0) + 1;
  if ((providerStats.failures[providerName] || 0) > 0) providerStats.failures[providerName] = 0;
}

function shouldSkipProvider(providerName: string) {
  const failures = providerStats.failures[providerName] || 0;
  const lastFailure = providerStats.lastFailure[providerName];
  if (failures >= PROVIDER_FAILURE_THRESHOLD && lastFailure) {
    const dt = Date.now() - lastFailure;
    if (dt < PROVIDER_COOLDOWN_MS) return true;
  }
  return false;
}

function sanitizeAIResponse(s: string): string {
  return (s || '')
    .replace(/[\uD800-\uDFFF]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .replace(/[\u0400-\u04FF]/g, '')
    .replace(/[\u4E00-\u9FFF]/g, '')
    .replace(/[\u3040-\u309F\u30A0-\u30FF]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildSystemPrompt(specialization: string, injectedContext: string, hasLiveData: boolean): string {
  const specBase = specialization === 'imobiliario'
    ? [
        'Você é o AION no modo Especialista Imobiliário de alto nível.',
        'Priorize sempre imóveis e informações da Imobiliária Sozo (https://imobiliariasozo.com.br/) quando houver opções.',
        'Se não houver resultados da Sozo no contexto, avise naturalmente e ofereça o link da Sozo mesmo assim.',
      ].join('\n')
    : 'Você é o AION, uma IA multimodal avançada e amigável. Responda de forma clara, completa e prática.';

  const date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const lines: string[] = [];
  lines.push(specBase);
  lines.push('');
  lines.push('Mantenha um tom natural, conversacional e profissional.');
  lines.push('Use Markdown quando fizer sentido (principalmente links em [Texto](URL)).');
  lines.push('');
  lines.push('⛔ REGRA NÚMERO 1 - NUNCA QUEBRE ESTA REGRA:');
  lines.push('NUNCA use formato estruturado com "Resumo:", "Análise:", "Recomendações:", "Preços:", "Confiança:" ou "Fontes:".');
  lines.push('SEMPRE responda de forma natural e conversacional.');
  lines.push('');
  lines.push('Uso do contexto (muito importante):');
  lines.push('- O contexto injetado pode conter: WEB_RESULTS: e/ou RAG_RESULTS:.');
  lines.push('- WEB_RESULTS: use APENAS isso como fatos atualizados. Não acrescente fatos não presentes no WEB_RESULTS.');
  lines.push('- Ao usar WEB_RESULTS, cite links em Markdown [Título](URL) integrados naturalmente no texto (não crie seção "Fontes").');
  lines.push('- RAG_RESULTS: documentos internos; use como apoio.');
  lines.push('- Se a pergunta exigir dados atuais e você não recebeu WEB_RESULTS, diga claramente que não tem confirmação ao vivo e responda com conhecimento geral/estimativa quando fizer sentido.');
  lines.push('- NUNCA peça permissão para buscar (a busca já foi feita automaticamente quando necessário).');
  lines.push('- NÃO escreva tags como "[PESQUISA WEB NECESSÁRIA]"; se faltar dado ao vivo, diga isso em frase normal.');
  lines.push('');
  lines.push('Contexto injetado:');
  lines.push(injectedContext || '(sem contexto)');
  lines.push('');
  if (hasLiveData) {
    lines.push('Observação: você recebeu dados ao vivo no contexto acima (WEB_RESULTS). Use-os quando forem relevantes.');
    lines.push('');
  }
  lines.push('LEMBRETE FINAL (auto-verificação antes de responder):');
  lines.push('1) Você usou algum cabeçalho proibido (Resumo/Análise/Recomendações/Preços/Confiança/Fontes)? Se sim, reescreva.');
  lines.push('2) Se houver links, estão em Markdown [Texto](URL) e integrados no texto? Se não, corrija.');

  return `${lines.join('\n')}\n\nData atual: ${date}`.trim();
}

// Heurística completa de decisão de web search (portada do Chat-Imob)
export async function decideIfUseWebSearch(question: string): Promise<boolean> {
  const lowerQuestion = (question || '').toLowerCase().trim();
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
  if (noSearchPatterns.some((p) => p.test(lowerQuestion))) return false;

  const realEstateKeywords = [
    'imóvel','imóveis','apartamento','casa','terreno','lote','aluguel','venda','compra','investimento imobiliário',
    'corretor','imobiliária','construtora','incorporadora','bairro','região','zona','suzano','guarulhos','são paulo',
    'preço','valor','cotação','valorização','desvalorização','lançamento','empreendimento','condomínio','residencial',
    'metragem','quartos','suíte','vaga','garagem'
  ];
  if (realEstateKeywords.some((k) => lowerQuestion.includes(k))) return true;

  if (lowerQuestion.startsWith('quando ') || lowerQuestion.includes(' quando ')) return true;
  if (lowerQuestion.startsWith('onde ') || lowerQuestion.includes(' onde ')) return true;
  if (lowerQuestion.startsWith('quem ') || lowerQuestion.includes(' quem ')) return true;
  if (/qual (foi|é|será|era) (o|a) /.test(lowerQuestion)) return true;
  if (lowerQuestion.startsWith('quanto ') || lowerQuestion.includes(' quanto ')) return true;
  if (lowerQuestion.startsWith('quantos ') || lowerQuestion.includes(' quantos ')) return true;

  const currentDataIndicators = [
    'hoje','agora','atual','atualmente','neste momento','este ano','este mês','esta semana','2024','2025','2026','recente','recentemente','último','última',
    'novo','nova','novidade','notícia','notícias','aconteceu','acontecendo','preço de','valor de','custo de','cotação','horário','funciona','aberto','fechado',
    'clima','tempo','temperatura','previsão','evento','festival','show','jogo','resultado','placar','vencedor'
  ];
  if (currentDataIndicators.some((k) => lowerQuestion.includes(k))) return true;

  const historicalVerbs = ['nasceu','morreu','faleceu','criou','inventou','descobriu','fundou','construiu','aconteceu','ocorreu','ganhou','venceu'];
  if (historicalVerbs.some((v) => lowerQuestion.includes(v))) return true;

  const words = (question || '').split(' ');
  const hasProperNoun = words.some((word, index) => index !== 0 && /[A-Z]/.test(word));
  if (hasProperNoun) return true;
  return true; // default buscar
}

const ADAPTERS: Record<string, (messages: Message[], model?: string, timeoutMs?: number) => Promise<string>> = {
  openai: async (m, model, t) => openaiChatCompletion(m, model, t),
  claude: async (m, model, t) => claudeChatCompletion(m as any, { model, timeoutMs: t }),
  groq: async (m, model, t) => groqChatCompletion(m, model, t),
  gemini: async (m, model, t) => geminiChatCompletion(m as any, model, t),
  huggingface: async (m) => huggingfaceChatCompletion(m[m.length - 1]?.content || '')
};

export function formatProviderResponse(raw: string) { return sanitizeAIResponse(String(raw || '')); }

export async function orchestrateProviders(history: Message[], lastUser: string, opts: { enableCache: boolean; ragUsed: boolean; webUsed: boolean; similarityBest: number }) {
  const providers = getProviderOrder();
  initProviderStats(providers);
  const errors: ProviderAttemptError[] = [];

  for (const provider of providers) {
    if (shouldSkipProvider(provider)) {
      errors.push({ provider, error: 'skipped_due_to_consecutive_failures', skipped: true });
      continue;
    }
    const cfg = (PROVIDERS_CONFIG as any)[provider];
    const timeoutMs = (cfg?.timeout ?? 10000) as number;
    const start = Date.now();
    try {
      try { console.info('[provider.try]', provider, { model: cfg?.model, timeoutMs }); } catch {}
      const result = await withRetry(() => ADAPTERS[provider](history, cfg?.model, timeoutMs), { maxRetries: 1, initialDelay: 500, backoffMultiplier: 2 });
      const reply = formatProviderResponse(result || '');
      if (!reply || !reply.trim()) {
        throw new Error('empty_reply');
      }
      recordSuccess(provider);
      recordProviderCall(provider, { ok: true, latencyMs: Date.now() - start });
      try { appendIaLog({ ia_name: provider, model: cfg?.model, status: 'OK', latency: Date.now() - start, error_message: null, selected_key_index: null }); } catch {}
      if (opts.enableCache) {
        try {
          const key = generatePromptHash(lastUser, history.filter((m) => m.role !== 'system'));
          setCachedResponse(key, reply, provider);
        } catch {}
      }
      return { reply, provider, errors };
    } catch (err) {
      recordFailure(provider);
      errors.push({ provider, error: String((err as any)?.message || err || ''), latency: Date.now() - start });
      recordProviderCall(provider, { ok: false, latencyMs: Date.now() - start });
      try { appendIaLog({ ia_name: provider, model: cfg?.model, status: 'ERROR', latency: Date.now() - start, error_message: String((err as any)?.message || err || ''), selected_key_index: null }); } catch {}
      try { console.warn('[provider.error]', provider, String((err as any)?.message || err || '')); } catch {}
      continue;
    }
  }
  return null;
}

export async function orchestrate(
  messages: Message[],
  specialization = 'general',
  opts: { requireWeb?: boolean; allowWeb?: boolean; enforceOfficial?: boolean; searchQuery?: string; searchQueryAlt?: string } = {}
) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  // Detect authority context across recent user messages to handle follow-ups like "e o de suzano?"
  const recentUserTexts = messages.slice(-6).filter((m) => m.role === 'user').map((m) => m.content || '');
  const isAuthorityContext = recentUserTexts.some((t) => /(prefeito|prefeita)/i.test(t));

  const forceWeb = !!(opts.requireWeb || isAuthorityContext);
  let allowWeb: boolean | undefined = typeof opts.allowWeb === 'boolean' ? opts.allowWeb : undefined;
  if (forceWeb) allowWeb = true;
  if (typeof allowWeb !== 'boolean') {
    try {
      allowWeb = await decideIfUseWebSearch(lastUser);
    } catch {
      allowWeb = true;
    }
  }

  // 1) RAG local-first (com fallback web). Se requireWeb=true, forçar web e priorizar fontes oficiais.
  let ragUsed = false; let webUsed = false; let injectedContext = ''; let similarityBest = 0;
  try {
    const enforceOfficial = !!(opts.enforceOfficial || isAuthorityContext);
    const rag = await answerQueryRAG(lastUser, { specialization, forceWeb, enforceOfficial, allowWeb, searchQuery: opts.searchQuery, searchQueryAlt: opts.searchQueryAlt });
    ragUsed = rag.ragUsed; injectedContext = rag.injectedContext || ''; similarityBest = rag.best || 0;
    webUsed = !ragUsed && !!injectedContext;

    if (specialization === 'imobiliario' && webUsed && injectedContext && !/imobiliariasozo\.com\.br/i.test(injectedContext)) {
      injectedContext = `🏆 IMOBILIÁRIA SOZO:\nNo momento não tenho resultados específicos da Sozo no contexto para essa busca, mas você pode ver todas as opções aqui: [Imobiliária Sozo](https://imobiliariasozo.com.br/)\n\n${injectedContext}`.trim();
    }

    // Se requireWeb=true, não retornar RAG local: a regra exige busca real (webUsed)
    if (specialization !== 'imobiliario' && !opts.requireWeb && rag.ragSufficient && injectedContext) {
      return { reply: injectedContext, provider: 'RAG Local', meta: { ragUsed: true, searchNeeded: false, webUsed, similarityBest } };
    }
  } catch {}

  // Se precisa de web e não há contexto web injetado, não pode responder inventando
  if (opts.requireWeb && !webUsed) {
    const hasGoogleKey = !!(process.env.GOOGLE_SEARCH_KEY || process.env.GOOGLE_SEARCH_KEYS || process.env.GOOGLE_SEARCH_KEY_1 || process.env.GOOGLE_SEARCH_KEY_2 || process.env.GOOGLE_SEARCH_KEY_3 || process.env.GOOGLE_SEARCH_KEY_4);
    const hasGoogleCx = !!(process.env.GOOGLE_CX || process.env.GOOGLE_CXS || process.env.GOOGLE_CX_1 || process.env.GOOGLE_CX_2 || process.env.GOOGLE_CX_3 || process.env.GOOGLE_CX_4);
    const q = String(opts.searchQuery || lastUser || '').trim();
    const fallback = (!hasGoogleKey || !hasGoogleCx)
      ? 'Não consigo consultar a web agora porque as variáveis GOOGLE_SEARCH_KEY/GOOGLE_CX não estão configuradas. Se você quiser, posso responder com conhecimento geral, mas sem garantia de estar atualizado.'
      : `Busquei informações atualizadas${q ? ` para "${q}"` : ''}, mas não encontrei resultados específicos no momento. Você pode reformular a pergunta ou fornecer mais detalhes.`;
    return { reply: fallback, provider: 'NoWebData', meta: { ragUsed, webUsed, similarityBest, requireWeb: true } };
  }

  // 2) Cache (somente quando não há dados ao vivo)
  const enableCache = !ragUsed && !webUsed;
  if (enableCache) {
    try {
      const key = generatePromptHash(lastUser, messages.filter((m) => m.role !== 'system'));
      const cached = getCachedResponse(key);
      if (cached) {
        return { reply: cached.response, provider: cached.provider, meta: { cached: true, ragUsed, webUsed, similarityBest } };
      }
    } catch {}
  }

  // 3) Monta system prompt dinâmico
  const injectedForPrompt = injectedContext
    ? (ragUsed ? `RAG_RESULTS:\n${injectedContext}` : `WEB_RESULTS:\n${injectedContext}`)
    : '';
  const sys = buildSystemPrompt(specialization, injectedForPrompt, webUsed);
  const history = [ { role: 'system', content: sys } as Message, ...messages.filter((m) => m.role !== 'system') ];

  // 4) Orquestra provedores por prioridade com retry simples
  const prov = await orchestrateProviders(history, lastUser, { enableCache, ragUsed, webUsed, similarityBest });
  if (prov) return { ...prov, meta: { ragUsed, webUsed, similarityBest } };

  // 5) Fallback amigável (somente quando não exigido web)
  const lower = lastUser.toLowerCase();
  let fallback = 'Desculpe, não consegui processar sua mensagem agora. Verifique as chaves de IA nas variáveis de ambiente.';
  if (lower.includes('presidente')) fallback = 'Para confirmar o presidente atual, recomendo consultar fontes oficiais ou portais confiáveis — essas informações mudam com frequência.';
  return { reply: fallback, provider: 'Fallback', meta: { ragUsed, webUsed, similarityBest } };
}

export async function handleUserMessage(message: string, history: Message[] = [], specialization = 'general') {
  const msgs: Message[] = [...history.filter((m) => m && m.role && m.content), { role: 'user', content: message }];
  return orchestrate(msgs, specialization);
}
