// In-memory metrics compatible with Chat-Imob style
export type ProviderMetric = { calls: number; success: number; errors: number; latencies: number[] };
export type MetricsShape = {
  providers: Record<string, ProviderMetric>;
  search: { totalCalls: number; cacheHits: number; errors: number; totalItems: number; latencies: number[] };
  geminiKeys: Record<string, { uses: number; errors: number; healthy: boolean; lastError: string }>;
};

const metrics: MetricsShape = {
  providers: {},
  search: { totalCalls: 0, cacheHits: 0, errors: 0, totalItems: 0, latencies: [] },
  geminiKeys: {},
};

function recArr(arr: number[], v: number, limit = 200) {
  arr.push(v);
  if (arr.length > limit) arr.shift();
}

export function recordProviderCall(provider: string, payload: { ok: boolean; latencyMs?: number }) {
  const p = (metrics.providers[provider] = metrics.providers[provider] || { calls: 0, success: 0, errors: 0, latencies: [] });
  p.calls += 1;
  if (payload.ok) p.success += 1; else p.errors += 1;
  if (typeof payload.latencyMs === 'number') recArr(p.latencies, payload.latencyMs);
}

export function recordSearch(payload: { fromCache?: boolean; ok: boolean; numItems?: number; latencyMs?: number }) {
  const s = metrics.search;
  s.totalCalls += 1;
  if (payload.fromCache) s.cacheHits += 1;
  if (!payload.ok) s.errors += 1;
  if (typeof payload.numItems === 'number') s.totalItems += payload.numItems;
  if (typeof payload.latencyMs === 'number') recArr(s.latencies, payload.latencyMs);
}

export function recordGeminiKeyEvent(key: string, payload: { ok: boolean; err?: unknown }) {
  const k = key ? key.slice(0, 8) : 'unknown';
  const s = (metrics.geminiKeys[k] = metrics.geminiKeys[k] || { uses: 0, errors: 0, healthy: true, lastError: '' });
  s.uses += 1;
  if (!payload.ok) {
    s.errors += 1; s.healthy = false; s.lastError = String(payload.err || '');
  } else s.healthy = true;
}

function summarizeLatencies(arr: number[]) {
  if (!arr.length) return { count: 0, p50: 0, p95: 0, max: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const p = (q: number) => sorted[Math.floor((q / 100) * (sorted.length - 1))];
  return { count: arr.length, p50: p(50), p95: p(95), max: sorted[sorted.length - 1] };
}

export function getMetricsSnapshot() {
  const prov: Record<string, any> = {};
  for (const [name, m] of Object.entries(metrics.providers)) {
    prov[name] = { ...m, latencySummary: summarizeLatencies(m.latencies) };
  }
  return {
    providers: prov,
    search: { ...metrics.search, latencySummary: summarizeLatencies(metrics.search.latencies) },
    geminiKeys: metrics.geminiKeys,
    ts: Date.now(),
  };
}
