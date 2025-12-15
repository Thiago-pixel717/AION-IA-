import { getProviderConfig, TIMEOUTS } from './config';
import { appendIaLog } from '../../lib/ia-logs';

export type ProviderResult = { success: boolean; content: string | null; error?: string | null; provider?: string; model?: string | null; latency?: number | null; [k: string]: any };

export type HistoryMessage = { role: string; content: string };

export type GeminiFunnelSlot = { key: string; model: string; name: string };

export const GEMINI_FUNNEL: GeminiFunnelSlot[] = [
  {
    key: process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL_1 || 'gemini-2.0-flash',
    name: process.env.GEMINI_MODEL_1 || 'Gemini Slot 1'
  },
  {
    key: process.env.GEMINI_API_KEY_2 as any,
    model: process.env.GEMINI_MODEL_2 || 'gemini-2.0-flash',
    name: process.env.GEMINI_MODEL_2 || 'Gemini Slot 2'
  },
  {
    key: process.env.GEMINI_API_KEY_3 as any,
    model: process.env.GEMINI_MODEL_3 || 'gemini-2.0-flash',
    name: process.env.GEMINI_MODEL_3 || 'Gemini Slot 3'
  },
  {
    key: process.env.GEMINI_API_KEY_4 as any,
    model: process.env.GEMINI_MODEL_4 || 'gemini-2.0-flash',
    name: process.env.GEMINI_MODEL_4 || 'Gemini Slot 4'
  }
].filter((g) => g.key) as GeminiFunnelSlot[];

