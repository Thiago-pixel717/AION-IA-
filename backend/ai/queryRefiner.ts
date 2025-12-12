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

function has(t: string, re: RegExp) { return re.test(t); }

export function refineQuery(input: RefinerInput): RefinerOutput {
  const raw = input.userText || "";
  const t = raw.toLowerCase();
  const city = detectCity(raw, input.historyCity);
  const cityToken = city ? (/(sp|são paulo|sao paulo)/i.test(city) ? "São Paulo" : city) : "";
  const street = detectStreet(raw);
  const typ: IntentionType = (input.intention?.type as IntentionType) || "consulta";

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
    return { refined: trimWords("cotação dólar hoje BRL USD"), alt: trimWords("dólar hoje cotação comercial") };
  }

  if (typ === "factual") {
    const main = [street ? `"${street}"` : "", cityToken].filter(Boolean).join(" ");
    const alt = [cityToken, street ? `"${street}"` : ""].filter(Boolean).join(" ");
    const out = trimWords(main || raw);
    const outAlt = trimWords(alt || out);
    return { refined: out, alt: outAlt };
  }

  if (typ === "decisao" || typ === "consulta" || typ === "passo-a-passo") {
    const base = trimWords(raw.replace(/\s{2,}/g, " ").trim());
    const main = trimWords([base, cityToken].filter(Boolean).join(" "));
    return { refined: main, alt: main };
  }

  const base = trimWords(raw);
  return { refined: base, alt: base };
}
