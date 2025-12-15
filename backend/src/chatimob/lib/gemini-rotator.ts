import { recordGeminiKeyEvent } from './metrics';
import { appendIaLog } from './ia-logs';

type Part = { text: string };
export type HistoryItem = { role: 'user' | 'model'; parts: Part[] };

type GeminiFunnelSlot = { key: string; model: string; name: string };

function splitList(v?: string) { return (v || '').split(',').map(s => s.trim()).filter(Boolean); }

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function normalizeModel(m?: string): string {
  if (!m) return '';
  const x = String(m).trim();
  const map: Record<string, string> = {
    // Prefer stable aliases commonly supported by v1beta
    'gemini-pro-1.5-latest': 'gemini-1.5-pro-latest',
    'gemini-1.5-flash': 'gemini-1.5-flash-latest',
    'gemini-1.5-pro': 'gemini-1.5-pro-latest',
    // Some configs may pin suffixes; map to -latest as a safe default
    'gemini-1.5-flash-001': 'gemini-1.5-flash-latest',
    'gemini-1.5-flash-002': 'gemini-1.5-flash-latest',
    'gemini-1.5-pro-001': 'gemini-1.5-pro-latest',
    'gemini-1.5-pro-002': 'gemini-1.5-pro-latest',
  };
  return map[x] || x;
}

 function sleep(ms: number) {
   return new Promise<void>((resolve) => setTimeout(resolve, ms));
 }

 function extractHttpStatus(errorMsg: string): number | null {
   const m = /HTTP\s+(\d{3})\b/i.exec(String(errorMsg || ''));
   if (!m) return null;
   const n = Number(m[1]);
   return Number.isFinite(n) ? n : null;
 }

 function isModelNotFoundError(errorMsg: string): boolean {
   const em = String(errorMsg || '').toLowerCase();
   const status = extractHttpStatus(em);
   if (status === 404) return true;
   if (status === 400 && (em.includes('model') || em.includes('not found') || em.includes('unsupported') || em.includes('unknown'))) return true;
   return false;
 }

 function shouldTryModelFallback(model: string, errorMsg: string): boolean {
  const em = String(errorMsg || '').toLowerCase();
  const status = extractHttpStatus(em);
  const m = normalizeModel(model).toLowerCase();
  if (!m.startsWith('gemini-2.0')) return false;
  if (status === 403) {
    // Trocar modelo não resolve quando a chave foi explicitamente marcada como vazada.
    if (em.includes('reported as leaked')) return false;
    return true;
  }
  return isModelNotFoundError(em);
}

 function getModelFallbacks(primaryModel: string): string[] {
  const primary = normalizeModel(primaryModel);
  const envFallbacks = splitList(process.env.GEMINI_MODEL_FALLBACKS)
    .map(normalizeModel)
    .filter(Boolean)
    .filter((m) => m !== primary);
  if (envFallbacks.length) return uniq(envFallbacks);

  const ml = primary.toLowerCase();
  if (!ml.startsWith('gemini-2.0')) return [];
  if (ml.includes('pro')) {
    return uniq(['gemini-1.5-pro', 'gemini-1.5-flash'].map(normalizeModel).filter(Boolean));
  }
  return uniq(['gemini-1.5-flash', 'gemini-1.5-pro'].map(normalizeModel).filter(Boolean));
}

 async function backoffForGeminiError(errorMsg: string, attempt: number): Promise<void> {
   const em = String(errorMsg || '').toLowerCase();
   const status = extractHttpStatus(em);
   let baseMs = 0;

   if (status === 429 || em.includes('rate limit') || em.includes('quota')) baseMs = 600;
   else if (status === 403 || status === 401) baseMs = 250;
   else if (status === 503 || status === 502 || status === 504 || status === 500 || em.includes('overloaded') || em.includes('unavailable')) baseMs = 400;

   if (!baseMs) return;
   const jitter = Math.floor(Math.random() * 150);
   const extra = Math.min(300, Math.max(0, attempt) * 75);
   await sleep(baseMs + jitter + extra);
 }