function withTimeout<T>(promise: Promise<T>, ms: number, providerName: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${providerName} timeout (${ms}ms)`)), ms)
    ),
  ]);
}

function formatHistoryForProvider(history: any, format = 'default'): any {
  if (!Array.isArray(history)) return [];

  switch (format) {
    case 'gemini':
      return history
        .filter((m: any) => m.role !== 'system')
        .map((m: any) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        }));

    case 'openai':
    case 'groq':
      return history.map((m: any) => ({
        role: m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content
      }));

    case 'string':
      return history
        .map((m: any) => {
          const role = String(m.role || '').toUpperCase();
          return `${role}: ${m.content}`;
        })
        .join('\n');

    default:
      return history;
  }
}

function isRetryableGeminiError(error: any): boolean {
  const errorMsg = String(error?.message || error).toLowerCase();

  return (
    errorMsg.includes('timeout') ||
    errorMsg.includes('408') ||
    errorMsg.includes('quota') ||
    errorMsg.includes('rate limit') ||
    errorMsg.includes('429') ||
    errorMsg.includes('400') ||
    errorMsg.includes('401') ||
    errorMsg.includes('403') ||
    errorMsg.includes('404') ||
    errorMsg.includes('503') ||
    errorMsg.includes('500') ||
    errorMsg.includes('502') ||
    errorMsg.includes('504') ||
    errorMsg.includes('overloaded') ||
    errorMsg.includes('unavailable')
  );
}

export function getGeminiFunnelInfo(): { enabled: boolean; count: number; models: { name: string; model: string; hasKey: boolean }[] } {
  return { enabled: GEMINI_FUNNEL.length > 0, count: GEMINI_FUNNEL.length, models: GEMINI_FUNNEL.map((g) => ({ name: g.name, model: g.model, hasKey: !!g.key })) };
}

async function requestGeminiREST(args: { apiKey: string; model: string; history: any[]; message: string; imagesParts: any[]; timeout: number; providerName: string }): Promise<string> {
  const conversationHistory = formatHistoryForProvider(args.history, 'gemini') as any[];
  while (conversationHistory.length > 0 && conversationHistory[0].role === 'model') {
    conversationHistory.shift();
  }

  const parts = Array.isArray(args.imagesParts) && args.imagesParts.length > 0
    ? [...args.imagesParts, { text: args.message }]
    : [{ text: args.message }];

  const contents = [...conversationHistory, { role: 'user', parts }];
  while (contents.length > 0 && contents[0]?.role !== 'user') contents.shift();
  if (!contents.length) throw new Error('empty_prompt');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.model)}:generateContent?key=${encodeURIComponent(args.apiKey)}`;
  const res = await withTimeout(
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        generationConfig: {
          maxOutputTokens: 2000,
          temperature: 0.7
        }
      })
    }).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text().catch(() => '')}`);
      return r.json();
    }),
    args.timeout,
    args.providerName
  );

  const text = res?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text).filter(Boolean).join('') || '';
  if (!text) throw new Error('Resposta vazia');
  return text;
}

export async function tryGeminiFunnel(message: string, history: HistoryMessage[] = [], options: any = {}): Promise<ProviderResult & { modelName?: string; funnelPosition?: number; funnelTotal?: number; errors?: any[] }> {
  if (GEMINI_FUNNEL.length === 0) {
    return {
      success: false,
      content: null,
      error: 'Nenhuma chave Gemini configurada',
      provider: 'gemini'
    };
  }

  const errors: any[] = [];
  const imagesParts = Array.isArray(options?.imagesParts) ? options.imagesParts : [];
  const timeout = getProviderConfig('gemini')?.timeout || TIMEOUTS.GEMINI || 30000;

  console.log(`🔄 Iniciando funil Gemini (${GEMINI_FUNNEL.length} modelos disponíveis)`);

  for (let i = 0; i < GEMINI_FUNNEL.length; i++) {
    const geminiConfig = GEMINI_FUNNEL[i];
    const startTime = Date.now();

    try {
      const keyMasked = `${String(geminiConfig.key).slice(0, 6)}...${String(geminiConfig.key).slice(-4)}`;
      console.log(`  🔹 Tentando ${geminiConfig.name} (${geminiConfig.model}) [key=${keyMasked}] (${i + 1}/${GEMINI_FUNNEL.length})...`);

      const systemInstruction = (history || [])
        .filter((m: any) => m.role === 'system')
        .map((m: any) => m.content)
        .join('\n');

      const finalMessage = systemInstruction ? `${systemInstruction}\n\n${message}` : message;

      const content = await requestGeminiREST({
        apiKey: geminiConfig.key,
        model: geminiConfig.model,
        history,
        message: finalMessage,
        imagesParts,
        timeout,
        providerName: geminiConfig.name,
      });

      const latency = Date.now() - startTime;
      console.log(`  ✅ ${geminiConfig.name} respondeu com sucesso (${latency}ms) [key=${keyMasked}]`);

      try {
        appendIaLog({
          ia_name: `Gemini ${i + 1}`,
          model: geminiConfig.model,
          status: 'OK',
          latency,
          error_message: null,
          selected_key_index: i + 1
        });
      } catch {}

      return {
        success: true,
        content: String(content).trim(),
        error: null,
        provider: 'gemini',
        model: geminiConfig.model,
        modelName: geminiConfig.name,
        latency,
        funnelPosition: i + 1,
        funnelTotal: GEMINI_FUNNEL.length
      };

    } catch (error: any) {
      const latency = Date.now() - startTime;
      const errorMsg = error?.message || 'Erro desconhecido';

      const keyMasked = `${String(geminiConfig.key).slice(0, 6)}...${String(geminiConfig.key).slice(-4)}`;
      console.log(`  ❌ ${geminiConfig.name} falhou (${latency}ms) [key=${keyMasked}]: ${errorMsg}`);

      errors.push({
        model: geminiConfig.name,
        error: errorMsg,
        latency
      });

      try {
        const em = String(errorMsg || '').toLowerCase();
        let status = 'ERROR';
        if (em.includes('timeout') || em.includes('408')) status = 'TIMEOUT';
        else if (em.includes('quota') || em.includes('429')) status = 'QUOTA_EXCEEDED';
        else if (em.includes('401') || em.includes('403')) status = 'AUTH_ERROR';
        else if (em.includes('404')) status = 'NOT_FOUND';
        else if (em.includes('500') || em.includes('502') || em.includes('503') || em.includes('504')) status = 'SERVER_ERROR';
        appendIaLog({
          ia_name: `Gemini ${i + 1}`,
          model: geminiConfig.model,
          status,
          latency,
          error_message: String(errorMsg),
          selected_key_index: i + 1
        });
      } catch {}

      if (!isRetryableGeminiError(error)) {
        console.log('  ⚠️  Erro não-retryable detectado, abortando funil');
        break;
      }

      if (i === GEMINI_FUNNEL.length - 1) {
        console.log('  ❌ Todos os modelos Gemini falharam');
      }
    }
  }

  return {
    success: false,
    content: null,
    error: 'GEMINI_FUNNEL_FAILED',
    provider: 'gemini',
    errors,
    funnelTotal: GEMINI_FUNNEL.length
  };
}

export async function callGemini(message: string, history: HistoryMessage[] = [], options: any = {}): Promise<ProviderResult> {
  console.log('🔵 callGemini() → Redirecionando para tryGeminiFunnel()');
  return await tryGeminiFunnel(message, history, options);
}

export async function callHuggingFace(message: string, history: HistoryMessage[] = []): Promise<ProviderResult> {
  const config: any = getProviderConfig('huggingface');

  if (!config || !config.enabled) {
    return {
      success: false,
      content: null,
      error: 'Hugging Face não configurado ou desabilitado'
    };
  }

  try {
    const prompt = String(formatHistoryForProvider(history, 'string') || '') + `\nUSER: ${message}\nASSISTANT:`;
    const url = `https://api-inference.huggingface.co/models/${config.model}`;

    const response = await withTimeout(
      fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          inputs: prompt,
          options: { wait_for_model: true },
          parameters: {
            max_new_tokens: 500,
            temperature: 0.7,
            top_p: 0.9
          }
        })
      }),
      config.timeout,
      config.name
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const data: any = await response.json();

    let content: any = null;
    if (Array.isArray(data) && data[0]?.generated_text) {
      content = data[0].generated_text;
    } else if (data?.generated_text) {
      content = data.generated_text;
    } else if (typeof data === 'string') {
      content = data;
    }

    if (!content) {
      return {
        success: false,
        content: null,
        error: 'Hugging Face retornou resposta vazia'
      };
    }

    return {
      success: true,
      content: String(content).trim(),
      error: null
    };

  } catch (error: any) {
    console.error(`❌ Erro no Hugging Face: ${String(error?.message || error || '')}`);
    return {
      success: false,
      content: null,
      error: error?.message || 'Erro desconhecido no Hugging Face'
    };
  }
}

