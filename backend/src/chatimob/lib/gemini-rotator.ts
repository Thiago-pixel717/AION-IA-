import { recordGeminiKeyEvent } from './metrics';

type Part = { text: string };
type HistoryItem = { role: 'user'|'model'; parts: Part[] };
type KeyHealth = { healthy: boolean; errors: number; cooldownUntil: number; lastError: string };

const keyHealth = new Map<string, KeyHealth>();
const lastUsedAt = new Map<string, number>();
let rrIndex = 0;

const COOLDOWN_MS = 1000 * 60 * 2;
const MIN_INTERVAL_MS = Number(process.env.GEMINI_KEY_MIN_INTERVAL_MS || 200);

function splitList(v?: string) { return (v || '').split(',').map(s => s.trim()).filter(Boolean); }

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function normalizeModel(m?: string): string {
  if (!m) return '';
  const x = String(m).trim();
  const map: Record<string, string> = {
    'gemini-1.5-flash': 'gemini-1.5-flash-002',
    'gemini-1.5-pro': 'gemini-1.5-pro-002',
    'gemini-pro-1.5-latest': 'gemini-1.5-pro-002',
  };
  return map[x] || x;
}

function getGeminiKeys(): string[] {
  const candidates = [
    ...splitList(process.env.GEMINI_KEYS),
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ].filter(Boolean) as string[];
  return uniq(candidates);
}

function isKeyAvailable(key: string) {
  const s = keyHealth.get(key);
  if (!s) return true;
  if (s.healthy) return true;
  return Date.now() > (s.cooldownUntil || 0);
}

function pickNextKey(keys: string[]): string {
  const attempts = keys.length;
  for (let i = 0; i < attempts; i++) {
    const idx = rrIndex++ % keys.length;
    const k = keys[idx];
    if (isKeyAvailable(k)) return k;
  }
  return keys[rrIndex++ % keys.length];
}

function markKeyFailed(key: string, err: unknown) {
  const now = Date.now();
  const errMsg = String((err as any)?.message || err || '');
  const prev = keyHealth.get(key) || { healthy: true, errors: 0, cooldownUntil: 0, lastError: '' };
  keyHealth.set(key, { healthy: false, errors: (prev.errors || 0) + 1, cooldownUntil: now + COOLDOWN_MS, lastError: errMsg });
  try { recordGeminiKeyEvent(key, { ok: false, err: errMsg }); } catch {}
}

function markKeyHealthy(key: string) {
  keyHealth.set(key, { healthy: true, errors: 0, cooldownUntil: 0, lastError: '' });
  try { recordGeminiKeyEvent(key, { ok: true }); } catch {}
}

async function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function enforceMinInterval(key: string) {
  const last = lastUsedAt.get(key) || 0;
  const now = Date.now();
  const waitMs = MIN_INTERVAL_MS - (now - last);
  if (waitMs > 0 && waitMs < 10_000) await sleep(waitMs);
}

async function requestGeminiREST(apiKey: string, model: string, history: HistoryItem[], system: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const contents: any[] = (history || []).map((h) => ({
      role: h.role,
      parts: Array.isArray(h.parts) ? h.parts.map((p) => ({ text: String((p as any)?.text || '') })) : [{ text: '' }],
    }));
    if (system) {
      let lastUserIdx = -1;
      for (let i = contents.length - 1; i >= 0; i--) {
        if (contents[i]?.role === 'user') { lastUserIdx = i; break; }
      }
      if (lastUserIdx >= 0) {
        const cur = String(contents[lastUserIdx]?.parts?.[0]?.text || '');
        const merged = `${system}\n\n${cur}`.trim();
        contents[lastUserIdx] = { ...contents[lastUserIdx], parts: [{ text: merged }] };
      } else {
        contents.unshift({ role: 'user', parts: [{ text: system }] });
      }
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents, generationConfig: { temperature: 0.7, maxOutputTokens: 1000 } }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => '')}`);
    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
    if (!text) throw new Error('empty');
    return text;
  } finally {
    clearTimeout(id);
  }
}

export async function callGeminiWithRotation(args: { modelName?: string; modelCandidates?: string[]; history: HistoryItem[]; system?: string; timeoutMs?: number }): Promise<{ text: string; selectedKeyIndex: number; selectedModel?: string }> {
  const timeoutMs = typeof args.timeoutMs === 'number' ? args.timeoutMs : 15000;
  const keys = getGeminiKeys();
  if (!keys.length) throw new Error('No Gemini API keys configured');

  const modelCandidates = uniq([
    ...(Array.isArray(args.modelCandidates) ? args.modelCandidates : []),
    args.modelName,
    process.env.GEMINI_MODEL_1,
    process.env.GEMINI_MODEL_2,
    process.env.GEMINI_MODEL_3,
    process.env.GEMINI_MODEL_4,
    process.env.GEMINI_MODEL,
    'gemini-2.0-flash',
  ].map(normalizeModel).filter(Boolean));

  let lastError: any = null;
  const tried: string[] = [];

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const key = pickNextKey(keys);
    tried.push(key);
    const keyIndex = Math.max(0, keys.indexOf(key));
    try {
      await enforceMinInterval(key);
      let lastModelErr: any = null;
      for (const modelName of modelCandidates) {
        try {
          const text = await requestGeminiREST(key, modelName, args.history, args.system || '', timeoutMs);
          markKeyHealthy(key);
          lastUsedAt.set(key, Date.now());
          return { text, selectedKeyIndex: keyIndex, selectedModel: modelName };
        } catch (err) {
          lastModelErr = err;
          const msg = String((err as any)?.message || err || '').toLowerCase();
          if (msg.includes('http 404') || msg.includes('not found')) {
            continue;
          }
          throw err;
        }
      }
      throw lastModelErr || new Error('All Gemini models failed');
    } catch (err) {
      lastError = err;
      markKeyFailed(key, err);
      continue;
    }
  }

  const triedLabel = tried.filter(Boolean).map((k) => k.slice(0, 8)).join(',');
  const lastMsg = String((lastError as any)?.message || lastError || '');
  throw new Error(`All Gemini keys failed. Tried: ${triedLabel}. Last: ${lastMsg}`);
}
