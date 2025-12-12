import { IntentionResult, IntentionType } from "./intentionClassifier";
import { sanitize } from "./sanitizer";

export interface ShapeInput {
  intention: IntentionResult | { type: IntentionType };
  text: string;
  wantsDetailed?: boolean;
}

export interface ShapeOptions { noEmojis?: boolean }

function splitSentences(t: string): string[] {
  const s = (t || "").replace(/\n+/g, " \n ");
  const parts = s.split(/(?<=[.!?])\s+(?=[A-ZÀ-ú0-9\-\(\[])/).flatMap(p => p.split(/\n/));
  return parts.map(x => x.trim()).filter(Boolean);
}

function clampSentences(parts: string[], min: number, max?: number) {
  const n = Math.max(min, Math.min(parts.length, max ?? min));
  return parts.slice(0, n);
}

function asSteps(parts: string[]): string {
  if (!parts.length) return "";
  const bullets = parts.map(p => `- ${p.replace(/^[-•\d.\s]+/, "").trim()}`);
  return bullets.join("\n");
}

export function shapeResponse(input: ShapeInput, opts?: ShapeOptions): string {
  const type = (input.intention?.type as IntentionType) || "consulta";
  const wantsDetailed = !!input.wantsDetailed;
  let sents = splitSentences(input.text);
  try { console.log('[response_shaper.start]', { type, wantsDetailed, sentences: sents.length }); } catch {}
  if (type === "factual" || type === "contato" || type === "cotacao" || type === "autoridade") {
    const isIntro = (s: string) => {
      const x = (s || '').trim();
      return (
        /^(olá|ola|oi|hey|eai|e aí|salve|fala|bom dia|boa tarde|boa noite)[!,.\s-]*$/i.test(x) ||
        /^estou\s+aqui\s+para\s+(ajudar|te\s+ajudar)/i.test(x) ||
        /^você\s+está\s+procurando/i.test(x) ||
        /^a\s+pergunta\s+é\s+sobre/i.test(x) ||
        /^posso\s+verificar/i.test(x) ||
        /^com\s+sua\s+pergunta/i.test(x) ||
        /^confirmando\s+a\s+informa[cç][aã]o/i.test(x) ||
        /^parece\s+que\s+(h[áa]|existem?)/i.test(x)
      );
    };
    // Remover cabeçalhos de saudação/intro até chegar na frase factual
    while (sents.length && isIntro(sents[0])) sents.shift();
  }
  let out = input.text;

  if (type === "saudacao") {
    out = clampSentences(sents, 1, 1).join(" ");
  } else if (type === "factual" || type === "contato" || type === "cotacao" || type === "autoridade") {
    out = clampSentences(sents, 1, 2).join(" ");
  } else if (type === "decisao") {
    out = clampSentences(sents, 3, 6).join(" ");
  } else if (type === "passo-a-passo" || wantsDetailed) {
    out = asSteps(sents);
  } else {
    // consulta genérica
    out = clampSentences(sents, 2, 4).join(" ");
  }

  try { console.log('[response_shaper.done]', { type, outLength: (out || '').length }); } catch {}
  return sanitize(out, { noEmojis: opts?.noEmojis });
}
