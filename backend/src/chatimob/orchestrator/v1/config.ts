import { PROVIDERS_CONFIG } from '../providers';

export const TIMEOUTS = {
  provider: 12000,
  search: 10000,
  rag: 5000,
  GEMINI: 15000,
};

export const DEBUG = process.env.DEBUG === 'true';

function isEnabled(name: string): boolean {
  switch (name) {
    case 'gemini':
      return !!(process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY_3 || process.env.GEMINI_API_KEY_4 || process.env.GEMINI_API_KEY || process.env.GEMINI_KEYS);
    case 'groq':
      return !!process.env.GROQ_API_KEY;
    case 'openai':
      return !!process.env.OPENAI_API_KEY;
    case 'huggingface':
      return !!process.env.HUGGINGFACE_API_KEY; // no-default in Chat-Imob, but keep flag
    default:
      return false;
  }
}

// Chat-Imob default fallback order
export const PROVIDER_ORDER: string[] = ['gemini', 'groq', 'openai', 'huggingface'].filter(isEnabled);

export function getProviderConfig(name: string) {
  return (PROVIDERS_CONFIG as any)[name] || null;
}

export function getActiveProviders() {
  return PROVIDER_ORDER.map((key) => ({ key, ...(PROVIDERS_CONFIG as any)[key] }));
}

export function getConfigSummary() {
  const searchEnabled = !!(
    process.env.GOOGLE_SEARCH_KEY || process.env.GOOGLE_CX ||
    process.env.GOOGLE_SEARCH_KEYS || process.env.GOOGLE_CXS
  );
  const ragEnabled = true; // RAG local-first configurado no AION
  const cacheEnabled = true;
  return {
    activeProviders: PROVIDER_ORDER,
    providerCount: PROVIDER_ORDER.length,
    searchEnabled,
    ragEnabled,
    cacheEnabled,
    debug: DEBUG,
  };
}

export function isRetryableError(err: unknown) {
  const m = String((err as any)?.message || err || '').toLowerCase();
  return [
    'econnreset','etimedout','enotfound','timeout','429','500','502','503','504'
  ].some((p) => m.includes(p));
}

export function debugLog(...args: any[]) { if (DEBUG) console.log('[ORCHESTRATOR DEBUG]', ...args); }
