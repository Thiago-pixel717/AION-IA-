import { logger } from '../utils/logger';
import { NaturalLanguageService } from './NaturalLanguageService';
import { LLMFunnelService } from './LLMFunnelService';

export class NaturalLanguageServiceV2 {
  private static instance: NaturalLanguageServiceV2;
  static getInstance() {
    if (!NaturalLanguageServiceV2.instance) NaturalLanguageServiceV2.instance = new NaturalLanguageServiceV2();
    return NaturalLanguageServiceV2.instance;
  }

  /** Ensemble simplificado: keywords + heurística */
  async classifyWithScores(text: string) {
    const t = (text || '').toLowerCase();
    const kw = this.keywordScore(t);
    const model = await this.modelScore(t);
    const combined = (kw.score * 0.6) + (model.score * 0.4);
    const intent = kw.intent || model.intent || 'general';
    return { intent, scores: { keyword: kw.score, model: model.score }, confidence: combined };
  }

  private keywordScore(t: string) {
    // Detect factual/office queries → force 'search'
    const officePattern = /(quem\s+(e|é)|presidente|presidenta|prefeito|prefeita|governador|governadora|senador|senadora|deputad|ministro|ministra|prefeitura|governo)/;
    if (officePattern.test(t)) return { intent: 'search', score: 0.95 };

    const map = [
      { intent: 'search', kws: ['buscar','pesquisa','procura','pesquise'] },
      { intent: 'calc', kws: ['calcula','calcular','somar','subtrair','multiplicar','dividir'] },
      { intent: 'plan', kws: ['planejar','plano','agenda','roadmap'] },
      { intent: 'analyze', kws: ['analise','analisar','insight','otimize'] },
      { intent: 'automate', kws: ['automatizar','script','automação'] },
    ];
    for (const m of map) {
      for (const k of m.kws) if (t.includes(k)) return { intent: m.intent, score: 0.9 };
    }
    // Temporal indicators tilt to search
    if (t.includes('hoje') || t.includes('agora') || t.includes('atual') || t.includes('atualmente')) {
      return { intent: 'search', score: 0.8 };
    }
    if (t.split(' ').length < 3) return { intent: 'general', score: 0.3 };
    return { intent: null, score: 0.2 };
  }

  private async modelScore(t: string) {
    if (!t) return { intent: 'general', score: 0.1 };
    if (/\d+\s*[+\-*/]/.test(t)) return { intent: 'calc', score: 0.95 };
    if (t.includes('por que') || t.includes('porque')) return { intent: 'reasoning', score: 0.7 };

    const useLLM = (process.env.NLSV2_USE_LLM || '1') === '1';
    if (!useLLM) return { intent: 'general', score: 0.45 };

    try {
      const sys = 'Você é um classificador. Responda apenas com uma linha no formato: class:<search|general|calc>; confidence:<0..1>. Regra: classifique como search quando a pergunta depender de dados atuais/locais/nomes específicos (prefeito, projetos/empreendimentos, preços/dólar, telefone/site/horário, notícias, disponibilidade). Caso contrário, general.';
      const out = await LLMFunnelService.generate({ system: sys, user: `Pergunta: ${t}` });
      const line = (out || '').trim().split('\n')[0];
      const m = /class\s*:\s*(search|general|calc)\s*;\s*confidence\s*:\s*(0(?:\.\d+)?|1(?:\.0+)?)/i.exec(line);
      if (m) {
        const cls = m[1].toLowerCase();
        const conf = Math.max(0, Math.min(1, parseFloat(m[2])));
        let intent = 'general';
        if (cls === 'search') intent = 'search'; else if (cls === 'calc') intent = 'calc';
        return { intent, score: conf || 0.6 };
      }
      // fallback parse: simple contains
      if (/search|web|busca/i.test(out || '')) return { intent: 'search', score: 0.65 };
    } catch (e) {
      logger.debug({ err: (e as Error).message }, 'nlsv2_llm_classifier_fail');
    }
    return { intent: 'general', score: 0.45 };
  }

  async generateReply(prompt: string) {
    // Delegar para NLS v1, que já usa o funil Gemini/Groq
    logger.debug({ len: prompt.length }, 'NLSv2: delegando geração para NLS v1');
    const nls = new NaturalLanguageService();
    return nls.postprocess(await nls.generateReply({
      messages: [{ role: 'user', content: prompt } as any],
      context: {},
      classification: { intent: 'general_query', confidence: 0.7, tags: [] },
      notes: [],
    } as any));
  }
}
