import { IntentionResult, IntentionType } from "./intentionClassifier";

export interface RefinerInput {
  userText: string;
  historyCity?: string;
  intention?: Pick<IntentionResult, "type"> | { type?: IntentionType };
}

export interface RefinerOutput {
  refined: string;
  alt: string;
}

function trimWords(s: string, max = 8) {
  return (s || "").trim().split(/\s+/).slice(0, max).join(" ").trim();
}

function detectCity(text: string, history?: string) {
  const pool = [text || "", history || ""].join(" \n ");
  const m = /(poá|poa|suzano|são paulo|sao paulo|sp)\b/i.exec(pool);
  return m ? (m[0].toLowerCase() === "sp" ? "SP" : m[0]) : "";
}

function detectStreet(text: string) {
  const m = /(rua|avenida|av\.?|estrada|rodovia)\s+([^,]+?)(?:,|\s|$)/i.exec(text || "");
  return m ? m[0].trim() : "";
}

function stripQuestionPhrases(text: string) {
  let q = String(text || "");
  const removePatterns = [
    /^(você |tu |vc )?poderia me (dizer|falar|informar) /i,
    /^(você |tu |vc )?sabe(ria)? (me dizer|quando|onde|quem|qual|quanto) /i,
    /^me (diga|fale|informe) /i,
    /^gostaria de saber /i,
    /^queria saber /i,
    /\?$/,
  ];
  for (const p of removePatterns) q = q.replace(p, "");
  return q.trim();
}

function normNoAcc(s: string) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function appendCityIfMissing(base: string, cityToken: string) {
  const b = String(base || '').trim();
  const c = String(cityToken || '').trim();
  if (!b || !c) return (b || c).trim();
  const nb = normNoAcc(b);
  const nc = normNoAcc(c);
  if (nb.includes(nc)) return b;
  if ((nc === 'sao paulo' && /\bsp\b/.test(nb)) || (nc === 'sp' && nb.includes('sao paulo'))) return b;
  return `${b} ${c}`.trim();
}

function has(t: string, re: RegExp) { return re.test(t); }