export async function callOpenAI(message: string, history: HistoryMessage[] = []): Promise<ProviderResult> {
  const config: any = getProviderConfig('openai');

  if (!config || !config.enabled) {
    return {
      success: false,
      content: null,
      error: 'OpenAI não configurado ou desabilitado'
    };
  }

  try {
    const messages: any[] = formatHistoryForProvider(history, 'openai') as any[];
    messages.push({ role: 'user', content: message });

    const response = await withTimeout(
      fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          max_tokens: 1500,
          temperature: 0.7
        })
      }),
      config.timeout,
      config.name
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const data: any = await response.json();
    const content = data?.choices?.[0]?.message?.content;

    if (!content) {
      return {
        success: false,
        content: null,
        error: 'OpenAI retornou resposta vazia'
      };
    }

    return {
      success: true,
      content: String(content).trim(),
      error: null
    };

  } catch (error: any) {
    console.error(`❌ Erro no OpenAI: ${String(error?.message || error || '')}`);
    return {
      success: false,
      content: null,
      error: error?.message || 'Erro desconhecido no OpenAI'
    };
  }
}

export async function callGroq(message: string, history: HistoryMessage[] = []): Promise<ProviderResult> {
  const config: any = getProviderConfig('groq');

  if (!config || !config.enabled) {
    return {
      success: false,
      content: null,
      error: 'Groq não configurado ou desabilitado'
    };
  }

  try {
    const startTs = Date.now();
    const messages: any[] = formatHistoryForProvider(history, 'groq') as any[];
    messages.push({ role: 'user', content: message });

    async function callGroqOnce(modelName: string): Promise<Response> {
      return await withTimeout(
        fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.apiKey}`
          },
          body: JSON.stringify({
            model: modelName,
            messages,
            max_tokens: 1500,
            temperature: 0.7
          })
        }),
        config.timeout,
        config.name
      );
    }

    const groqCandidates: string[] = [
      config.model,
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768'
    ].filter((m: any, idx: number, arr: any[]) => m && arr.indexOf(m) === idx);

    let response: Response | null = null;
    let lastErrorText = '';
    let lastTriedModel: string | null = null;
    for (let i = 0; i < groqCandidates.length; i++) {
      const modelName = groqCandidates[i];
      lastTriedModel = modelName;
      response = await callGroqOnce(modelName);
      if (response.ok) break;
      const errText = await response.text().catch(() => '');
      lastErrorText = errText;
      if (errText.includes('model_decommissioned')) {
        console.warn(`⚠️ Modelo Groq descontinuado (${modelName}). Tentando próximo fallback...`);
        continue;
      }
      const finalText = errText || `HTTP ${response.status}`;
      throw new Error(`HTTP ${response.status}: ${finalText}`);
    }

    if (!response || !response.ok) {
      throw new Error(`HTTP ${(response as any)?.status || 500}: ${lastErrorText || 'Groq request failed'}`);
    }

    const data: any = await response.json();
    const content = data?.choices?.[0]?.message?.content;

    if (!content) {
      return {
        success: false,
        content: null,
        error: 'Groq retornou resposta vazia'
      };
    }

    const latency = Date.now() - startTs;
    try {
      appendIaLog({
        ia_name: 'Fallback Groq',
        model: lastTriedModel || config.model,
        status: 'OK',
        latency,
        error_message: null,
        selected_key_index: null
      });
    } catch {}

    return {
      success: true,
      content: String(content).trim(),
      error: null
    };

  } catch (error: any) {
    console.error(`❌ Erro no Groq: ${String(error?.message || error || '')}`);
    try {
      const em = String(error?.message || '').toLowerCase();
      let status = 'ERROR';
      if (em.includes('timeout') || em.includes('408')) status = 'TIMEOUT';
      else if (em.includes('quota') || em.includes('429')) status = 'QUOTA_EXCEEDED';
      else if (em.includes('401') || em.includes('403')) status = 'AUTH_ERROR';
      else if (em.includes('404')) status = 'NOT_FOUND';
      else if (em.includes('500') || em.includes('502') || em.includes('503') || em.includes('504')) status = 'SERVER_ERROR';
      appendIaLog({
        ia_name: 'Fallback Groq',
        model: getProviderConfig('groq')?.model || null,
        status,
        latency: null,
        error_message: String(error?.message || ''),
        selected_key_index: null
      });
    } catch {}
    return {
      success: false,
      content: null,
      error: error?.message || 'Erro desconhecido no Groq'
    };
  }
}

export const PROVIDERS_MAP: Record<string, (message: string, history?: any[], options?: any) => Promise<ProviderResult>> = {
  gemini: callGemini,
  huggingface: callHuggingFace,
  openai: callOpenAI,
  groq: callGroq
};

export async function callProvider(providerName: string, message: string, history: any[] = [], options: any = {}): Promise<ProviderResult> {
  const providerFn = (PROVIDERS_MAP as any)[providerName];

  if (!providerFn) {
    return {
      success: false,
      content: null,
      error: `Provedor '${providerName}' não encontrado`
    };
  }

  return await providerFn(message, history, options);
}
