import { recordSearch } from './metrics';

type SearchItem = { title: string; link: string; snippet: string; displayLink?: string };
type SearchOpts = { timeoutMs?: number; timeout?: number; max?: number; num?: number; maxResults?: number };
type UsedIndices = { keyIndex: number|null; cxIndex: number|null };
type GoogleSearchFunnelSlot = { key: string; cx: string; name: string };

function splitList(v?: string) { return (v || '').split(',').map(s => s.trim()).filter(Boolean); }

function getGoogleSearchKeys(): string[] {
  const keyCandidates = [
    process.env.GOOGLE_SEARCH_KEY,
    ...splitList(process.env.GOOGLE_SEARCH_KEYS),
    process.env.GOOGLE_SEARCH_KEY_1,
    process.env.GOOGLE_SEARCH_KEY_2,
    process.env.GOOGLE_SEARCH_KEY_3,
    process.env.GOOGLE_SEARCH_KEY_4,
  ];
  return keyCandidates.filter(Boolean) as string[];
}

function getGoogleSearchCxs(): string[] {
  const cxCandidates = [
    process.env.GOOGLE_CX,
    ...splitList(process.env.GOOGLE_CXS),
    process.env.GOOGLE_CX_1,
    process.env.GOOGLE_CX_2,
    process.env.GOOGLE_CX_3,
    process.env.GOOGLE_CX_4,
  ];
  return cxCandidates.filter(Boolean) as string[];
}

function isRetryableSearchError(error: unknown) {
  const errorStr = String((error as any)?.message || error || '').toLowerCase();
  const retryableErrors = [
    '429',
    'quota',
    'rate limit',
    'limit exceeded',
    'timeout',
    '500',
    '502',
    '503',
    '504',
    'econnrefused',
    'enotfound',
    'etimedout',
  ];
  return retryableErrors.some(err => errorStr.includes(err));
}

function resolveTimeoutMs(opts: SearchOpts): number {
  if (typeof opts.timeoutMs === 'number') return opts.timeoutMs;
  if (typeof opts.timeout === 'number') return opts.timeout;
  return 10000;
}

function resolveMax(opts: SearchOpts): number | undefined {
  const raw = typeof opts.max === 'number'
    ? opts.max
    : (typeof opts.num === 'number' ? opts.num : (typeof opts.maxResults === 'number' ? opts.maxResults : undefined));
  if (typeof raw !== 'number') return undefined;
  if (!Number.isFinite(raw) || raw <= 0) return undefined;
  return Math.floor(raw);
}

