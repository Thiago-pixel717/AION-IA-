export type IntentionType =
  | "factual"
  | "consulta"
  | "saudacao"
  | "autoridade"
  | "contato"
  | "cotacao"
  | "decisao"
  | "passo-a-passo"
  | "ambigua";

export interface IntentionResult {
  type: IntentionType;
  needsWeb: boolean;
  confidence: number; // 0..1
  reasons?: string[];
}

function normNoAcc(s: string) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function isGreeting(t: string) {
  const x = t.trim().replace(/[!.?…\]\[;:,\s]+$/g, "");
  const greetings = ["oi","ola","olá","bom dia","boa tarde","boa noite","hey","eai","e ai","e aí","salve","fala"];
  return greetings.some(g => x === g || x.startsWith(g + " ") || x.endsWith(" " + g));
}

export function classifyIntention(userText: string, opts?: { history?: string[] }): IntentionResult {
  const raw = userText || "";
  const t = raw.toLowerCase();
  const n = normNoAcc(raw);
  const reasons: string[] = [];
  const historyText = Array.isArray(opts?.history) ? opts?.history.map((s) => String(s || '')).join(' \n ') : '';
  const historyNorm = normNoAcc(historyText);
  const trimmed = raw.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const isShortFollowUp = wordCount > 0 && wordCount <= 6;
  const followUpMarker = /^(e\b|e\s+(o|a|os|as)\b|e\s+(o|a)\s+de\b|e\s+(do|da|dos|das)\b|e\s+(em|no|na)\b)/i.test(trimmed);
  const placeToken = /(poa|poá|suzano|guarulhos|sao paulo|são paulo|\bsp\b|brasil|rua|avenida|av\.|bairro|cep)/i.test(n);
  const nFollow = n.replace(/[!?.,;:]+/g, '').trim();
  const isPlaceOnlyFollowUp =
    /^(poa|suzano|guarulhos|sao paulo|sp)$/.test(nFollow) ||
    /^(de|do|da|em|no|na)\s+(poa|suzano|guarulhos|sao paulo|sp)$/.test(nFollow);
  const isWhQuestion = /^(e\s+)?(onde|quando|quem|qual|quais|quanto|quantos|quanta|quantas|como|por\s+que|porque|pq|o\s+que|que)\b/i.test(trimmed);
  const hasRealEstateSignal = /\b(imovel|imóveis|imoveis|apartamento|apto|casa|terreno|lote|alugar|aluguel|comprar|compra|vender|venda|condominio|condomínio|empreendimento|lancamento|lançamento|imobiliaria|imobiliária|corretor)\b/i.test(raw);

  if (historyNorm && !isGreeting(t) && isShortFollowUp && (followUpMarker || isPlaceOnlyFollowUp) && !isWhQuestion && !hasRealEstateSignal) {
    if (/(telefone|whatsapp|whats\b|contato|email|site\b|endereco|endereço|horario|horário|abre|abrem|fecha|fecham|funciona|atendimento|expediente|aberto|fechado)\b/i.test(raw)) {
      return { type: "contato", needsWeb: true, confidence: 0.8, reasons: ["follow_up_context"] };
    }
    if (/(cotacao|cotação|dolar|dólar|preco|preço|valor|custa)\b/i.test(raw)) {
      return { type: "cotacao", needsWeb: true, confidence: 0.78, reasons: ["follow_up_context"] };
    }
    if (/(prefeito|prefeita|prefeitura|presidente|governador|governadora)\b/i.test(raw)) {
      return { type: "autoridade", needsWeb: true, confidence: 0.8, reasons: ["follow_up_context"] };
    }

    if (/(telefone|whatsapp|whats\b|contato|email|site\b|endereco|endereço|horario|horário|abre|abrem|fecha|fecham|funciona|atendimento|expediente|aberto|fechado)\b/i.test(historyNorm)) {
      return { type: "contato", needsWeb: true, confidence: 0.78, reasons: ["follow_up_context"] };
    }
    if (/(prefeito|prefeita|prefeitura|presidente|governador|governadora)\b/i.test(historyNorm)) {
      return { type: "autoridade", needsWeb: true, confidence: 0.82, reasons: ["follow_up_context"] };
    }
    if (/(cotacao|cotação|dolar|dólar|preco|preço|valor|custa)\b/i.test(historyNorm)) {
      return { type: "cotacao", needsWeb: true, confidence: 0.75, reasons: ["follow_up_context"] };
    }
  }

  // Saudação
  if (isGreeting(t)) {
    return { type: "saudacao", needsWeb: false, confidence: 0.95, reasons: ["greeting"] };
  }

  // Tempo local (não usar web)
  const nClean = n.replace(/[!?.,;:]+/g, '').trim();
  const localTime =
    /\bque\s+horas(\s+(sao|e))?(\s+agora)?\s*$/.test(nClean) ||
    /\bqual\s+(e\s+)?a\s+hora(\s+agora)?\s*$/.test(nClean) ||
    /\bhora\s+(atual|agora)\s*$/.test(nClean) ||
    /\bagora\s+sao\s+que\s+horas\s*$/.test(nClean) ||
    /\b(que\s+dia\s+e\s+hoje|data\s+de\s+hoje|dia\s+de\s+hoje|hoje\s+e\s+que\s+dia|dia\s+da\s+semana)\s*$/.test(nClean);
  if (localTime) {
    return { type: "factual", needsWeb: false, confidence: 0.95, reasons: ["local_time"] };
  }

  const creativeVerb = /\b(escreva|redija|crie|invente|gere|fa[cç]a|faz|monte|conte)\b/i.test(raw);
  const creativeFormat = /\b(piada|piadinha|poema|meme|roteiro|legenda|post|slogan|copy)\b/i.test(raw);
  const storyRequest = /\bconte\b/i.test(t) && /\b(historia|história)\b/i.test(raw);
  const draftMessage = /\b(email|e-mail|mensagem|carta)\b/i.test(raw) && /\b(pra|para|pro|pros|pras|a|ao|aos)\b/i.test(t);
  if (!isWhQuestion && ((creativeVerb && creativeFormat) || storyRequest || (creativeVerb && draftMessage))) {
    return { type: "consulta", needsWeb: false, confidence: 0.64, reasons: ["creative"] };
  }

  // Autoridade pública
  if (/(prefeito|prefeita|presidente|presidenta|governador|governadora|quem\s+(e|é)\s+o\s+prefeito|quem\s+(e|é)\s+a\s+prefeita)/i.test(raw)) {
    return { type: "autoridade", needsWeb: true, confidence: 0.9, reasons: ["office"] };
  }

  // Contato (telefone, email, site, endereço, horário)
  if (/(telefone|whatsapp|whats|contato|email|site\b|endereco|endereço|horario|horário|aberto|fechado|abre|abrem|fecha|fecham|funciona|atendimento|expediente)/i.test(raw)) {
    return { type: "contato", needsWeb: true, confidence: 0.88, reasons: ["contact"] };
  }

  // Cotação / preço
  if (/(cotacao|cotação|dolar|dólar)\b/i.test(raw) || /(preco|preço|valor|custo)\b/i.test(raw) || /\bcusta(m)?\b/i.test(raw)) {
    return { type: "cotacao", needsWeb: true, confidence: 0.85, reasons: ["pricing"] };
  }

  // Passo a passo
  if (/(passo a passo|explique passo a passo|em detalhes|tutorial|como fazer)/i.test(raw)) {
    return { type: "passo-a-passo", needsWeb: /hoje|agora|noticia|lançamento/i.test(raw), confidence: 0.8, reasons: ["step_by_step"] };
  }

  // Decisão / consultoria
  if (/(invest(imento|ir)|compar(a|ar|acao|ação)|melhor opc(ao|ão)|vale a pena|decis(ao|ão)|escolher|estrategia|estratégia|consultoria)/i.test(raw)) {
    return { type: "decisao", needsWeb: /(hoje|agora|preco|preço|cotacao|cotação|telefone|lançamento)/i.test(raw), confidence: 0.78, reasons: ["decision"] };
  }

  const entertainmentTopic = /(filme|série|serie|música|musica|anime|jogo|game|livro|podcast|novela)\b/i.test(raw);
  if (entertainmentTopic && !/(hoje|agora|atual|ultim|últim|recente|\b2024\b|\b2025\b|\b2026\b|noticia|notícia)/i.test(raw)) {
    const wantsWhereToWatch = /^(onde|aonde)\s+(assistir|ver|encontrar)\b/.test(t.trim()) || /\b(onde|aonde)\s+assistir\b/.test(t) || /\b(netflix|prime video|amazon prime|hbo|max|disney|globoplay|star\+|apple tv)\b/.test(t);
    const wantsRecommendation = /\b(melhor(es)?|recomende|indique|sugira|top|lista|ranking)\b/.test(t) || /\bo que\s+(assistir|ver)\b/.test(t);
    if (wantsRecommendation) {
      return { type: "consulta", needsWeb: false, confidence: 0.62, reasons: ["entertainment"] };
    }
    if (!isWhQuestion && !wantsWhereToWatch) {
      return { type: "consulta", needsWeb: false, confidence: 0.6, reasons: ["entertainment"] };
    }
  }

  if (/(idade\b|quantos\s+anos\b|biografia\b|hist[oó]ria\s+(do|da|de)\b)/i.test(raw)) {
    return { type: "factual", needsWeb: true, confidence: 0.72, reasons: ["people_fact"] };
  }

  if (/(torcida\b|time\b|clube\b|fundac[aã]o\b|fundado\b|fundou\b|criou\b|cri[aã]c[aã]o\b)/i.test(raw) || /(em\s+que\s+ano\b|em\s+qual\s+ano\b|que\s+ano\b|qual\s+ano\b)/i.test(n)) {
    return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["org_or_year_fact"] };
  }

  const realEstateKeywords = [
    'imovel','imoveis','apartamento','apto','casa','terreno','lote','aluguel','alugar','venda','vender','compra','comprar','investimento imobiliario',
    'corretor','imobiliaria','construtora','incorporadora','bairro','regiao','zona',
    'preco','valor','cotacao','valorizacao','desvalorizacao','lancamento','empreendimento','condominio','residencial',
    'metragem','quartos','suite','vaga','garagem'
  ];
  if (realEstateKeywords.some((k) => n.includes(k))) {
    return { type: "consulta", needsWeb: true, confidence: 0.75, reasons: ["real_estate"] };
  }

  const q = n.trim();
  if (q.startsWith('quando ') || q.includes(' quando ')) return { type: "factual", needsWeb: true, confidence: 0.75, reasons: ["when"] };
  if (q.startsWith('onde ') || q.includes(' onde ')) return { type: "factual", needsWeb: true, confidence: 0.75, reasons: ["where"] };
  if (q.startsWith('quem ') || q.includes(' quem ')) return { type: "factual", needsWeb: true, confidence: 0.75, reasons: ["who"] };
  if (/qual (foi|e|é|sera|será|era) (o|a) /.test(q)) return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["which_fact"] };
  if (q.startsWith('quanto ') || q.includes(' quanto ')) return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["how_much"] };
  if (q.startsWith('quantos ') || q.includes(' quantos ')) return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["how_many"] };

  if (/(atual|atualmente|neste momento|este ano|este mes|este mês|esta semana|recente|recentemente|ultim|últim|\b2024\b|\b2025\b|\b2026\b|noticia|notícia|noticias|notícias|aconteceu|acontecendo|horario|horário|clima|tempo|temperatura|previsao|previsão|evento|resultado|placar|vencedor)/i.test(raw)) {
    return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["current_data"] };
  }

  if (/(nasceu|morreu|faleceu|criou|inventou|descobriu|fundou|construiu|aconteceu|ocorreu|ganhou|venceu)\b/i.test(raw)) {
    return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["historical"] };
  }

  const words = (raw || '').split(/\s+/);
  const hasProperNoun = words.some((word, index) => index !== 0 && /[A-ZÀ-ÖØ-Þ]/.test(word));
  if (hasProperNoun) {
    return { type: "factual", needsWeb: true, confidence: 0.6, reasons: ["proper_noun"] };
  }

  // Factual genérica e consultas
  const hasTemporal = /(hoje|agora|atual|ultim|últim|recente|2024|2025|2026)/i.test(raw);
  const hasPlace = /(poa|poá|suzano|sao paulo|são paulo|sp|brasil|rua|avenida|av\.|bairro|cep)/i.test(n);
  if (hasTemporal || hasPlace) {
    return { type: "factual", needsWeb: true, confidence: 0.7, reasons: ["temporal_or_place"] };
  }

  // Ambiguidade (curto e sem substantivos chaves)
  if (raw.trim().split(/\s+/).length <= 2) {
    return { type: "ambigua", needsWeb: false, confidence: 0.4, reasons: ["short_ambiguous"] };
  }

  // Consulta genérica
  return { type: "consulta", needsWeb: /pesquise|buscar|procure|fonte|link/i.test(raw), confidence: 0.65, reasons };
}