function buildGeminiFunnel(modelName?: string): GeminiFunnelSlot[] {
  const slot1Key = process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';

  const funnel: GeminiFunnelSlot[] = [
    {
      key: slot1Key,
      model: normalizeModel(process.env.GEMINI_MODEL_1 || modelName || 'gemini-2.0-flash'),
      name: process.env.GEMINI_MODEL_1 || 'Gemini Slot 1'
    },
    {
      key: process.env.GEMINI_API_KEY_2 || '',
      model: normalizeModel(process.env.GEMINI_MODEL_2 || modelName || 'gemini-2.0-flash'),
      name: process.env.GEMINI_MODEL_2 || 'Gemini Slot 2'
    },
    {
      key: process.env.GEMINI_API_KEY_3 || '',
      model: normalizeModel(process.env.GEMINI_MODEL_3 || modelName || 'gemini-2.0-flash'),
      name: process.env.GEMINI_MODEL_3 || 'Gemini Slot 3'
    },
    {
      key: process.env.GEMINI_API_KEY_4 || '',
      model: normalizeModel(process.env.GEMINI_MODEL_4 || modelName || 'gemini-2.0-flash'),
      name: process.env.GEMINI_MODEL_4 || 'Gemini Slot 4'
    },
  ].filter((g) => !!g.key);

  const fallbackKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (fallbackKey && fallbackKey !== slot1Key) {
    funnel.push({
      key: fallbackKey,
      model: normalizeModel(process.env.GEMINI_MODEL || modelName || 'gemini-2.0-flash'),
      name: process.env.GEMINI_MODEL || 'Gemini Fallback'
    });
  }

  const extraKeys = splitList(process.env.GEMINI_KEYS);
  for (const key of extraKeys) {
    if (!key) continue;
    if (funnel.some((g) => g.key === key)) continue;
    funnel.push({
      key,
      model: normalizeModel(modelName || process.env.GEMINI_MODEL || 'gemini-2.0-flash'),
      name: 'Gemini Keys'
    });
  }

  return funnel;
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

function classifyGeminiStatus(errorMsg: string): string {
  const em = String(errorMsg || '').toLowerCase();
  if (em.includes('timeout') || em.includes('408')) return 'TIMEOUT';
  if (em.includes('quota') || em.includes('429')) return 'QUOTA_EXCEEDED';
  if (em.includes('401') || em.includes('403')) return 'AUTH_ERROR';
  if (em.includes('404')) return 'NOT_FOUND';
  if (em.includes('500') || em.includes('502') || em.includes('503') || em.includes('504')) return 'SERVER_ERROR';
  return 'ERROR';
}

function historyItemText(item: HistoryItem): string {
  const parts = Array.isArray(item?.parts) ? item.parts : [];
  return parts.map((p) => String((p as any)?.text || '')).join('');
}

function normalizeHistoryItems(history: HistoryItem[]): HistoryItem[] {
  const h = (Array.isArray(history) ? history : []).map(
    (m): HistoryItem => ({
      role: m?.role === 'model' ? 'model' : 'user',
      parts: Array.isArray(m?.parts)
        ? m.parts.map((p) => ({ text: String((p as any)?.text || '') }))
        : [{ text: '' }]
    })
  );
  while (h.length > 0 && h[0].role === 'model') h.shift();
  return h;
}

async function requestGeminiREST(args: { apiKey: string; model: string; history: HistoryItem[]; userMessage: string; timeoutMs: number }): Promise<string> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), args.timeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.model)}:generateContent?key=${encodeURIComponent(args.apiKey)}`;

    const contents: any[] = normalizeHistoryItems(args.history).map((h) => ({
      role: h.role,
      parts: Array.isArray(h.parts) ? h.parts.map((p) => ({ text: String((p as any)?.text || '') })) : [{ text: '' }],
    }));

    const um = String(args.userMessage || '').trim();
    if (um) contents.push({ role: 'user', parts: [{ text: um }] });

    while (contents.length && contents[0]?.role !== 'user') contents.shift();
    if (!contents.length) throw new Error('empty_prompt');

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        generationConfig: { maxOutputTokens: 2000, temperature: 0.7 }
      }),
      signal: controller.signal
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => '')}`);
    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text).filter(Boolean).join('') || '';
    if (!text) throw new Error('Resposta vazia');
    return text;
  } finally {
    clearTimeout(id);
  }
}

