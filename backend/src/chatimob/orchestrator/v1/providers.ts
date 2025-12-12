import { openaiChatCompletion } from '../../adapters/openai';
import { claudeChatCompletion } from '../../adapters/claude';
import { groqChatCompletion } from '../../adapters/groq';
import { geminiChatCompletion } from '../../adapters/gemini';
import { huggingfaceChatCompletion } from '../../adapters/huggingface';
import { getProviderConfig, TIMEOUTS } from './config';

export type ProviderResult = { success: boolean; content: string | null; error?: string | null; provider?: string; model?: string | null; latency?: number | null };

function buildGeminiFunnel() {
  const slots = [
    { key: process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL_1 || process.env.GEMINI_MODEL || 'gemini-2.0-flash', name: process.env.GEMINI_MODEL_1 || 'Gemini Slot 1' },
    { key: process.env.GEMINI_API_KEY_2, model: process.env.GEMINI_MODEL_2 || 'gemini-2.0-flash', name: process.env.GEMINI_MODEL_2 || 'Gemini Slot 2' },
    { key: process.env.GEMINI_API_KEY_3, model: process.env.GEMINI_MODEL_3 || 'gemini-2.0-flash', name: process.env.GEMINI_MODEL_3 || 'Gemini Slot 3' },
    { key: process.env.GEMINI_API_KEY_4, model: process.env.GEMINI_MODEL_4 || 'gemini-2.0-flash', name: process.env.GEMINI_MODEL_4 || 'Gemini Slot 4' }
  ].filter((s) => !!s.key);
  return slots;
}

export const GEMINI_FUNNEL = buildGeminiFunnel();

export function getGeminiFunnelInfo() {
  return { enabled: GEMINI_FUNNEL.length > 0, count: GEMINI_FUNNEL.length, models: GEMINI_FUNNEL.map((g) => ({ name: g.name, model: g.model, hasKey: !!g.key })) };
}

export async function tryGeminiFunnel(message: string, history: Array<{ role: string; content: string }> = [], options: any = {}): Promise<ProviderResult & { modelName?: string; funnelPosition?: number; funnelTotal?: number }> {
  if (!GEMINI_FUNNEL.length) return { success: false, content: null, error: 'Nenhuma chave Gemini configurada', provider: 'gemini' };
  const start = Date.now();
  for (let i = 0; i < GEMINI_FUNNEL.length; i++) {
    const slot = GEMINI_FUNNEL[i];
    try {
      const text = await geminiChatCompletion([{ role: 'system', content: '' }, ...history as any, { role: 'user', content: message }], slot.model, TIMEOUTS.GEMINI);
      if (text) return { success: true, content: String(text).trim(), error: null, provider: 'gemini', model: slot.model, latency: Date.now() - start, modelName: slot.name, funnelPosition: i + 1, funnelTotal: GEMINI_FUNNEL.length };
    } catch (err) {
      const m = String((err as any)?.message || err || '');
      if (i === GEMINI_FUNNEL.length - 1) return { success: false, content: null, error: m || 'GEMINI_FUNNEL_FAILED', provider: 'gemini', latency: Date.now() - start };
      continue;
    }
  }
  return { success: false, content: null, error: 'GEMINI_FUNNEL_FAILED', provider: 'gemini' };
}

export const PROVIDERS_MAP: Record<string, (message: string, history?: any[], options?: any) => Promise<ProviderResult>> = {
  gemini: async (message, history = []) => {
    try {
      const config = getProviderConfig('gemini');
      const start = Date.now();
      const t = await geminiChatCompletion([{ role: 'system', content: '' }, ...history as any, { role: 'user', content: message }], config?.model, config?.timeout || TIMEOUTS.GEMINI);
      return { success: true, content: t || '', provider: 'gemini', model: config?.model || null, latency: Date.now() - start };
    } catch (err) { return { success: false, content: null, error: String((err as any)?.message || err) }; }
  },
  huggingface: async (message, history = []) => {
    try {
      const config = getProviderConfig('huggingface');
      const start = Date.now();
      const t = await huggingfaceChatCompletion(message);
      return { success: !!t, content: t || null, provider: 'huggingface', model: config?.model || null, latency: Date.now() - start };
    } catch (err) { return { success: false, content: null, error: String((err as any)?.message || err) }; }
  },
  openai: async (message, history = []) => {
    try {
      const config = getProviderConfig('openai');
      const start = Date.now();
      const t = await openaiChatCompletion([{ role: 'system', content: '' }, ...history as any, { role: 'user', content: message }], config?.model, config?.timeout || TIMEOUTS.provider);
      return { success: !!t, content: t || null, provider: 'openai', model: config?.model || null, latency: Date.now() - start };
    } catch (err) { return { success: false, content: null, error: String((err as any)?.message || err) }; }
  },
  groq: async (message, history = []) => {
    try {
      const config = getProviderConfig('groq');
      const start = Date.now();
      const t = await groqChatCompletion([{ role: 'system', content: '' }, ...history as any, { role: 'user', content: message }], config?.model, config?.timeout || TIMEOUTS.provider);
      return { success: !!t, content: t || null, provider: 'groq', model: config?.model || null, latency: Date.now() - start };
    } catch (err) { return { success: false, content: null, error: String((err as any)?.message || err) }; }
  },
};

export async function callProvider(providerName: string, message: string, history: any[] = [], options: any = {}): Promise<ProviderResult> {
  const fn = PROVIDERS_MAP[providerName];
  if (!fn) return { success: false, content: null, error: `Provider ${providerName} not supported` };
  return fn(message, history, options);
}
