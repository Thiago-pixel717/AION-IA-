import { Message, IntentClassification } from '../models/types';
import { post } from '../utils/http';
import { LLMFunnelService } from './LLMFunnelService';
import { DiscernmentEngine } from './DiscernmentEngine';
import { logger } from '../utils/logger';
import fs from 'fs';
import path from 'path';

function loadSystemInstruction(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'orquestrador/system_instruction.txt'),
    path.resolve(process.cwd(), 'system_instruction.txt'),
    path.resolve(__dirname, '../../system_instruction.txt'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const txt = fs.readFileSync(p, 'utf-8');
        if (txt && txt.trim()) return txt.trim();
      }
    } catch {}
  }
  return null;
}
const SYS_INSTRUCTION = loadSystemInstruction();

function loadPreferences(): { no_emojis?: boolean } {
  const candidates = [
    path.resolve(process.cwd(), 'orquestrador/seeds/preferences.json'),
    path.resolve(process.cwd(), 'seeds/preferences.json'),
    path.resolve(__dirname, '../../seeds/preferences.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf-8');
        const json = JSON.parse(raw || '{}');
        return json || {};
      }
    } catch {}
  }
  return {};
}
const PREFS = loadPreferences();

function isSensitiveMemory(text: string): boolean {
  const t = (text || '').toString();
  const lower = t.toLowerCase();
  if (/\bcpf\b/.test(lower)) return true;
  if (/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(t)) return true; // CPF
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(t)) return true; // email
  if (/(telefone|celular|whats?app|whats)/i.test(t) && /\b\+?\d[\d\s().-]{7,}\b/.test(t)) return true; // phone pattern
  if (/\b(rua|avenida|av\.?|estrada|rodovia|alameda|travessa)\b[^\n]*\b\d{1,5}\b/i.test(t)) return true; // address with number
  if (/\bcep\b|\b\d{5}-?\d{3}\b/i.test(t)) return true; // CEP
  return false;
}

export class NaturalLanguageService {
  async classifyIntent(messages: Message[], specialization?: string): Promise<IntentClassification> {
    const raw = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const last = raw.toLowerCase();
    const tags: string[] = [];
    let intent = 'general_query';
    let needsWebSearch = false;
    let needsComputation = false;
    const reasons: string[] = [];
    const normNoAcc = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    // Local temporal queries (date/time) should NOT use web
    const isLocalTime = (
      /\bque dia e hoje\b/.test(normNoAcc) ||
      /\bdata de hoje\b/.test(normNoAcc) ||
      /\bdia de hoje\b/.test(normNoAcc) ||
      /\bhoje e que dia\b/.test(normNoAcc) ||
      /\bdia da semana\b/.test(normNoAcc) ||
      /\bque horas sao\b/.test(normNoAcc) ||
      /\bque horas\b/.test(normNoAcc) ||
      /\bhora atual\b/.test(normNoAcc) ||
      /\bagora sao que horas\b/.test(normNoAcc)
    );
    if (isLocalTime) {
      tags.push('time');
      reasons.push('pattern:local_time');
    }

    // Discernment: infer topic/role/scope before heuristics
    const analysis = DiscernmentEngine.analyze(raw);
    if (analysis.topic && analysis.topic !== 'general') {
      intent = 'research';
      needsWebSearch = true;
      tags.push(`topic:${analysis.topic}`);
      if (analysis.role) tags.push(`role:${analysis.role}`);
      if (analysis.scope) tags.push(`scope:${analysis.scope}`);
      reasons.push('discernment:topic');
    }

    const webHints = ['hoje','agora','últim','cotação','preço','notícia','lançamento','tendência','atual','atualmente','recente','2024','2025','2026'];
    if (!isLocalTime && webHints.some(h => last.includes(h))) {
      needsWebSearch = true;
      tags.push('web');
      reasons.push('hint:web');
    }
    const officeHints = [
      'quem é','quem e','quem foi','presidente','presidenta','prefeito','prefeita','governador','governadora',
      'senador','senadora','deputado','deputada','ministro','ministra','vereador','vereadora','prefeitura','governo'
    ];
    if (officeHints.some(h => last.includes(h))) {
      needsWebSearch = true;
      intent = 'research';
      tags.push('web');
      reasons.push('pattern:office');
    }
    const calcHints = ['calcule','calcular','somar','subtrair','multiplicar','dividir','juros','parcelas'];
    if (calcHints.some(h => last.includes(h))) {
      needsComputation = true;
      tags.push('calc');
    }
    if (last.includes('plano') || last.includes('planejar') || last.includes('roadmap')) {
      intent = 'planning';
      tags.push('plan');
    }
    if (last.includes('pesquise') || last.includes('busque') || needsWebSearch) {
      intent = 'research';
    }
    if (last.includes('otimize') || last.includes('analise') || last.includes('análise')) {
      intent = 'analysis';
    }

    // Heurística para consultas locais/endereços/negócios → requer web search
    const norm = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const locationTokens = [
      'rua', 'avenida', 'av.', 'rodovia', 'estrada', 'bairro', 'cidade', 'endereco', 'endereço', 'cep',
      'suzano', 'poá', 'poa', 'sao paulo', 'são paulo', 'sp', 'brasil'
    ];
    const businessTokens = [
      'clinica', 'clínica', 'consultorio', 'consultório', 'hospital', 'laboratorio', 'laboratório',
      'loja', 'restaurante', 'empresa', 'escola', 'farmacia', 'farmácia'
    ];
    const developerTokens = [
      'sousa araujo','sousa araújo','tenda','mrv','direcional','cyrela','eztec','trisul','even','gafisa','coelho da fonseca','lopes'
    ];
    const projectTokens = [
      'projeto','projetos','empreendimento','empreendimentos','lançamento','lançamentos','na planta','condominio','condomínio'
    ];
    const questionPatterns = [
      'qual e o nome', 'qual é o nome', 'onde fica', 'que fica na', 'fica na', 'nome da clinica', 'nome da clínica',
      'quem e', 'quem é', 'quem foi'
    ];
    const contactTokens = ['telefone','whatsapp','contato','email','site oficial','site','horário','horario','aberto','fechado'];
    const priceTokens = ['preço','preco','valor','cotação','custa','r$','$'];
    const newsTokens = ['notícia','noticias','notícias','breaking','últimas','ultimas'];
    const hasLocation = locationTokens.some(t => norm.includes(t));
    const hasBusiness = businessTokens.some(t => norm.includes(t));
    const hasDeveloper = developerTokens.some(t => norm.includes(t));
    const hasProjectTerms = projectTokens.some(t => norm.includes(t));
    const hasLocalQ = questionPatterns.some(p => norm.includes(p));
    const needsInfoLookup = contactTokens.some(t => norm.includes(t)) || priceTokens.some(t => norm.includes(t)) || newsTokens.some(t => norm.includes(t));
    if (!needsWebSearch && (hasLocalQ || (hasLocation && hasBusiness))) {
      needsWebSearch = true;
      intent = 'research';
      tags.push('web');
      reasons.push('pattern:local_business');
    }
    // Developer/project queries should use web when dev or location/project terms appear
    if (!needsWebSearch && (hasDeveloper || (hasLocation && hasProjectTerms) || (hasDeveloper && hasProjectTerms))) {
      needsWebSearch = true;
      intent = 'research';
      tags.push('web');
      reasons.push('pattern:developer_project');
    }
    if (!needsWebSearch && needsInfoLookup) {
      needsWebSearch = true;
      intent = 'research';
      tags.push('web');
      reasons.push('pattern:info_lookup');
    }

    const confidence = 0.7 + (needsWebSearch ? 0.15 : 0) + (needsComputation ? 0.05 : 0);
    const result = { intent, confidence: Math.min(confidence, 0.95), tags, needsWebSearch, needsComputation } as IntentClassification;
    try { logger.info({ phase: 'classify.v1', intent: result.intent, needsWebSearch: result.needsWebSearch, needsComputation: result.needsComputation, tags: result.tags, reasons, len: raw.length }); } catch {}
    return result;
  }