export async function callGeminiWithRotation(args: { modelName?: string; history: HistoryItem[]; system?: string; timeoutMs?: number }): Promise<{ text: string; selectedKeyIndex: number; selectedModel?: string }> {
  const timeoutMs = typeof args.timeoutMs === 'number' ? args.timeoutMs : 15000;
  const funnel = buildGeminiFunnel(args.modelName);
  if (!funnel.length) throw new Error('No Gemini API keys configured');

  const history = Array.isArray(args.history) ? args.history : [];
  let lastUserIdx = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.role === 'user') { lastUserIdx = i; break; }
  }
  if (lastUserIdx < 0) throw new Error('empty_user_message');

  const userMessage = historyItemText(history[lastUserIdx]);
  const conversationHistory = history.slice(0, lastUserIdx);

  const system = String(args.system || '').trim();
  const finalMessage = system ? `${system}\n\n${userMessage}` : userMessage;
  if (!String(finalMessage || '').trim()) throw new Error('empty_user_message');

  let lastError: any = null;

  outer: for (let i = 0; i < funnel.length; i++) {
    const geminiConfig = funnel[i];
    const primaryModel = geminiConfig.model;
    const modelsToTry = uniq([primaryModel, ...getModelFallbacks(primaryModel)]);
    let allowFallbackModels = false;

    for (let mi = 0; mi < modelsToTry.length; mi++) {
      if (mi > 0 && !allowFallbackModels) break;

      const modelToUse = modelsToTry[mi];
      const startTime = Date.now();
      try {
        const content = await requestGeminiREST({
          apiKey: geminiConfig.key,
          model: modelToUse,
          history: conversationHistory,
          userMessage: finalMessage,
          timeoutMs,
        });

        const latency = Date.now() - startTime;
        try { recordGeminiKeyEvent(geminiConfig.key, { ok: true }); } catch {}
        try {
          appendIaLog({
            ia_name: `Gemini ${i + 1}`,
            model: modelToUse,
            status: 'OK',
            latency,
            error_message: null,
            selected_key_index: i + 1
          });
        } catch {}

        return { text: String(content).trim(), selectedKeyIndex: i, selectedModel: modelToUse };

      } catch (error: any) {
        lastError = error;
        const latency = Date.now() - startTime;
        const errorMsg = String(error?.message || error || '');
        try { recordGeminiKeyEvent(geminiConfig.key, { ok: false, err: errorMsg }); } catch {}
        try {
          appendIaLog({
            ia_name: `Gemini ${i + 1}`,
            model: modelToUse,
            status: classifyGeminiStatus(errorMsg),
            latency,
            error_message: errorMsg,
            selected_key_index: i + 1
          });
        } catch {}

        const canTryFallbackModel =
          mi === 0 &&
          modelsToTry.length > 1 &&
          shouldTryModelFallback(primaryModel, errorMsg);

        const canTryNextFallbackModel =
          mi > 0 &&
          mi < modelsToTry.length - 1 &&
          isModelNotFoundError(errorMsg);

        if (canTryFallbackModel) {
          allowFallbackModels = true;
          await backoffForGeminiError(errorMsg, mi);
          continue;
        }

        if (canTryNextFallbackModel) {
          await backoffForGeminiError(errorMsg, mi);
          continue;
        }

        if (!isRetryableGeminiError(error)) break outer;
        await backoffForGeminiError(errorMsg, mi);
        break;
      }
    }
  }

  const lastMsg = String((lastError as any)?.message || lastError || '');
  throw new Error(`GEMINI_FUNNEL_FAILED: ${lastMsg || 'unknown_error'}`);
}
