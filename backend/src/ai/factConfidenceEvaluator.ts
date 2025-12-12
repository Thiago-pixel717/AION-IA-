export type ConfidenceLevel = "alta" | "media" | "baixa";

export interface EvidenceItem {
  source: string; // URL or label
  trusted?: boolean; // e.g., *.sp.gov.br, tse.jus.br, ibge.gov.br, imprensa confiável
  matchesQuery?: boolean; // whether title/snippet matches the asked fact
}

export interface EvaluateInput {
  webResults?: EvidenceItem[]; // top K used in reply
  contradictions?: boolean; // conflicting facts across sources
  llmUncertain?: boolean; // model said "não sei"/"não tenho certeza"
  inferenceOnly?: boolean; // no direct evidence, only reasoning
}

export interface EvaluateOutput {
  confidence: ConfidenceLevel;
  justification: string;
}

export function evaluateConfidence(input: EvaluateInput): EvaluateOutput {
  const results = input.webResults || [];
  const k = results.length;
  const trustedCount = results.filter(r => !!r.trusted).length;

  // 1) Contradictions trump everything → baixa
  if (input.contradictions) {
    return {
      confidence: "baixa",
      justification: "As fontes consultadas apresentam informações conflitantes; é necessário confirmar com uma fonte oficial."
    };
  }

  // 2) Web evidence present
  if (k > 0) {
    if (trustedCount >= 1 || k >= 3) {
      return {
        confidence: "alta",
        justification: trustedCount >= 1
          ? "Há pelo menos uma fonte oficial/confiável comprovando o fato."
          : "Múltiplas fontes independentes corroboram o fato."
      };
    }
    // 1–2 fontes não confiáveis → média
    return {
      confidence: "media",
      justification: "Há poucas fontes e/ou não oficiais; a evidência é razoável, mas pode requerer confirmação."
    };
  }

  // 3) Sem web evidence
  if (input.llmUncertain) {
    return {
      confidence: "baixa",
      justification: "O modelo indicou incerteza e não há fontes externas."
    };
  }

  if (input.inferenceOnly) {
    return {
      confidence: "media",
      justification: "Resposta baseada em inferência/raciocínio sem fontes; plausível, porém não verificada."
    };
  }

  // Default conservative
  return {
    confidence: "media",
    justification: "Não foram encontradas fontes; resposta fornecida com cautela."
  };
}
