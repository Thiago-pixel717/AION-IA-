import axios from 'axios';
import { logger } from '../utils/logger';
import { recordSearch } from '../lib/metrics';
import { FunilAPIs } from './FunilAPIs';

export class FunilGoogleSearch {
  static async searchStrict(query: string, num: number = 10): Promise<Array<{ title: string; url: string; snippet?: string }>> {
    const combos = FunilAPIs.googleCombos();
    for (const cfg of combos) {
      try {
        const km = FunilAPIs.maskKey(cfg.key);
        logger.info({ phase: 'search.google.try', cx: cfg.cx, key: km, q: query, num }, 'google_cse_attempt');
        const t0 = Date.now();
        const needsGlobal = /site:(whitehouse\.gov|en\.wikipedia\.org|britannica\.com)/i.test(query);
        const params: any = { key: cfg.key, cx: cfg.cx, q: query, num, gl: 'br', hl: 'pt-BR', safe: 'active' };
        if (!needsGlobal) (params as any).cr = 'countryBR';
        const res = await axios.get('https://www.googleapis.com/customsearch/v1', { params, timeout: 15000 });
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
        continue;
      }
    }
    logger.warn({ phase: 'search.google.all_failed', q: query }, 'google_cse_all_failed');
    try { recordSearch({ ok: false, numItems: 0 }); } catch {}
    // Strict: não retorna link genérico do Google; deixa o chamador decidir pelo fallback integrado
    return [];
  }
}