export function refineQuery(input: RefinerInput): RefinerOutput {
  const raw = input.userText || "";
  const t = raw.toLowerCase();
  const city = detectCity(raw, input.historyCity);
  const cityToken = city ? (/(sp|são paulo|sao paulo)/i.test(city) ? "São Paulo" : city) : "";
  const street = detectStreet(raw);
  const typ: IntentionType = (input.intention?.type as IntentionType) || "consulta";
  const stripped = stripQuestionPhrases(raw);
  const strippedLower = normNoAcc(stripped);

  if (typ === "autoridade") {
    const main = ["prefeito", cityToken ? `${cityToken} SP` : "brasil", "2025"].filter(Boolean).join(" ");
    const alt = ["prefeita", cityToken ? `${cityToken} SP` : "brasil", "prefeitura"].filter(Boolean).join(" ");
    return { refined: trimWords(main), alt: trimWords(alt) };
  }

  if (typ === "contato") {
    const wantsPhone = has(t, /(telefone|whats|whatsapp)/i);
    const wantsEmail = has(t, /email/i);
    const wantsSite = has(t, /site\b/i);
    const targetPref = has(t, /prefeitura/i);
    const target = targetPref ? "prefeitura" : "contato";
    if (wantsPhone) {
      const main = ["telefone", target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
      const alt = ["contato", target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
      return { refined: trimWords(main), alt: trimWords(alt) };
    }
    if (wantsEmail) {
      const main = ["email", target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
      const alt = ["contato", target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
      return { refined: trimWords(main), alt: trimWords(alt) };
    }
    if (wantsSite) {
      const main = ["site", target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
      const alt = ["contato", target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
      return { refined: trimWords(main), alt: trimWords(alt) };
    }
    const main = [target, cityToken ? `${cityToken} SP` : cityToken].filter(Boolean).join(" ");
    return { refined: trimWords(main), alt: trimWords(main) };
  }

  if (typ === "cotacao") {
    const isCurrency = /(dolar|dólar|usd|euro|eur|bitcoin|btc|ethereum|eth|ibovespa|selic|cdi)\b/i.test(raw);
    if (isCurrency) {
      if (/\beuro\b|\beur\b/i.test(raw)) {
        return { refined: trimWords("cotação euro hoje BRL EUR"), alt: trimWords("euro hoje cotação comercial") };
      }
      if (/\bbitcoin\b|\bbtc\b/i.test(raw)) {
        return { refined: trimWords("bitcoin cotação hoje BRL"), alt: trimWords("BTC preço hoje") };
      }
      if (/\bethereum\b|\beth\b/i.test(raw)) {
        return { refined: trimWords("ethereum cotação hoje BRL"), alt: trimWords("ETH preço hoje") };
      }
      if (/\bselic\b/i.test(raw)) {
        return { refined: trimWords("taxa selic hoje"), alt: trimWords("selic hoje banco central") };
      }
      if (/\bcdi\b/i.test(raw)) {
        return { refined: trimWords("taxa cdi hoje"), alt: trimWords("cdi hoje") };
      }
      if (/\bibovespa\b/i.test(raw)) {
        return { refined: trimWords("ibovespa hoje"), alt: trimWords("índice ibovespa hoje") };
      }
      return { refined: trimWords("cotação dólar hoje BRL USD"), alt: trimWords("dólar hoje cotação comercial") };
    }

    const m = /(preco|preço|valor|cotacao|cotação|custa)\s+(do|da|de)\s+([^?]+)/i.exec(stripped);
    const item = (m?.[3] || '').trim();
    if (item) {
      const itemWithCity = appendCityIfMissing(item, cityToken);
      return { refined: trimWords(`${itemWithCity} preço valor hoje`), alt: trimWords(`${itemWithCity} preço`) };
    }

    const mInv = /^custa(m)?\s+quanto\s+(?:o|a|um|uma|uns|umas)?\s*([^?]+)$/i.exec(stripped.trim());
    const itemInv = (mInv?.[2] || '').trim();
    if (itemInv) {
      const itemWithCity = appendCityIfMissing(itemInv, cityToken);
      return { refined: trimWords(`${itemWithCity} preço valor hoje`), alt: trimWords(`${itemWithCity} preço`) };
    }

    const m2 = /^quanto\s+custa(m)?\s+(?:o|a|um|uma|uns|umas)?\s*([^?]+)$/i.exec(stripped.trim());
    const item2 = (m2?.[2] || '').trim();
    if (item2) {
      const itemWithCity = appendCityIfMissing(item2, cityToken);
      return { refined: trimWords(`${itemWithCity} preço valor hoje`), alt: trimWords(`${itemWithCity} preço`) };
    }

    const m3 = /\bcusta(m)?\s+(?:o|a|um|uma|uns|umas)?\s*([^?]+)/i.exec(stripped);
    const item3 = (m3?.[2] || '').trim();
    if (item3 && item3.length >= 3) {
      const itemWithCity = appendCityIfMissing(item3, cityToken);
      return { refined: trimWords(`${itemWithCity} preço valor hoje`), alt: trimWords(`${itemWithCity} preço`) };
    }
    const base = appendCityIfMissing(stripped, cityToken);
    const main = trimWords(base || raw);
    return { refined: main, alt: main };
  }

  if (typ === "factual") {
    if (/(nasceu|nascimento|morreu|morte|faleceu|idade|anos|biografia|historia|história)/i.test(strippedLower)) {
      let name = "";
      const cap = /\b([A-ZÁÀÂÃÉÈÊÍÓÔÕÚÇ][A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]+(?:\s+[A-ZÁÀÂÃÉÈÊÍÓÔÕÚÇ][A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]+)*)\b/.exec(raw);
      if (cap?.[1]) name = cap[1].trim();
      if (!name) {
        const m = /\b(?:idade|biografia|hist[oó]ria)\s+(?:do|da|de)\s+([A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç][A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]*(?:\s+[A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]+)*)/i.exec(stripped);
        if (m?.[1]) name = m[1].trim();
      }
      if (!name) {
        const m = /quantos\s+anos\s+(?:tem|tinha)\s+(?:o|a)?\s*([A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç][A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]*(?:\s+[A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]+)*)/i.exec(stripped);
        if (m?.[1]) name = m[1].trim();
      }
      if (!name) {
        const m = /\b([A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]{2,})\s+(?:nasceu|nascimento|morreu|morte|faleceu)\b/i.exec(stripped);
        if (m?.[1]) name = m[1].trim();
      }
      if (!name) {
        const m = /(?:nasceu|nascimento|morreu|morte|faleceu)\s+(?:do|da|de|o|a)?\s*([A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇ][A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇáàâãéèêíóôõúç.'-]*(?:\s+[A-Za-zÁÀÂÃÉÈÊÍÓÔÕÚÇa-záàâãéèêíóôõúç.'-]+)*)/i.exec(stripped);
        if (m?.[1]) name = m[1].trim();
      }
      const baseName = name || stripped;
      if (/(nasceu|nascimento)/i.test(strippedLower)) {
        return { refined: trimWords(`${baseName} data nascimento ano`), alt: trimWords(`${baseName} nasceu quando`) };
      }
      if (/(morreu|morte|faleceu)/i.test(strippedLower)) {
        return { refined: trimWords(`${baseName} data morte ano`), alt: trimWords(`${baseName} morreu quando`) };
      }
      if (/(idade|anos)/i.test(strippedLower)) {
        return { refined: trimWords(`${baseName} idade anos`), alt: trimWords(`${baseName} quantos anos`) };
      }
      if (/biografia|historia|história/i.test(strippedLower)) {
        return { refined: trimWords(`${baseName} biografia história`), alt: trimWords(`${baseName} história`) };
      }
    }

    if (/(torcida|time|clube|fundacao|fundação|fundado|fundou|criou|criado|criacao|criação)\s+(do|da|de)\s+/i.test(strippedLower)) {
      const m = /(torcida|time|clube|fundacao|fundação|fundado|fundou|criou|criado|criacao|criação)\s+(do|da|de)\s+([^?]+)/i.exec(stripped);
      const team = (m?.[3] || '').trim();
      if (team) {
        if (/torcida/i.test(stripped)) return { refined: trimWords(`${team} torcida história fundação ano`), alt: trimWords(`${team} torcida história`) };
        if (/fundacao|fundação|fundado|fundou|criado|criacao|criação/i.test(stripped)) return { refined: trimWords(`${team} fundação ano história`), alt: trimWords(`${team} história`) };
        return { refined: trimWords(`${team} história`), alt: trimWords(`${team} fundação ano`) };
      }
    }

    if (/(preco|preço|valor|cotacao|cotação|custa)\s+(do|da|de)\s+/i.test(strippedLower)) {
      const m = /(preco|preço|valor|cotacao|cotação|custa)\s+(do|da|de)\s+([^?]+)/i.exec(stripped);
      const item = (m?.[3] || '').trim();
      if (item) return { refined: trimWords(`${item} preço valor hoje`), alt: trimWords(`${item} cotação hoje`) };
    }

    const main = [street ? `"${street}"` : "", cityToken].filter(Boolean).join(" ");
    const alt = [cityToken, street ? `"${street}"` : ""].filter(Boolean).join(" ");
    const out = trimWords(main || raw);
    const outAlt = trimWords(alt || out);
    return { refined: out, alt: outAlt };
  }

  if (typ === "decisao" || typ === "consulta" || typ === "passo-a-passo") {
    const base = stripQuestionPhrases(raw).replace(/\s{2,}/g, " ").trim();
    const withCity = appendCityIfMissing(base, cityToken);
    const main = trimWords(withCity);
    return { refined: main, alt: main };
  }

  const base = trimWords(raw);
  return { refined: base, alt: base };
}