async function googleCustomSearchInternal(query: string, opts: SearchOpts = {}): Promise<{ items: SearchItem[]; used: UsedIndices; error: string | null; totalResults: number | null }> {
  const timeoutMs = resolveTimeoutMs(opts);
  const max = resolveMax(opts);
  const start = Date.now();
  const funnel = GOOGLE_SEARCH_FUNNEL;
  const items: SearchItem[] = [];
  let used: UsedIndices = { keyIndex: null, cxIndex: null };
  let hadError = false;
  let hadOk = false;
  let lastError: string | null = null;
  let totalResults: number | null = null;

  if (!funnel.length) {
    try { console.warn('[google_search] missing_keys_or_cx', { keys: 0, cxs: 0 }); } catch {}
    try { recordSearch({ ok: false, numItems: 0, latencyMs: Date.now() - start }); } catch {}
    return { items, used, error: 'missing_keys_or_cx', totalResults };
  }

  const q = String(query || '').trim();
  if (!q) {
    try { recordSearch({ ok: false, numItems: 0, latencyMs: Date.now() - start }); } catch {}
    return { items, used, error: 'empty_query', totalResults };
  }

  for (let i = 0; i < funnel.length; i++) {
    const slot = funnel[i];
    const key = slot.key;
    const cx = slot.cx;
    try {
      try { console.info('search.attempt', { keyIndex: i, name: slot.name }); } catch {}
      const n = max ? Math.max(1, Math.min(10, max)) : undefined;
      const numPart = typeof n === 'number' ? `&num=${encodeURIComponent(String(n))}` : '';
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(q)}&gl=br&hl=pt-BR&lr=lang_pt${numPart}`;
      const res = await fetchWithTimeout(url, timeoutMs);
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const errMsg = `HTTP ${res.status}: ${body}`;
        lastError = errMsg;
        hadError = true;
        try { console.warn('[google_search] http_error', { status: res.status, keyIndex: i }); } catch {}
        if (!isRetryableSearchError(errMsg)) break;
        continue;
      }
      const data: any = await res.json();
      const found: SearchItem[] = (data?.items || []).map((it: any) => ({ title: it.title, link: it.link, snippet: it.snippet, displayLink: it.displayLink }));
      hadOk = true;
      used = { keyIndex: i, cxIndex: i };
      try { console.info('search.usedKeyIndex', { usedKeyIndex: i }); } catch {}
      const tr = data?.searchInformation?.totalResults;
      if (typeof tr === 'string') {
        const parsed = Number(tr);
        if (Number.isFinite(parsed)) totalResults = parsed;
      } else if (typeof tr === 'number') {
        totalResults = tr;
      }
      if (found.length === 0) {
        try { console.info('[google_search] no_items', { keyIndex: i }); } catch {}
        try { console.info('search.itemsCount', { itemsCount: 0 }); } catch {}
        try { recordSearch({ ok: true, numItems: 0, latencyMs: Date.now() - start }); } catch {}
        return { items: [], used, error: null, totalResults };
      }
      for (const it of found) {
        items.push(it);
        if (typeof max === 'number' && items.length >= max) break;
      }
      try { console.info('search.itemsCount', { itemsCount: items.length }); } catch {}
      try { console.info('[google_search] success', { total: items.length, keyIndex: i }); } catch {}
      try { recordSearch({ ok: true, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
      return { items, used, error: null, totalResults };
    } catch (err) {
      const msg = String((err as any)?.message || err || '');
      lastError = msg;
      hadError = true;
      try { console.warn('[google_search] fetch_error', { keyIndex: i, error: msg }); } catch {}
      if (!isRetryableSearchError(msg)) break;
      continue;
    }
  }

  try { recordSearch({ ok: hadOk || !hadError, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
  return { items, used, error: lastError, totalResults };
}

// Debug variant: returns items and the key/cx indices used (if any)
export async function googleCustomSearchDebug(query: string, opts: SearchOpts = {}): Promise<{ items: SearchItem[]; used: UsedIndices; error: string | null; totalResults: number | null }> {
  return googleCustomSearchInternal(query, opts);
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { signal: controller.signal }); } finally { clearTimeout(id); }
}

export async function googleCustomSearch(query: string, opts: { timeoutMs?: number, max?: number } = {}) {
  const r = await googleCustomSearchInternal(query, opts);
  return r.items;
}

function buildGoogleSearchFunnel() {
  const slots = [
    { key: process.env.GOOGLE_SEARCH_KEY_1, cx: process.env.GOOGLE_CX_1, name: 'Google Search 1' },
    { key: process.env.GOOGLE_SEARCH_KEY_2, cx: process.env.GOOGLE_CX_2, name: 'Google Search 2' },
    { key: process.env.GOOGLE_SEARCH_KEY_3, cx: process.env.GOOGLE_CX_3, name: 'Google Search 3' },
    { key: process.env.GOOGLE_SEARCH_KEY, cx: process.env.GOOGLE_CX, name: 'Google Search Fallback' },
  ].filter((s): s is GoogleSearchFunnelSlot => !!s.key && !!s.cx);
  return slots;
}

export const GOOGLE_SEARCH_FUNNEL = buildGoogleSearchFunnel();

export function getGoogleSearchFunnelInfo() {
  return { enabled: GOOGLE_SEARCH_FUNNEL.length > 0, count: GOOGLE_SEARCH_FUNNEL.length, keys: GOOGLE_SEARCH_FUNNEL.map((g) => ({ name: g.name, hasKey: !!g.key, hasCx: !!g.cx })) };
}

export async function tryGoogleSearchFunnel(query: string, opts: SearchOpts = {}) {
  const timeoutMs = resolveTimeoutMs(opts);
  const max = resolveMax(opts) ?? 3;
  const start = Date.now();
  const r = await googleCustomSearchInternal(query, { timeoutMs, max });
  const latency = Date.now() - start;
  const funnelTotal = GOOGLE_SEARCH_FUNNEL.length;
  const funnelPosition = r.used.keyIndex !== null ? (r.used.keyIndex + 1) : null;
  if (r.error === 'missing_keys_or_cx') {
    return { success: false, results: [], error: 'Nenhuma chave Google Search configurada', source: 'google_search' as const, latency, funnelTotal };
  }
  if (!r.items.length && r.error) {
    return { success: false, results: [], error: 'GOOGLE_SEARCH_FUNNEL_FAILED', source: 'google_search' as const, latency, funnelTotal, lastError: r.error };
  }
  return { success: true, results: r.items, error: null, source: 'google_search' as const, latency, used: r.used, funnelPosition, funnelTotal, totalResults: r.totalResults };
}

export async function webSearch(query: string, opts: SearchOpts = {}) {
  return tryGoogleSearchFunnel(query, opts);
}

export function formatResults(items: SearchItem[]): string {
  if (!items || !items.length) return '';
  let out = 'Resultados de pesquisa:\n\n';
  let idx = 1;
  for (const it of items) {
    out += `${idx++}. ${it.title}\n   ${it.snippet}\n   (${it.link})\n`;
    out += '\n';
  }
  return out.trim();
}
