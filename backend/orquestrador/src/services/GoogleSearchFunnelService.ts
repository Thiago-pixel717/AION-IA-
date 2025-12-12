import axios from 'axios';
import { logger } from '../utils/logger';
import { recordSearch } from '../lib/metrics';

export class GoogleSearchFunnelService {
  static async search(query: string, num: number = 10): Promise<Array<{ title: string; url: string; snippet?: string }>> {
    const combos: Array<{ key?: string; cx?: string }> = [
      { key: process.env.GOOGLE_SEARCH_KEY_1, cx: process.env.GOOGLE_CX_1 },
      { key: process.env.GOOGLE_SEARCH_KEY_2, cx: process.env.GOOGLE_CX_2 },
      { key: process.env.GOOGLE_SEARCH_KEY_3, cx: process.env.GOOGLE_CX_3 },
      { key: process.env.GOOGLE_SEARCH_KEY, cx: process.env.GOOGLE_CX },
    ].filter(c => c.key && c.cx);

    for (const cfg of combos) {
      try {
        const km = (cfg.key || '').slice(0, 6) + '...' + (cfg.key || '').slice(-4);
        logger.info({ phase: 'search.google.try', cx: cfg.cx, key: km, q: query, num }, 'google_cse_attempt');
        const t0 = Date.now();
        const res = await axios.get('https://www.googleapis.com/customsearch/v1', {
          params: { key: cfg.key, cx: cfg.cx, q: query, num, gl: 'br', hl: 'pt-BR', safe: 'active', cr: 'countryBR' },
          timeout: 15000,
        });
        const items = res.data?.items || [];
        if (Array.isArray(items) && items.length) {
          logger.info({ phase: 'search.google.ok', cx: cfg.cx, key: km, count: items.length }, 'google_cse_success');
          try { recordSearch({ ok: true, numItems: items.length, latencyMs: Date.now() - t0 }); } catch {}
          return items.map((it: any) => ({
            title: it.title,
            url: it.link,
            snippet: it.snippet,
          }));
        }
      } catch (e) {
        logger.warn({ phase: 'search.google.fail', cx: cfg.cx, err: (e as any)?.message || String(e) }, 'google_cse_error');
        // try next key
        continue;
      }
    }

    // fallback when nothing returns
    logger.warn({ phase: 'search.google.fallback', q: query }, 'google_cse_fallback_to_web');
    try { recordSearch({ ok: false, numItems: 0 }); } catch {}
    return [{ title: `Resultados para: ${query}`, url: 'https://www.google.com/search?q=' + encodeURIComponent(query) }];
  }
}
