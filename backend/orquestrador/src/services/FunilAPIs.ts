import { logger } from '../utils/logger';

export interface GoogleCombo { key: string; cx: string; }

export class FunilAPIs {
  static googleCombos(): GoogleCombo[] {
    const combos = [
      { key: process.env.GOOGLE_SEARCH_KEY_1, cx: process.env.GOOGLE_CX_1 },
      { key: process.env.GOOGLE_SEARCH_KEY_2, cx: process.env.GOOGLE_CX_2 },
      { key: process.env.GOOGLE_SEARCH_KEY_3, cx: process.env.GOOGLE_CX_3 },
      { key: process.env.GOOGLE_SEARCH_KEY, cx: process.env.GOOGLE_CX },
    ].filter((c: any) => c.key && c.cx) as any;
    try { logger.info({ phase: 'funil.google.combos', count: combos.length }, 'funil_google_combos'); } catch {}
    return combos as GoogleCombo[];
  }

  static maskKey(key?: string): string {
    if (!key) return '';
    const s = String(key);
    if (s.length <= 10) return '***';
    return s.slice(0, 6) + '...' + s.slice(-4);
  }
}
