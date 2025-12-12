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
  const x = t.trim();
  const greetings = ["oi","ola","olá","bom dia","boa tarde","boa noite","hey","eai","e aí","salve","fala"];
  return greetings.some(g => x === g || x.startsWith(g + " ") || x.endsWith(" " + g));
}

export function classifyIntention(userText: string, opts?: { history?: string[] }): IntentionResult {
  const raw = userText || "";
  const t = raw.toLowerCase();
  const n = normNoAcc(raw);
  const reasons: string[] = [];

  // Saudação
  if (isGreeting(t) || raw.trim().length <= 4) {
    return { type: "saudacao", needsWeb: false, confidence: 0.95, reasons: ["greeting"] };
  }

  // Tempo local (não usar web)
  const localTime = /(que dia e hoje|data de hoje|dia de hoje|hoje e que dia|dia da semana|que horas sao|que horas|hora atual|agora sao que horas)/.test(n);
  if (localTime) {
    return { type: "factual", needsWeb: false, confidence: 0.95, reasons: ["local_time"] };
  }

  // Autoridade pública
  if (/(prefeito|prefeita|presidente|presidenta|governador|governadora|quem\s+(e|é)\s+o\s+prefeito|quem\s+(e|é)\s+a\s+prefeita)/i.test(raw)) {
    return { type: "autoridade", needsWeb: true, confidence: 0.9, reasons: ["office"] };
  }

  // Contato (telefone, email, site, endereço, horário)
  if (/(telefone|whatsapp|whats|contato|email|site\b|endereco|endereço|horario|horário|aberto|fechado)/i.test(raw)) {
    return { type: "contato", needsWeb: true, confidence: 0.88, reasons: ["contact"] };
  }

  // Cotação / preço
  if (/(cotacao|cotação|dolar|dólar)\b/i.test(raw) || /(preco|preço|valor)\b/i.test(raw)) {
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

  // Factual genérica e consultas
  const hasTemporal = /(hoje|agora|atual|ultim|últim|recente|2024|2025|2026)/i.test(raw);
  const hasPlace = /(poa|poá|suzano|sao paulo|são paulo|sp|brasil|rua|avenida|av\.|bairro|cep)/i.test(n);
  if (hasTemporal || hasPlace) {
    return { type: "factual", needsWeb: hasTemporal || /telefone|site|endereco|endereço/i.test(raw), confidence: 0.7, reasons: ["temporal_or_place"] };
  }

  // Ambiguidade (curto e sem substantivos chaves)
  if (raw.trim().split(/\s+/).length <= 2) {
    return { type: "ambigua", needsWeb: false, confidence: 0.4, reasons: ["short_ambiguous"] };
  }

  // Consulta genérica
  return { type: "consulta", needsWeb: /pesquise|buscar|procure|fonte|link/i.test(raw), confidence: 0.65, reasons };
}
