export type ProviderKey = 'gemini' | 'groq' | 'openai' | 'claude' | 'huggingface';

export type ProviderConfig = {
  name: string;
  priority: number;
  enabled: boolean;
  model?: string;
  timeout: number;
};

function b(v?: string) { return !!(v && v.length); }

function anyGeminiKeyPresent(): boolean {
  return !!(
    process.env.GEMINI_API_KEY ||
    process.env.GEMINI_KEYS ||
    process.env.GEMINI_API_KEY_1 ||
    process.env.GEMINI_API_KEY_2 ||
    process.env.GEMINI_API_KEY_3 ||
    process.env.GEMINI_API_KEY_4 ||
    process.env.GOOGLE_API_KEY
  );
}

export const PROVIDERS_CONFIG: Record<ProviderKey, ProviderConfig> = {
  gemini: {
    name: 'Gemini',
    priority: Number(process.env.GEMINI_PRIORITY || 1),
    enabled: b(process.env.GEMINI_API_KEY) || b(process.env.GEMINI_KEYS) || anyGeminiKeyPresent(),
    model: process.env.GEMINI_MODEL || process.env.GEMINI_MODEL_1 || 'gemini-2.0-flash',
    timeout: Number(process.env.GEMINI_TIMEOUT || 15000),
  },
  groq: {
    name: 'Groq',
    priority: Number(process.env.GROQ_PRIORITY || 2),
    enabled: b(process.env.GROQ_API_KEY),
    model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    timeout: Number(process.env.GROQ_TIMEOUT || 10000),
  },
  claude: {
    name: 'Claude',
    priority: Number(process.env.CLAUDE_PRIORITY || 97),
    enabled: process.env.CLAUDE_ENABLED === 'true' || b(process.env.CLAUDE_API_KEY),
    model: process.env.CLAUDE_MODEL || 'claude-3-opus-20240229',
    timeout: Number(process.env.CLAUDE_TIMEOUT || 10000),
  },
  openai: {
    name: 'OpenAI',
    priority: Number(process.env.OPENAI_PRIORITY || 98),
    enabled: process.env.OPENAI_ENABLED === 'true' || b(process.env.OPENAI_API_KEY),
    model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    timeout: Number(process.env.OPENAI_TIMEOUT || 12000),
  },
  huggingface: {
    name: 'HuggingFace',
    priority: Number(process.env.HF_PRIORITY || 99),
    enabled: process.env.HUGGINGFACE_ENABLED === 'true',
    model: process.env.HUGGINGFACE_MODEL || 'google/flan-t5-base',
    timeout: Number(process.env.HF_TIMEOUT || 15000),
  },
};

function isProviderEnabled(k: ProviderKey): boolean {
  if (k === 'gemini') return anyGeminiKeyPresent();
  if (k === 'groq') return b(process.env.GROQ_API_KEY);
  if (k === 'openai') return process.env.OPENAI_ENABLED === 'true' || b(process.env.OPENAI_API_KEY);
  if (k === 'claude') return process.env.CLAUDE_ENABLED === 'true' || b(process.env.CLAUDE_API_KEY);
  if (k === 'huggingface') return process.env.HUGGINGFACE_ENABLED === 'true' || b(process.env.HUGGINGFACE_API_KEY);
  return false;
}

export const PROVIDER_ORDER: ProviderKey[] = (process.env.PROVIDER_ORDER || '')
  .split(',')
  .map(s => s.trim())
  .filter((s): s is ProviderKey => (['gemini','groq','openai','claude','huggingface'] as ProviderKey[]).includes(s as any))
  .filter(k => isProviderEnabled(k))
  .sort((a, b) => (PROVIDERS_CONFIG[a].priority - PROVIDERS_CONFIG[b].priority));

export function getProviderOrder(): ProviderKey[] {
  const envOrder = PROVIDER_ORDER;
  if (envOrder.length) return envOrder;
  return (Object.entries(PROVIDERS_CONFIG)
    .filter(([k]) => isProviderEnabled(k as ProviderKey))
    .sort((a, b) => a[1].priority - b[1].priority)
    .map(([k]) => k)) as ProviderKey[];
}
