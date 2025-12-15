export type ProviderConfig = {
  name: string;
  icon: string;
  priority: number;
  apiKey?: string;
  model?: string;
  timeout: number;
  enabled: boolean;
};

export const PROVIDERS_CONFIG: Record<string, ProviderConfig> = {
  gemini: {
    name: 'Gemini',
    icon: '🤖',
    priority: 1,
    apiKey: (
      process.env.GEMINI_API_KEY_1 ||
      process.env.GEMINI_API_KEY ||
      (process.env.GEMINI_KEYS ? process.env.GEMINI_KEYS.split(',')[0]?.trim() : undefined)
    ),
    model: process.env.GEMINI_MODEL_1 || process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    timeout: 15000,
    enabled: !!(
      process.env.GEMINI_API_KEY_1 ||
      process.env.GEMINI_API_KEY_2 ||
      process.env.GEMINI_API_KEY_3 ||
      process.env.GEMINI_API_KEY_4 ||
      process.env.GEMINI_API_KEY ||
      process.env.GEMINI_KEYS
    )
  },
  huggingface: {
    name: 'Hugging Face',
    icon: '🤗',
    priority: 99,
    apiKey: process.env.HUGGINGFACE_API_KEY,
    model: process.env.HUGGINGFACE_MODEL || 'google/flan-t5-base',
    timeout: 15000,
    enabled: false
  },
  openai: {
    name: 'OpenAI',
    icon: '🧠',
    priority: 98,
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    timeout: 12000,
    enabled: false
  },
  groq: {
    name: 'Groq',
    icon: '⚡',
    priority: 2,
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || 'mixtral-8x7b-32768',
    timeout: 10000,
    enabled: !!process.env.GROQ_API_KEY
  }
};

export const PROVIDER_ORDER: string[] = Object.entries(PROVIDERS_CONFIG)
  .filter(([_, config]) => config.enabled)
  .sort((a, b) => a[1].priority - b[1].priority)
  .map(([key]) => key);

export const RETRY_CONFIG = {
  maxRetries: 2,
  retryDelay: 1000,
  retryableErrors: [
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'timeout',
    '429',
    '500',
    '502',
    '503',
    '504'
  ]
};

export const CACHE_CONFIG = {
  enabled: true,
  ttl: 1800000,
  maxSize: 1000
};

export const SEARCH_CONFIG = {
  enabled: !!(process.env.GOOGLE_SEARCH_KEY && process.env.GOOGLE_CX),
  apiKey: process.env.GOOGLE_SEARCH_KEY,
  cx: process.env.GOOGLE_CX,
  maxResults: 3,
  timeout: 10000
};

export const RAG_CONFIG = {
  enabled: process.env.RAG_DB_FIRST === 'true',
  autoEmbed: process.env.RAG_AUTO_EMBED === 'true',
  localMaxChars: parseInt(process.env.RAG_LOCAL_MAX_CHARS || '3000', 10),
  minLocalDocs: parseInt(process.env.RAG_MIN_LOCAL_DOCS || '1', 10),
  embeddingsModel: {
    huggingface: process.env.HF_EMBEDDINGS_MODEL || 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2',
    openai: process.env.OPENAI_EMBEDDINGS_MODEL || 'text-embedding-3-small'
  }
};

export const TIMEOUTS = {
  provider: 12000,
  search: 10000,
  rag: 5000,
  GEMINI: 15000
};

export const DEBUG = process.env.DEBUG === 'true';

export function getProviderConfig(providerName: string) {
  return (PROVIDERS_CONFIG as any)[providerName] || null;
}

export function getActiveProviders() {
  return PROVIDER_ORDER.map(key => ({ key, ...(PROVIDERS_CONFIG as any)[key] }));
}

export function getConfigSummary() {
  return {
    activeProviders: PROVIDER_ORDER,
    providerCount: PROVIDER_ORDER.length,
    searchEnabled: SEARCH_CONFIG.enabled,
    ragEnabled: RAG_CONFIG.enabled,
    cacheEnabled: CACHE_CONFIG.enabled,
    debug: DEBUG
  };
}

export function isRetryableError(error: unknown) {
  const errorMessage = String((error as any)?.message || error || '').toLowerCase();
  return RETRY_CONFIG.retryableErrors.some(pattern => errorMessage.includes(pattern.toLowerCase()));
}

export function debugLog(...args: any[]) {
  if (DEBUG) {
    console.log('[ORCHESTRATOR DEBUG]', ...args);
  }
}
