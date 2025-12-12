export type ProviderKey = 'openai' | 'claude' | 'gemini' | 'huggingface' | 'groq';

export type ProviderConfig = {
  name: string;
  priority: number;
  enabled: boolean;
  model: string;
  timeout: number;
  requiredEnvVars?: string[];
};

function b(v?: string | null) { return !!(v && v.length); }

const LOVABLE = !!Deno.env.get('LOVABLE_API_KEY');

export const PROVIDERS_CONFIG: Record<ProviderKey, ProviderConfig> = {
  gemini: {
    name: 'Gemini',
    priority: Number(Deno.env.get('GEMINI_PRIORITY') || 1),
    enabled: LOVABLE || b(Deno.env.get('GEMINI_API_KEY')) || b(Deno.env.get('GEMINI_API_KEY_1')) || b(Deno.env.get('GEMINI_KEYS')),
    model: Deno.env.get('GEMINI_MODEL') || Deno.env.get('GEMINI_MODEL_1') || 'google/gemini-2.5-flash',
    timeout: Number(Deno.env.get('GEMINI_TIMEOUT') || 15000),
    requiredEnvVars: LOVABLE ? ['LOVABLE_API_KEY'] : ['GEMINI_API_KEY']
  },
  groq: {
    name: 'Groq',
    priority: Number(Deno.env.get('GROQ_PRIORITY') || 2),
    enabled: LOVABLE || b(Deno.env.get('GROQ_API_KEY')),
    model: Deno.env.get('GROQ_MODEL') || 'groq/llama-3.3-70b-versatile',
    timeout: Number(Deno.env.get('GROQ_TIMEOUT') || 10000),
    requiredEnvVars: LOVABLE ? ['LOVABLE_API_KEY'] : ['GROQ_API_KEY']
  },
  openai: {
    name: 'OpenAI',
    priority: Number(Deno.env.get('OPENAI_PRIORITY') || 98),
    enabled: (Deno.env.get('OPENAI_ENABLED') === 'true'),
    model: Deno.env.get('OPENAI_MODEL') || 'openai/gpt-4o-mini',
    timeout: Number(Deno.env.get('OPENAI_TIMEOUT') || 12000),
    requiredEnvVars: ['OPENAI_API_KEY']
  },
  huggingface: {
    name: 'Hugging Face',
    priority: Number(Deno.env.get('HF_PRIORITY') || 99),
    enabled: (Deno.env.get('HUGGINGFACE_ENABLED') === 'true'),
    model: Deno.env.get('HUGGINGFACE_MODEL') || 'google/flan-t5-base',
    timeout: Number(Deno.env.get('HF_TIMEOUT') || 15000),
    requiredEnvVars: ['HUGGINGFACE_API_KEY']
  },
  claude: {
    name: 'Claude',
    priority: Number(Deno.env.get('CLAUDE_PRIORITY') || 97),
    enabled: (Deno.env.get('CLAUDE_ENABLED') === 'true') || LOVABLE,
    model: Deno.env.get('CLAUDE_MODEL') || 'anthropic/claude-3-5-sonnet',
    timeout: Number(Deno.env.get('CLAUDE_TIMEOUT') || 10000),
    requiredEnvVars: LOVABLE ? ['LOVABLE_API_KEY'] : ['CLAUDE_API_KEY']
  }
};

export const PROVIDER_ORDER: ProviderKey[] = Object.entries(PROVIDERS_CONFIG)
  .filter(([_, cfg]) => cfg.enabled)
  .sort((a, b) => a[1].priority - b[1].priority)
  .map(([key]) => key as ProviderKey);
