import axios from 'axios';
import { logger } from '../utils/logger';
import { FunilAPIs } from './FunilAPIs';

export class FunilGemini {
  static async generate(system: string | undefined, userWithContext: string): Promise<string | null> {
    const geminiConfigs: Array<{ key?: string; model?: string }> = [
      { key: process.env.GEMINI_API_KEY_1, model: process.env.GEMINI_MODEL_1 },
      { key: process.env.GEMINI_API_KEY_2, model: process.env.GEMINI_MODEL_2 },
      { key: process.env.GEMINI_API_KEY_3, model: process.env.GEMINI_MODEL_3 },
      { key: process.env.GEMINI_API_KEY_4, model: process.env.GEMINI_MODEL_4 },
      { key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL },
    ].filter(c => c.key && c.model);

    for (let i = 0; i < geminiConfigs.length; i++) {
      const cfg = geminiConfigs[i];
      const t0 = Date.now();
      try {
        const km = FunilAPIs.maskKey(cfg.key);
        logger.info({ provider: 'gemini', model: cfg.model, attempt: i + 1, key: km }, 'funil_gemini_try');
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model!)}:generateContent?key=${encodeURIComponent(cfg.key!)}`;
        const body: any = {
          contents: [ { role: 'user', parts: [{ text: userWithContext || '' }] } ]
        };
        if (system && system.trim()) {
          body.systemInstruction = { role: 'system', parts: [{ text: system }] };
        }
        const res = await axios.post(url, body, { timeout: 30000 });
        const candidates = res.data?.candidates || [];
        const parts = candidates?.[0]?.content?.parts || [];
        const text = parts?.[0]?.text;
        if (typeof text === 'string' && text.trim()) {
          logger.info({ provider: 'gemini', model: cfg.model, ms: Date.now() - t0 }, 'funil_gemini_ok');
          return text.trim();
        }
      } catch (e: any) {
        const status = e?.response?.status;
        if (status === 429) {
          const retryAfter = (e?.response?.headers && (e.response.headers['retry-after'] || e.response.headers['Retry-After'])) as any;
          const raNum = retryAfter ? parseInt(String(retryAfter), 10) : NaN;
          const base = 250 * Math.pow(2, i);
          let waitMs = base + Math.floor(Math.random() * 250);
          if (Number.isFinite(raNum)) waitMs = Math.max(waitMs, raNum * 1000);
          logger.warn({ provider: 'gemini', model: cfg.model, err: e?.message || String(e), rate_limited: true, waitMs }, 'funil_gemini_fail');
          await new Promise(r => setTimeout(r, waitMs));
        } else {
          logger.warn({ provider: 'gemini', model: cfg.model, err: e?.message || String(e) }, 'funil_gemini_fail');
        }
        continue;
      }
    }
    logger.error({ provider: 'gemini', status: 'all_failed' }, 'funil_gemini_all_failed');
    return null;
  }
}