  async generateReply(args: {
    messages: Message[];
    context: any;
    classification: IntentClassification;
    notes: string[];
    specialization?: string;
    intermediate?: Record<string, any>;
  }): Promise<string> {
    const lastUser = [...args.messages].reverse().find(m => m.role === 'user')?.content || '';
    const analysis = DiscernmentEngine.analyze(lastUser);

    // Resposta rápida e natural para saudações simples
    const greet = lastUser.trim().toLowerCase();
    const isGreeting = ['oi','ola','olá','bom dia','boa tarde','boa noite','hey','eai','e aí','fala','salve']
      .some(t => greet === t || greet.startsWith(t + ' ') || greet.endsWith(' ' + t));
    if (isGreeting || lastUser.trim().length <= 4) {
      return this.postprocess('Olá! 😊 Como posso ajudar você hoje?');
    }

    // Atender perguntas locais de data/hora sem web/LLM
    const normQ = lastUser.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const askDate = /\b(que dia e hoje|data de hoje|dia de hoje|hoje e que dia|dia da semana)\b/;
    const askTime = /\b(que horas sao|que horas|hora atual|agora sao que horas)\b/;
    if (askDate.test(normQ) || askTime.test(normQ)) {
      const tz = 'America/Sao_Paulo';
      const now = new Date();
      const fmtDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: tz }).format(now);
      const fmtTime = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(now);
      const reply = askTime.test(normQ)
        ? `Agora são ${fmtTime} (BRT).`
        : `Hoje é ${fmtDate}.`;
      try { logger.info({ provider: 'local_time', tz, reply }, 'reply.local_time'); } catch {}
      return this.postprocess(reply);
    }

    const officeAsk = /\b(presidente|presidenta|prefeito|prefeita|governador|governadora|quem\s+(e|é))\b/i.test(lastUser);
    const cityMatch = /(poá|poa|suzano|são paulo|sao paulo)/i.exec(lastUser);
    const citySlug = cityMatch ? cityMatch[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '') : '';
    const cityDomain = citySlug ? `${citySlug}.sp.gov.br` : '';
    const projectAsk = /\b(projeto|projetos|empreendimento|empreendimentos|lançamento|lançamentos|na planta|im[óo]veis?|imoveis|unidades)\b/i.test(lastUser);
    const devMention = /(sousa\s*ara[uú]jo|mrv|tenda|direcional|eztec|cyrela|trisul|even|gafisa|lopes)/i.test(lastUser);
    const healthAsk = /(cl[íi]nica|clinica|hospital|consult[óo]rio|laborat[óo]rio|fisioterapia|odontologia|upa|ubs|pronto\s*socorro)/i.test(lastUser);
    const streetMatch = /(rua|avenida|av\.?|estrada|rodovia|r\.)\s+([^,\n]+?)(?=\s+(em|na|no|,|\-|–|—|\(|$))/i.exec(lastUser);
    const streetPretty = streetMatch ? streetMatch[0].trim() : '';
    const isFollowUpList = /(incluem\s*o\s*que|quais\s+(cl[íi]nicas|clinicas)|lista|quais\s+(s[aã]o\s+)?(as\s+)?(op[cç][õo]es|lugares|nomes)|quero\s+os\s+nomes)/i.test(lastUser);
    const isFollowUpAnother = /(tem\s+outra|mais\s+alguma|outra\s+op[cç][aã]o|mais\s+op[cç][oõ]es|mais\s+uma)/i.test(lastUser);
    // Formatação desejada
    const wantsDetailed = /(mais detalhes|detalhe|detalhado|passo a passo|explique passo a passo|explique em detalhes)/i.test(lastUser);
    const isDecisionConsult = /(invest(imento|ir)|compar(a|ar|ação|acao)|melhor opc(ao|ão)|vale a pena|op(c|ç)oe?s|decidi(r|são)|escolher|estratégia|estrategia|consultoria|comparar im(ó|o)veis?)/i.test(lastUser);
    const isContactQuick = /(telefone|whatsapp|whats|contato|email|site\b|hor(á|a)rio|aberto|fechado|endere(ç|c)o)/i.test(lastUser);
    const isFactualQuick = isContactQuick || /\b(data|hoje|agora)\b/i.test(lastUser);
    const askSources = /(fonte|link|onde\s+(viu|consultar|leu))/i.test(lastUser);
    const brandPresence = analysis && (analysis.topic === 'brand' || analysis.flags?.wantsPresenceCheck);
    const wantsNews = !!analysis?.flags?.wantsNews;
    const contactOrHours = !!(analysis?.flags?.wantsContact || analysis?.flags?.wantsHours);
    const shouldAppendSources = !!(args.classification.needsWebSearch && (officeAsk || isFactualQuick || projectAsk || (healthAsk && !!streetPretty) || brandPresence || wantsNews || askSources));
    const ASK_PERSONALIZATION = process.env.AION_ASK_PERSONALIZATION === 'true';
    const system = [
      SYS_INSTRUCTION || 'Você é o orquestrador AION. Responda em tom natural, direto e conciso (perguntas simples → 1 frase).',
      'Evite criar seções como "Contexto", "Análise", "Recomendações" ou "Próximos passos", a menos que o usuário peça explicitamente.',
      'Nunca revele cadeia de pensamento. Apenas conclusões e orientações práticas quando necessário.',
      'Use tom gentil, acolhedor e profissional. Pode usar 0–1 emoji quando natural. Não use negrito/asteriscos. Não use cabeçalhos com #. Prefira frases curtas.',
      // Regras de formato solicitadas
      'Formato: saudações curtas = 1 frase; fatos rápidos (data/telefone/contato) = 1–2 frases e, se usar web, cite 1–2 fontes; decisões/consultoria = 3–6 frases com opções e um próximo passo; se o usuário pedir mais detalhes/passo a passo, entregue em parágrafos curtos, sem cabeçalhos.',
      'Evite jargões; escreva em pt-BR natural.',
      args.specialization ? `Modo: ${args.specialization}` : undefined,
      args.classification.needsWebSearch ? 'Para perguntas factuais atuais (ex.: "quem é", presidente, prefeito, governador), baseie-se nas fontes do final da resposta. Se não houver fonte confiável, não conclua com certeza.' : undefined,
      analysis && analysis.topic === 'office' && analysis.role === 'presidente' ? 'Para presidente (EUA/BR), não use cidade local e priorize fontes oficiais/confiáveis (ex.: whitehouse.gov, en.wikipedia.org, britannica.com). Cite 1–2 fontes.' : undefined,
      brandPresence ? 'Para checagem de presença de marca/negócio, responda de forma binária (Sim/Não) e cite 1–2 fontes (priorize Google Maps e site oficial). Se não houver confirmação, sugira alternativas locais.' : undefined,
      contactOrHours ? 'Para contato/horários, responda em 1–2 frases; prefira página oficial ou Google Maps. Não use rede social como única fonte.' : undefined,
      wantsNews ? 'Para notícias/atualidade, priorize portais de alta confiabilidade (ex.: g1.globo.com, folha.uol.com.br, estadao.com.br, bbc.com). Limite a 1–2 links.' : undefined,
      healthAsk ? 'Para consultas de saúde, forneça nomes concretos e dados objetivos; evite aconselhamento médico. Prefira site da clínica, Google Maps, Doctoralia ou BoaConsulta.' : undefined,
      'Se não houver fonte confiável, evite concluir e ofereça uma sugestão de busca mais precisa.',
      shouldAppendSources ? 'Ao incluir fontes, liste links no final em "Resultados de pesquisa:" (sem cabeçalhos #).' : undefined,
      officeAsk ? 'Somente afirme o nome de prefeito/presidente se houver fonte oficial do município (.sp.gov.br do município) ou do TSE (tse.jus.br). Caso contrário, informe que precisa de confirmação e apenas liste as fontes.' : undefined,
      projectAsk ? 'Somente cite empreendimentos/projetos se houver página oficial da construtora ou portal confiável (ex.: imovelweb, vivareal). Caso contrário, evite afirmar e apenas liste as fontes.' : undefined,
      healthAsk ? 'Para consultas de saúde/endereços (clínica/hospital), forneça nomes concretos e não cite portais imobiliários (Tenda, Lopes, MRV etc.). Prefira fontes relacionadas à saúde ou mapas/diretórios locais (ex.: site da clínica, Google Maps, Doctoralia, BoaConsulta). Limite-se a 1–2 fontes.' : undefined,
      isDecisionConsult ? 'Para esta pergunta, use 3–6 frases, apresente 2–3 opções e um próximo passo.' : undefined,
      wantsDetailed ? 'O usuário pediu detalhes: explique passo a passo em parágrafos curtos, sem cabeçalhos.' : undefined,
    ].filter(Boolean).join('\n');

    const webItems: Array<{ title: string; url: string; snippet?: string }> =
      (args.intermediate as any)?.agentData?.research?.results || [];
    // For health/street queries, remove real-estate portals to avoid noise
    const badHealth = /(imovelweb|vivareal|lopes|zapimoveis|olx|tenda|mrv|trisul|cyrela|eztec|direcional|even|gafisa)\./i;
    let items = healthAsk ? webItems.filter(r => { try { const h = new URL((r.url||'').toString()).host.replace(/^www\./,''); return !badHealth.test(h); } catch { return true; } }) : webItems;
    // Prioritize hosts depending on intent
    const preferHosts = (arr: typeof items, prefers: string[], demotes: string[] = []) => {
      try {
        const scoreHost = (u: string) => {
          let host = '';
          try { host = new URL((u||'').toString()).host.replace(/^www\./,''); } catch {}
          let s = 0;
          for (const p of prefers) if (host.endsWith(p) || host === p) s += 10;
          for (const d of demotes) if (host.endsWith(d) || host === d) s -= 5;
          return s;
        };
        return [...arr].sort((a,b) => scoreHost(b.url||'') - scoreHost(a.url||''));
      } catch { return arr; }
    };
    if (wantsNews) {
      const trustedNews = ['g1.globo.com','uol.com.br','folha.uol.com.br','estadao.com.br','bbc.com','reuters.com','apnews.com','cnn.com','nytimes.com'];
      items = preferHosts(items, trustedNews);
    }
    if (brandPresence || contactOrHours) {
      const prefer = ['maps.google.com','google.com','g.page','g.co'];
      const demote = ['facebook.com','instagram.com','tiktok.com','x.com','twitter.com'];
      items = preferHosts(items, prefer, demote);
    }
    if (healthAsk) {
      const preferHealth = ['maps.google.com','google.com','g.page','g.co','doctoralia.com.br','doctoralia.com','boaconsulta.com'];
      const demoteHealth = ['facebook.com','instagram.com','x.com','twitter.com','tiktok.com'];
      items = preferHosts(items, preferHealth, demoteHealth);
    }
    // National president: restrict sources to official/trusted
    const isPresidentNational = analysis && analysis.topic === 'office' && analysis.role === 'presidente' && analysis.scope === 'national';
    if (isPresidentNational) {
      const natHosts = ['whitehouse.gov','wikipedia.org','britannica.com','usembassy.gov','state.gov'];
      items = items.filter(r => {
        try {
          const h = new URL((r.url||'').toString()).host.replace(/^www\./,'');
          return natHosts.some(t => h.endsWith(t));
        } catch { return false; }
      });
    }
    const maxSources = (officeAsk || isFactualQuick || projectAsk || (healthAsk && !!streetPretty) || brandPresence || wantsNews) ? Math.min(2, items.length) : Math.min(5, items.length);
    const webContext = items.slice(0, 5).map((r, i) => {
      const t = (r.title || '').toString();
      const u = (r.url || '').toString();
      const s = (r.snippet || '').toString();
      return `${i + 1}. [${t}](${u})${s ? `\n- ${s}` : ''}`;
    }).join('\n');

    function limitResultsSection(text: string, limit: number): string {
      try {
        const lines = text.split(/\r?\n/);
        let idx = lines.findIndex(l => l.replace(/^[ \t]*#{1,6}[ \t]*/, '').trim().toLowerCase().startsWith('resultados de pesquisa'));
        if (idx === -1) return text;
        let kept = 0;
        for (let j = idx + 1; j < lines.length; j++) {
          const raw = lines[j] || '';
          const isBullet = /^\s*-\s+/.test(raw) || /^\s*\d+\.\s+/.test(raw);
          if (isBullet) {
            kept++;
            if (kept > limit) lines[j] = '';
          }
          // Remove label redundante
          if (/^\s*outras fontes\s*:?\s*$/i.test(raw)) lines[j] = '';
        }
        return lines.join('\n').replace(/\n{3,}/g, '\n\n');
      } catch { return text; }
    }

    function stripLeadingGreeting(text: string): string {
      const t = (text || '').trimStart();
      return t.replace(/^(ol[áa]|ola|oi|hey|eai|e\s*a[ií]|salve|fala)[!,.\s-]*\s*/i, '')
              .replace(/^estou aqui para ajudar[.!\s-]*\s*/i, '');
    }

    function extractProjectNames(items: Array<{ title: string; url: string; snippet?: string }>, city: string): string[] {
      const out: string[] = [];
      const seen = new Set<string>();
      const cityRe = city ? new RegExp(city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
      for (const r of items) {
        const t = (r.title || '').toString();
        const u = (r.url || '').toString();
        const s = (r.snippet || '').toString();
        let host = '';
        try { host = new URL(u).host.replace(/^www\./,''); } catch {}
        const base = t.replace(/\s*[|·–—]\s*Sousa\s*Araujo.*$/i, '').trim();
        const candidates = [
          /^(Sou\s+[^|·–—]+|Residencial\s+[^|·–—]+|Special\s+[^|·–—]+|Burle\s+Marx[^|·–—]*)/i.exec(base)?.[0] || base
        ];
        const textAll = `${t} ${s} ${u}`;
        const isDev = /sousa.?araujo/i.test(textAll) || /sousaaraujo\.com\.br$/i.test(host);
        const inCity = cityRe ? cityRe.test(textAll) : true;
        for (const cand of candidates) {
          const name = (cand || '').trim();
          if (!name) continue;
          const key = name.toLowerCase();
          if (!seen.has(key) && (isDev || inCity)) { seen.add(key); out.push(name); }
        }
      }
      return out.slice(0, 12);
    }
    const projectNames = (projectAsk || devMention) ? extractProjectNames(items, cityMatch?.[0] || '') : [];
    const wantsCount = /(quantos|qtd|quantidade|how many)/i.test(lastUser);
    const wantsList = /(incluem\s*o\s*que|quais\s+im[óo]veis|quais\s+imoveis|quais\s+sao\s+os\s+im[óo]veis|quais\s+os\s+im[óo]veis)/i.test(lastUser);

    function extractClinicNames(items: Array<{ title: string; url: string; snippet?: string }>, city: string, street: string): string[] {
      const out: string[] = [];
      const seen = new Set<string>();
      const cityRe = city ? new RegExp(city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
      const streetNorm = street ? street.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : '';
      const streetLikely = streetNorm && streetNorm.replace(/^r\./, 'rua');
      const streetCoreNorm = streetNorm.replace(/^(rua|avenida|av\.?|estrada|rodovia|r\.)\s+/i, '');
      const bad = new Set(['clinica','clínica','clinica medica','clínica médica','hospital','consultorio','consultório','centro medico','centro médico','odontologia','laboratorio','laboratório','fisioterapia','os 10','as 10','top','lista','ranking','guia','melhores']);
      const firstChunk = (s: string) => (s || '').split(/\s*[|·•\-–—:]\s*/)[0].trim();
      const prettify = (s: string) => s.replace(/\s{2,}/g,' ').trim();
      const nameFrom = (t: string) => {
        const m = /(IMOT\s+SPORTS\s+SUZANO|Cl[íi]nica\s+[\p{L}'’\- ]{3,}|Hospital\s+[\p{L}'’\- ]{3,}|Odontologia\s+[\p{L}'’\- ]{3,}|Fisioterapia\s+[\p{L}'’\- ]{3,}|Laborat[óo]rio\s+[\p{L}'’\- ]{3,}|Centro\s+M[ée]dico\s+[\p{L}'’\- ]{3,}|Consult[óo]rio\s+[\p{L}'’\- ]{3,})/iu.exec(t);
        if (m?.[0]) return prettify(m[0]);
        const base = firstChunk(t);
        const baseLc = base.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        if (/^(os|as)\s+\d+\b/i.test(base) || /\b(top|ranking|lista|guia|melhores|mais indicados?)\b/i.test(base)) return '';
        if (base && base.length >= 6 && !bad.has(baseLc)) return base;
        return '';
      };
      for (const r of items) {
        const t = (r.title || '').toString();
        const s = (r.snippet || '').toString();
        const u = (r.url || '').toString();
        const hay = `${t}\n${s}\n${u}`;
        const hayNorm = hay.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const inCity = cityRe ? cityRe.test(hay) : true;
        const onStreet = streetNorm ? (
          hayNorm.includes(streetNorm) ||
          (streetLikely ? hayNorm.includes(streetLikely) : false) ||
          (streetCoreNorm ? hayNorm.includes(streetCoreNorm) : false)
        ) : true;
        if (!inCity || !onStreet) continue;
        if (/^(os|as)\s+\d+\b/i.test(t) || /\b(top|ranking|lista|guia|melhores|mais indicados?)\b/i.test(t)) continue;
        let name = nameFrom(t) || nameFrom(s);
        if (!name) {
          try {
            const host = new URL(u).host.replace(/^www\./,'');
            const guess = host.split('.')[0].replace(/[-_]/g,' ');
            const guessLc = guess.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
            if (guess && guess.length >= 5 && !bad.has(guessLc)) name = guess;
          } catch {}
        }
        if (!name) name = firstChunk(t);
        const key = (name || '').toLowerCase();
        const keyLc = key.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        if (name && !bad.has(keyLc) && !seen.has(key)) { seen.add(key); out.push(prettify(name)); }
      }
      return out.slice(0, 10);
    }
    const clinicNames = (healthAsk || isFollowUpList || isFollowUpAnother) ? extractClinicNames(items, cityMatch?.[0] || '', streetPretty) : [];

    function extractOfficeName(items: Array<{ title: string; url: string; snippet?: string }>, city: string): { name?: string; source?: { title: string; url: string } } {
      const cityNorm = (city || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const banned = /\b(camara|câmara|c[âa]mara|municipal|prefeitura|governo|secretaria|gabinete|portal|transpar[êe]ncia|site\s+oficial)\b/i;

      const isPersonLike = (cand: string): boolean => {
        const x = (cand || '').trim();
        if (!x) return false;
        if (banned.test(x)) return false;
        const parts = x.split(/\s+/).filter(Boolean).filter(p => !/^(da|de|do|dos|das|e)$/i.test(p));
        if (parts.length < 2 || parts.length > 5) return false;
        // Require each token to look like a capitalized name
        const okTokens = parts.every(p => /^[A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ'’\-]{2,}$/.test(p));
        return okTokens;
      };

      const nameFrom = (text: string): string | undefined => {
        // Prefeito: Nome Completo
        const r0 = /prefeit[oa][^A-Za-zÀ-ÖØ-öø-ÿ]{0,12}:?\s+([A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ]+(?:\s+(?:da|de|do|dos|das|e|[A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ]+)){1,4})/;
        const m0 = r0.exec(text);
        if (m0?.[1] && isPersonLike(m0[1])) return m0[1].trim();

        // Prefeito <Nome>
        const r1 = /prefeit[oa][^A-Za-zÀ-ÖØ-öø-ÿ]+([A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ]+(?:\s+(?:da|de|do|dos|das|e|[A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ]+)){1,4})/;
        const m1 = r1.exec(text);
        if (m1?.[1] && isPersonLike(m1[1])) return m1[1].trim();

        // <Nome> ... prefeito
        const r2 = /([A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ]+(?:\s+(?:da|de|do|dos|das|e|[A-ZÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ][A-Za-zÀ-ÖØ-öø-ÿ]+)){1,4}).{0,40}prefeit[oa]/;
        const m2 = r2.exec(text);
        if (m2?.[1] && isPersonLike(m2[1])) return m2[1].trim();
        return undefined;
      };

      const scan = (limitCity: boolean) => {
        for (const r of items.slice(0, 8)) {
          const t = (r.title || '').toString();
          const s = (r.snippet || '').toString();
          const u = (r.url || '').toString();
          const all = `${t}. ${s}`;
          const norm = all.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
          if (limitCity && cityNorm && !norm.includes(cityNorm)) continue;
          const cand = nameFrom(all);
          if (cand) return { name: cand, source: { title: t, url: u } };
        }
        return undefined;
      };
      return scan(true) || scan(false) || {};
    }

    function extractUSPresidentName(items: Array<{ title: string; url: string; snippet?: string }>): { name?: string; source?: { title: string; url: string } } {
      const natHosts = ['whitehouse.gov','wikipedia.org','britannica.com','usembassy.gov','state.gov'];
      const clean = (s: string) => (s || '').replace(/\s{2,}/g,' ').trim();
      const isPerson = (s: string) => /\b[A-Z][A-Za-z'’.\-]{2,}(?:\s+[A-Z][A-Za-z'’.\-]{1,}){1,3}\b/.test(s);
      const fromSnippet = (txt: string) => {
        const m = /(incumbent|current|atual|atualmente|incumbente)\s+(?:president\s+|presidente\s+)?([A-Z][A-Za-z'’.\-]{2,}(?:\s+[A-Z][A-Za-z'’.\-]{1,}){1,3})/i.exec(txt);
        return m?.[2] ? clean(m[2]) : '';
      };
      for (const r of items.slice(0, 8)) {
        const t = (r.title || '').toString();
        const s = (r.snippet || '').toString();
        const u = (r.url || '').toString();
        let host = '';
        try { host = new URL(u).host.replace(/^www\./,''); } catch {}
        if (!natHosts.some(h => host.endsWith(h))) continue;
        if (/wikipedia\.org$/i.test(host)) {
          const titleCand = clean((t.split(' - ')[0] || '').trim());
          if (titleCand && isPerson(titleCand) && !/president of the united states/i.test(titleCand)) {
            return { name: titleCand, source: { title: t, url: u } };
          }
          const snCand = fromSnippet(s);
          if (snCand && isPerson(snCand)) return { name: snCand, source: { title: t, url: u } };
        }
        if (/britannica\.com$/i.test(host)) {
          const titleCand = clean((t.split('|')[0] || '').trim());
          if (titleCand && isPerson(titleCand)) return { name: titleCand, source: { title: t, url: u } };
          const snCand = fromSnippet(s);
          if (snCand && isPerson(snCand)) return { name: snCand, source: { title: t, url: u } };
        }
        if (/whitehouse\.gov$/i.test(host)) {
          const m = /President\s+([A-Z][A-Za-z'’.\-]{2,}(?:\s+[A-Z][A-Za-z'’.\-]{1,}){1,3})/.exec(t) || /President\s+([A-Z][A-Za-z'’.\-]{2,}(?:\s+[A-Z][A-Za-z'’.\-]{1,}){1,3})/.exec(s);
          const cand = m?.[1] ? clean(m[1]) : '';
          if (cand && isPerson(cand)) {
            return { name: cand, source: { title: t, url: u } };
          }
        }
      }
      return {};
    }

    // Memory recall from PipelineEngineV2 (inject only non-sensitive)
    const recallItems: Array<{ text: string; meta?: any; score?: number }> =
      (((args.intermediate as any)?.recall) || []) as any[];
    const nonSensitive = recallItems.filter(r => r && r.text && !isSensitiveMemory(r.text)).slice(0, 2);
    const sensitiveFound = recallItems.some(r => r && r.text && isSensitiveMemory(r.text));
    const recallContext = nonSensitive.slice(0, 2).map((r, i) => {
      const txt = (r.text || '').toString();
      const score = typeof r.score === 'number' ? ` (score=${r.score.toFixed(3)})` : '';
      const trimmed = txt.length > 600 ? `${txt.slice(0, 600)}…` : txt;
      return `${i + 1}.${score}\n${trimmed}`;
    }).join('\n\n');

    const recentTurns = (args.messages || []).slice(-6).map(m => ({ role: m.role, content: String(m.content || '').trim().slice(0, 600) }));
    const recentSummary = recentTurns.length
      ? recentTurns.map(m => `${m.role === 'user' ? 'U' : (m.role === 'assistant' ? 'A' : 'S')}: ${m.content}`).join('\n')
      : '';

    const contextNotes = [
      `Agentes usados: ${(args.intermediate?.agentsRun || []).join(', ') || 'nenhum'}`,
      args.notes.length ? `Notas: ${args.notes.join(' | ')}` : undefined,
      recentSummary ? `Histórico recente (não verbalizar):\n${recentSummary}` : undefined,
      analysis ? `Análise (não verbalizar): topic=${analysis.topic}${analysis.role ? ` role=${analysis.role}` : ''} scope=${analysis.scope}${analysis.city ? ` city=${analysis.city}` : ''}${analysis.country ? ` country=${analysis.country}` : ''}` : undefined,
      // Em consultas de cargo público ou de empreendimentos/projetos, evite memorias para não enviesar fatos
      nonSensitive.length && !(officeAsk || projectAsk) ? `Memórias relevantes (não verbalizar):\n${recallContext}` : undefined,
      items.length ? `Resultados de pesquisa (top ${Math.min(5, items.length)}):\n${webContext}` : undefined,
    ].filter(Boolean).join('\n');

    const apiKey = process.env.AIGATEWAY_API_KEY;
    const url = process.env.AIGATEWAY_URL;
    const model = process.env.AIGATEWAY_MODEL || 'google/gemini-2.5-flash';

    if (apiKey && url) {
      try {
        const composedSystem = contextNotes && contextNotes.trim()
          ? `${system}\n\n[Notas de contexto - não verbalizar como seções]\n${contextNotes}`
          : system;
        const chatMessages = [
          { role: 'system', content: composedSystem },
          ...recentTurns.map(m => ({ role: m.role, content: m.content }))
        ];
        const resp = await post<any>(url, {
          model,
          messages: chatMessages,
          stream: false
        }, {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        });
        const content = resp?.choices?.[0]?.message?.content || resp?.choices?.[0]?.delta?.content;
        const text = typeof content === 'string' ? content.trim() : '';
        const insufficient = !text || text.length < 20 || /não sei|não posso|sem dados|desculp/i.test(text);
        if (!insufficient) {
          try { logger.info({ provider: 'ai_gateway', model, appendedSources: !!(args.classification.needsWebSearch && items.length) }, 'reply.ai_gateway.ok'); } catch {}
          let out = stripLeadingGreeting(text);
          const hasResultsSection = /resultados de pesquisa/i.test(out);
          if (shouldAppendSources && items.length && !hasResultsSection) {
            const extra = [
              '\n\nResultados de pesquisa:',
              ...items.slice(0, maxSources).map((r, i) => `- ${i + 1}. [${r.title}](${r.url})`)
            ].join('\n');
            out = `${out}${extra}`;
          }
          if (ASK_PERSONALIZATION && sensitiveFound && !(officeAsk || projectAsk)) {
            out = `${out}\n\nPosso usar dados pessoais salvos para personalizar a resposta?`;
          }
          if ((projectAsk || devMention) && projectNames.length) {
            const cityPretty = cityMatch?.[0] || 'Suzano';
            const devLabel = /sousa\s*ara[uú]jo/i.test(lastUser) ? ' da Sousa Araújo' : '';
            if (wantsCount) {
              const list = projectNames.map(n => `- ${n}`).join('\n');
              out = [`Encontrei ${projectNames.length} empreendimentos${devLabel} em ${cityPretty}:`, list].join('\n');
            } else if (wantsList) {
              const list = projectNames.map(n => `- ${n}`).join('\n');
              out = [`Projetos${devLabel} em ${cityPretty}:`, list].join('\n');
            } else {
              const hasAny = projectNames.some(n => out.toLowerCase().includes(n.toLowerCase()));
              if (!hasAny) {
                const list = projectNames.map(n => `- ${n}`).join('\n');
                out = [`Projetos em ${cityPretty}:`, list, '', out].join('\n');
              }
            }
          }
          // Clinics by street: answer concretely with names
          if ((healthAsk || isFollowUpList || isFollowUpAnother) && streetPretty && clinicNames.length) {
            const cityPretty = cityMatch?.[0] || '';
            if (isFollowUpAnother && clinicNames.length >= 2) {
              out = `${clinicNames[1]} fica na ${streetPretty}${cityPretty ? `, ${cityPretty}` : ''}.`;
            } else {
              out = `${clinicNames[0]} fica na ${streetPretty}${cityPretty ? `, ${cityPretty}` : ''}.`;
            }
          }
          // Guard: office assertions require official sources
          if (officeAsk) {
            const hasOfficialMun = cityDomain && items.some(w => { try { const host = new URL(w.url || '').host.replace(/^www\./,''); return host === cityDomain || host.endsWith('.' + cityDomain); } catch { return false; } });
            const cityPretty = cityMatch?.[0] || '';
            const cityNorm = cityPretty ? cityPretty.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : '';
            const hasTSEForCity = items.some(w => {
              try {
                const host = new URL(w.url || '').host;
                const txt = `${w.title || ''} ${w.snippet || ''} ${w.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
                return /tse\.jus\.br$/i.test(host) && (!cityNorm || txt.includes(cityNorm));
              } catch { return false; }
            });
            const hasTREForCity = items.some(w => {
              try {
                const host = new URL(w.url || '').host;
                const txt = `${w.title || ''} ${w.snippet || ''} ${w.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
                return /tre-\w+\.jus\.br$/i.test(host) && (!cityNorm || txt.includes(cityNorm));
              } catch { return false; }
            });
            const hasIBGEForCity = items.some(w => {
              try {
                const host = new URL(w.url || '').host;
                const txt = `${w.title || ''} ${w.snippet || ''} ${w.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
                return /ibge\.gov\.br$/i.test(host) && (!cityNorm || txt.includes(cityNorm));
              } catch { return false; }
            });
            const trustedCommon = ['wikipedia.org','g1.globo.com','uol.com.br','folha.uol.com.br','estadao.com.br'];
            const trustedNat = ['whitehouse.gov','wikipedia.org','britannica.com','usembassy.gov','state.gov'];
            const trusted = isPresidentNational ? trustedNat : trustedCommon;
            const hasTrusted = items.some(w => {
              try {
                const host = new URL(w.url || '').host.replace(/^www\./,'');
                const txt = `${w.title || ''} ${w.snippet || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
                return trusted.some(t => host.endsWith(t)) && (!cityNorm || txt.includes(cityNorm));
              } catch { return false; }
            });
            const hasOfficial = hasOfficialMun || hasTSEForCity || hasTREForCity || hasIBGEForCity || hasTrusted;
            if (!hasOfficial) {
              out = ['Não consegui confirmar em fonte oficial agora.','Resultados de pesquisa:',...items.slice(0, Math.max(1, Math.min(2, items.length))).map((r,i)=>`- ${i+1}. [${r.title}](${r.url})`)].join('\n');
            } else {
              if (isPresidentNational) {
                const extNat = extractUSPresidentName(items);
                const nameNat = extNat.name;
                const uncertainNat = /não há informações|não consegui confirmar|infelizmente/i.test(out);
                const alreadyHasNat = nameNat ? new RegExp(nameNat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(out) : false;
                if (nameNat && (uncertainNat || !alreadyHasNat)) {
                  const picks: Array<{ title: string; url: string }> = [];
                  if (extNat.source) picks.push(extNat.source);
                  for (const r of items) {
                    if (picks.length >= Math.max(1, maxSources)) break;
                    const url = (r.url || '').toString();
                    if (extNat.source && url === extNat.source.url) continue;
                    picks.push({ title: r.title, url });
                  }
                  const base = `${nameNat} é o presidente dos Estados Unidos.`;
                  if (shouldAppendSources && picks.length) {
                    const extra = ['\n\nResultados de pesquisa:', ...picks.slice(0, maxSources).map((r,i)=>`- ${i+1}. [${r.title}](${r.url})`)].join('\n');
                    out = base + extra;
                  } else {
                    out = base;
                  }
                }
              } else {
                const cityPretty = cityMatch?.[0] || '';
                const ext = extractOfficeName(items, cityPretty);
                const name = ext.name;
                const uncertain = /não há informações|não consegui confirmar|infelizmente/i.test(out);
                const alreadyHas = name ? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(out) : false;
                if (name && (uncertain || !alreadyHas)) {
                  const picks: Array<{ title: string; url: string }> = [];
                  if (ext.source) picks.push(ext.source);
                  for (const r of items) {
                    if (picks.length >= Math.max(1, maxSources)) break;
                    const url = (r.url || '').toString();
                    if (ext.source && url === ext.source.url) continue;
                    picks.push({ title: r.title, url });
                  }
                  const base = `${name} é o prefeito de ${cityPretty}.`;
                  if (shouldAppendSources && picks.length) {
                    const extra = ['\n\nResultados de pesquisa:', ...picks.slice(0, maxSources).map((r,i)=>`- ${i+1}. [${r.title}](${r.url})`)].join('\n');
                    out = base + extra;
                  } else {
                    out = base;
                  }
                }
              }
            }
          }
          // Enforce cap on results section
          if (shouldAppendSources && maxSources >= 1) out = limitResultsSection(out, maxSources);
          return this.postprocess(out);
        }
        try { logger.warn({ provider: 'ai_gateway', reason: 'insufficient' }, 'reply.ai_gateway.insufficient'); } catch {}
      } catch {}
    }

    try {
      const txt = await LLMFunnelService.generate({ system, user: lastUser, contextNotes });
      if (txt && txt.trim()) {
        let t = stripLeadingGreeting(txt.trim());
        try { logger.info({ provider: 'llm_funnel', appendedSources: !!(args.classification.needsWebSearch && webItems.length) }, 'reply.llm_funnel.ok'); } catch {}
        const hasResultsSection = /resultados de pesquisa/i.test(t);
        if (shouldAppendSources && webItems.length && !hasResultsSection) {
          const extra = [
            '\n\nResultados de pesquisa:',
            ...webItems.slice(0, maxSources).map((r, i) => `- ${i + 1}. [${r.title}](${r.url})`)
          ].join('\n');
          t = `${t}${extra}`;
        }
        if (ASK_PERSONALIZATION && sensitiveFound && !(officeAsk || projectAsk)) {
          t = `${t}\n\nPosso usar dados pessoais salvos para personalizar a resposta?`;
        }
        if ((projectAsk || devMention) && projectNames.length) {
          const cityPretty = cityMatch?.[0] || 'Suzano';
          const devLabel = /sousa\s*ara[uú]jo/i.test(lastUser) ? ' da Sousa Araújo' : '';
          if (wantsCount) {
            const list = projectNames.map(n => `- ${n}`).join('\n');
            t = [`Encontrei ${projectNames.length} empreendimentos${devLabel} em ${cityPretty}:`, list].join('\n');
          } else if (wantsList) {
            const list = projectNames.map(n => `- ${n}`).join('\n');
            t = [`Projetos${devLabel} em ${cityPretty}:`, list].join('\n');
          } else {
            const hasAny = projectNames.some(n => t.toLowerCase().includes(n.toLowerCase()));
            if (!hasAny) {
              const list = projectNames.map(n => `- ${n}`).join('\n');
              t = [`Projetos em ${cityPretty}:`, list, '', t].join('\n');
            }
          }
        }
        // Clinics by street: answer concretely with names
        if ((healthAsk || isFollowUpList || isFollowUpAnother) && streetPretty && clinicNames.length) {
          const cityPretty = cityMatch?.[0] || '';
          if (isFollowUpAnother && clinicNames.length >= 2) {
            t = `${clinicNames[1]} fica na ${streetPretty}${cityPretty ? `, ${cityPretty}` : ''}.`;
          } else {
            t = `${clinicNames[0]} fica na ${streetPretty}${cityPretty ? `, ${cityPretty}` : ''}.`;
          }
        }
        // Guard: office assertions require official sources
        if (officeAsk) {
          const hasOfficialMun = cityDomain && webItems.some(w => { try { const host = new URL(w.url || '').host.replace(/^www\./,''); return host === cityDomain || host.endsWith('.' + cityDomain); } catch { return false; } });
          const cityPretty = cityMatch?.[0] || '';
          const cityNorm = cityPretty ? cityPretty.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : '';
          const hasTSEForCity = webItems.some(w => {
            try {
              const host = new URL(w.url || '').host;
              const txt = `${w.title || ''} ${w.snippet || ''} ${w.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
              return /tse\.jus\.br$/i.test(host) && (!cityNorm || txt.includes(cityNorm));
            } catch { return false; }
          });
          const hasTREForCity = webItems.some(w => {
            try {
              const host = new URL(w.url || '').host;
              const txt = `${w.title || ''} ${w.snippet || ''} ${w.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
              return /tre-\w+\.jus\.br$/i.test(host) && (!cityNorm || txt.includes(cityNorm));
            } catch { return false; }
          });
          const hasIBGEForCity = webItems.some(w => {
            try {
              const host = new URL(w.url || '').host;
              const txt = `${w.title || ''} ${w.snippet || ''} ${w.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
              return /ibge\.gov\.br$/i.test(host) && (!cityNorm || txt.includes(cityNorm));
            } catch { return false; }
          });
          const trustedCommon = ['wikipedia.org','g1.globo.com','uol.com.br','folha.uol.com.br','estadao.com.br'];
          const trustedNat = ['whitehouse.gov','wikipedia.org','britannica.com','usembassy.gov','state.gov'];
          const trusted = isPresidentNational ? trustedNat : trustedCommon;
          const hasTrusted = webItems.some(w => {
            try {
              const host = new URL(w.url || '').host.replace(/^www\./,'');
              const txt = `${w.title || ''} ${w.snippet || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
              return trusted.some(t => host.endsWith(t)) && (!cityNorm || txt.includes(cityNorm));
            } catch { return false; }
          });
          const hasOfficial = hasOfficialMun || hasTSEForCity || hasTREForCity || hasIBGEForCity || hasTrusted;
          if (!hasOfficial) {
            t = ['Não consegui confirmar em fonte oficial agora.','Resultados de pesquisa:',...webItems.slice(0,5).map((r,i)=>`- ${i+1}. [${r.title}](${r.url})`)].join('\n');
          } else {
            if (isPresidentNational) {
              const extNat = extractUSPresidentName(webItems);
              const nameNat = extNat.name;
              const uncertainNat = /não há informações|não consegui confirmar|infelizmente/i.test(t);
              const alreadyHasNat = nameNat ? new RegExp(nameNat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(t) : false;
              if (nameNat && (uncertainNat || !alreadyHasNat)) {
                const picks: Array<{ title: string; url: string }> = [];
                if (extNat.source) picks.push(extNat.source);
                for (const r of webItems) {
                  if (picks.length >= Math.max(1, maxSources)) break;
                  const url = (r.url || '').toString();
                  if (extNat.source && url === extNat.source.url) continue;
                  picks.push({ title: r.title, url });
                }
                const base = `${nameNat} é o presidente dos Estados Unidos.`;
                if (shouldAppendSources && picks.length) {
                  const extra = ['\n\nResultados de pesquisa:', ...picks.slice(0, maxSources).map((r,i)=>`- ${i+1}. [${r.title}](${r.url})`)].join('\n');
                  t = base + extra;
                } else {
                  t = base;
                }
              }
            } else {
              const cityPretty = cityMatch?.[0] || '';
              const ext = extractOfficeName(webItems, cityPretty);
              const name = ext.name;
              const uncertain = /não há informações|não consegui confirmar|infelizmente/i.test(t);
              const alreadyHas = name ? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(t) : false;
              if (name && (uncertain || !alreadyHas)) {
                const picks: Array<{ title: string; url: string }> = [];
                if (ext.source) picks.push(ext.source);
                for (const r of webItems) {
                  if (picks.length >= Math.max(1, maxSources)) break;
                  const url = (r.url || '').toString();
                  if (ext.source && url === ext.source.url) continue;
                  picks.push({ title: r.title, url });
                }
                const base = `${name} é o prefeito de ${cityPretty}.`;
                if (shouldAppendSources && picks.length) {
                  const extra = ['\n\nResultados de pesquisa:', ...picks.slice(0, maxSources).map((r,i)=>`- ${i+1}. [${r.title}](${r.url})`)].join('\n');
                  t = base + extra;
                } else {
                  t = base;
                }
              }
            }
          }
        }
        if (shouldAppendSources && maxSources >= 1) t = limitResultsSection(t, maxSources);
        return this.postprocess(t);
      }
    } catch {}

    if (webItems.length) {
      const top = webItems[0];
      try { logger.info({ provider: 'web_only', results: webItems.length }, 'reply.web_only.ok'); } catch {}
      const lines = [
        'Resultados de pesquisa:',
        `Possível resposta com base na pesquisa: ${top.title}`,
        top.url ? `Fonte: [link](${top.url})` : undefined,
        webItems.length > 1 && maxSources > 1 ? 'Outras fontes:' : undefined,
        ...webItems.slice(1, Math.min(maxSources, webItems.length)).map((r, i) => `- [${r.title}](${r.url})`)
      ].filter(Boolean) as string[];
      return this.postprocess(lines.join('\n'));
    }

    // Não há resultados web, mas há necessidade de busca → sugerir query curta (refined/alt)
    if (args.classification.needsWebSearch) {
      const researchData = ((args.intermediate as any)?.agentData?.research) || {};
      const recQ = researchData.recommendedQuery || researchData.refined || '';
      const altQ = researchData.alt || '';
      const suggestions: string[] = [];
      if (recQ) suggestions.push(`Sugestão de busca: ${recQ}`);
      if (altQ && altQ !== recQ) suggestions.push(`Alternativa: ${altQ}`);
      if (suggestions.length) {
        try { logger.info({ provider: 'suggest_query', recQ, altQ }, 'reply.query_recommendation'); } catch {}
        return this.postprocess(suggestions.join('\n'));
      }
    }

    const parts: string[] = [];
    parts.push('Certo.');
    if (args.classification.needsWebSearch) {
      parts.push('Posso pesquisar fontes atualizadas se você quiser.');
    }
    parts.push('Diga exatamente o que você precisa e eu resolvo.');
    try { logger.warn({ provider: 'generic_fallback' }, 'reply.generic_fallback'); } catch {}
    return this.postprocess(parts.join(' '));
  }

  preprocessMessages(messages: Message[]): Message[] {
    return messages.map(m => ({ ...m, content: m.content.trim() }));
  }

  postprocess(text: string): string {
    let out = text || '';
    // Convert markdown headings to plain lines (keep content)
    out = out.replace(/^[ \t]*#{1,6}[ \t]*([^\n]+)\s*$/gm, '$1');
    // Normalize bullets '*' and '•' at start of line to '- '
    out = out.replace(/^\s*\*\s+/gm, '- ');
    out = out.replace(/^\s*•\s+/gm, '- ');
    // Remove all remaining asterisks
    out = out.replace(/\*/g, '');
    // Remove filler intros
    out = out.replace(/^\s*claro,?\s+posso te ajudar!?\s*/i, '');
    // Remove filler intros
    out = out.replace(/^(de acordo com as informa[cç][õo]es (encontradas na web|que? (encontrei|localizei))[,\s]*)/i, '');
    out = out.replace(/^(de acordo com a pesquisa que realizei[,\s]*)/i, '');
    out = out.replace(/^(voc[eê] est[aá] procurando saber[^.]*\.\s*)/i, '');
    // Remove research preambles
    out = out.replace(/^\s*de acordo com os resultados de pesquisa[:,]?\s*/i, '');
    out = out.replace(/^\s*com base\s+(nos|na)\s+(resultados|pesquisa)[:,]?\s*/i, '');
    out = out.replace(/^\s*(algumas\s+(delas|op[cç][oõ]es)\s+(incluem|s[aã]o)|entre\s+elas)\s*:\s*/i, '');
    out = out.replace(/^\s*(h[áa]|existem)\s+(v[áa]rias|algumas)\s+op[cç][oõ]es\s*:?/i, '');
    // Canonicalize search result bullets: "- 1. [Title](URL)" or "- [Title](URL)" → "- Title — [link](URL)"
    out = out.replace(/^\s*-\s*(?:\d+\.\s*)?\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*$/gm, (_m, t, u) => `- ${t} — [link](${u})`);
    // Collapse duplicate "Resultados de pesquisa" headings, keep first and normalize label
    {
      const lines = out.split(/\r?\n/);
      let found = false;
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i] || '';
        const normalized = raw.replace(/^[ \t]*#{1,6}[ \t]*/,'').trim().toLowerCase();
        if (normalized.startsWith('resultados de pesquisa')) {
          if (!found) {
            lines[i] = 'Resultados de pesquisa:';
            found = true;
          } else {
            lines[i] = '';
          }
        }
      }
      out = lines.join('\n');
    }
    // Compact excess blank lines
    out = out.replace(/\n{3,}/g, '\n\n');
    // Optionally strip emojis if preferences require
    const noEmojis = !!PREFS?.no_emojis;
    if (noEmojis) {
      try {
        // Remove most pictographic emojis
        out = out.replace(/\p{Extended_Pictographic}/gu, '');
      } catch {
        // Fallback basic ranges
        out = out.replace(/[\u{1F300}-\u{1FAFF}\u{1F600}-\u{1F64F}\u{2600}-\u{27BF}]/gu, '');
      }
    }
    return out.trim();
  }
}
