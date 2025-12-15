import { semanticSearch } from './embeddings';
import { googleCustomSearch, formatResults } from '../lib/googleSearchFunnel';
import { isPropertySearchQuery, generateMultiSiteQueries, formatPropertyResults } from '../propertySearchConfig';

function truncate(s: string, n: number) { return (s || '').length > n ? s.slice(0, n) : (s || ''); }

export type AnswerRagResult = {
  injectedContext: string;
  ragUsed: boolean;
  ragSufficient: boolean;
  scores: number[];
  best: number;
};

export async function answerQueryRAG(
  question: string,
  opts: { specialization?: string; topK?: number; forceWeb?: boolean; enforceOfficial?: boolean; allowWeb?: boolean; searchQuery?: string; searchQueryAlt?: string } = {}
): Promise<AnswerRagResult> {
  const specialization = opts.specialization || 'general';
  const topK = typeof opts.topK === 'number' ? opts.topK : Number(process.env.RAG_TOPK || 3);
  const GOOD = parseFloat(process.env.RAG_GOOD_THRESHOLD || '0.75');
  const MED = parseFloat(process.env.RAG_MEDIUM_THRESHOLD || process.env.RAG_THRESHOLD_OK || '0.6');

  const allowWeb = opts.allowWeb !== false;

  const results = await semanticSearch(question, topK);
  const scores = results.map((r) => Number(r.similarity || 0));
  const best = scores.length ? Math.max(...scores) : 0;
  let ragUsed = false, ragSufficient = false;
  let injectedContext = '';

  // If forceWeb is requested, skip local RAG sufficiency and go straight to web fallback
  if (!opts.forceWeb && best >= GOOD) {
    ragUsed = true; ragSufficient = true;
    const lines = results.slice(0, Math.min(3, results.length)).map(r => `- ${r.title || 'Documento'}: ${truncate(r.content || '', 400)}`);
    injectedContext = truncate(lines.join('\n'), 6000);
  } else if (!opts.forceWeb && best >= MED) {
    ragUsed = true; ragSufficient = false;
    const lines = results.slice(0, Math.min(3, results.length)).map(r => `- ${r.title || 'Documento'}: ${truncate(r.content || '', 300)}`);
    injectedContext = truncate(lines.join('\n'), 6000);
  } else {
    if (!allowWeb) {
      return { injectedContext, ragUsed, ragSufficient, scores, best };
    }
    // Web fallback: se for busca de imóveis, prioriza Sozo e portais
    if (!opts.enforceOfficial && (specialization === 'imobiliario' || isPropertySearchQuery(question))) {
      const propertyQuery = String(opts.searchQuery || question || '').trim() || question;
      const multi = generateMultiSiteQueries(propertyQuery, '');
      const bag: Array<{ title: string; link: string; snippet: string }> = [];
      for (const q of multi) {
        const items = await googleCustomSearch(q.query, { timeoutMs: 10000, max: 3 });
        for (const it of items) { bag.push(it); if (bag.length >= 10) break; }
        if (bag.length >= 10) break;
      }
      injectedContext = truncate(formatPropertyResults(bag) || '', 6000);
      if (!injectedContext) {
        const items = await googleCustomSearch(propertyQuery, { timeoutMs: 10000, max: 5 });
        injectedContext = truncate(formatResults(items), 6000);
      }
    } else {
      // General web search fallback with diversified queries
      const bag: Array<{ title: string; link: string; snippet: string }> = [];
      const variants: string[] = [];
      const officialFirst = !!opts.enforceOfficial;
      const add = (s: string) => { if (s && !variants.includes(s)) variants.push(s); };
      const baseQuery = String(opts.searchQuery || question || '').trim();
      const altQuery = String(opts.searchQueryAlt || '').trim();
      // If enforcing official sources, search official domains first
      if (officialFirst) {
        add(`${baseQuery} site:gov.br`);
        add(`${baseQuery} site:sp.gov.br`);
        if (altQuery) {
          add(`${altQuery} site:gov.br`);
          add(`${altQuery} site:sp.gov.br`);
        }
      }
      // General variants
      add(baseQuery);
      if (altQuery) add(altQuery);
      if (baseQuery !== question) add(question);
      add(`${baseQuery} 2025`);
      add(`${baseQuery} prefeitura`);
      if (!officialFirst) {
        add(`${baseQuery} site:gov.br`);
        if (altQuery) add(`${altQuery} site:gov.br`);
      }
      const pool = `${question} ${baseQuery} ${altQuery}`;
      if (/suzano/i.test(pool)) add(`${baseQuery} site:suzano.sp.gov.br`);
      if (/são paulo|sao paulo|\bsp\b/i.test(pool)) add(`${baseQuery} site:sp.gov.br`);
      for (const q of variants) {
        try {
          const items = await googleCustomSearch(q, { timeoutMs: 10000, max: 5 });
          for (const it of items) { bag.push(it); if (bag.length >= 10) break; }
          if (bag.length >= 10) break;
        } catch {}
      }
      injectedContext = truncate(formatResults(bag), 6000);
    }
  }

  return { injectedContext, ragUsed, ragSufficient, scores, best };
}
