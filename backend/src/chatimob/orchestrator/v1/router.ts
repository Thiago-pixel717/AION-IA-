import { callProvider, PROVIDERS_MAP } from './providers';
import { PROVIDER_ORDER } from './config';

export type RouteResult = { success: boolean; content: string | null; provider?: string | null; isPrimary?: boolean; latency?: number | null; errors?: Array<{ provider: string; error: string }>; timestamp?: string; mode?: string };

const providerStats: Record<string, { calls: number; success: number; errors: number; lastLatency?: number | null }> = {};
function recStats(name: string, ok: boolean, latency?: number | null) {
  const p = (providerStats[name] = providerStats[name] || { calls: 0, success: 0, errors: 0, lastLatency: null });
  p.calls += 1; if (ok) p.success += 1; else p.errors += 1; p.lastLatency = latency ?? p.lastLatency;
}

export async function routeToProvider(userMessage: string, history: any[] = []): Promise<RouteResult> {
  const errors: Array<{ provider: string; error: string }> = [];
  for (let i = 0; i < PROVIDER_ORDER.length; i++) {
    const name = PROVIDER_ORDER[i];
    if (!PROVIDERS_MAP[name]) continue;
    try {
      const start = Date.now();
      const r = await callProvider(name, userMessage, history);
      recStats(name, r.success, r.latency ?? Date.now() - start);
      if (r.success && r.content) return { success: true, content: r.content, provider: name, isPrimary: i === 0, latency: r.latency ?? Date.now() - start };
      errors.push({ provider: name, error: r.error || 'unknown' });
    } catch (err) {
      const m = String((err as any)?.message || err || '');
      errors.push({ provider: name, error: m });
      recStats(name, false);
    }
  }
  return { success: false, content: null, provider: null, isPrimary: false, errors };
}

export async function smartRoute(userMessage: string, history: any[] = [], opts: { preferredProvider?: string; taskType?: string } = {}): Promise<RouteResult> {
  const { preferredProvider } = opts;
  const order = [...PROVIDER_ORDER];
  if (preferredProvider && order.includes(preferredProvider)) {
    const idx = order.indexOf(preferredProvider);
    order.splice(idx, 1);
    order.unshift(preferredProvider);
  }
  const errors: Array<{ provider: string; error: string }> = [];
  for (let i = 0; i < order.length; i++) {
    const name = order[i];
    if (!PROVIDERS_MAP[name]) continue;
    try {
      const start = Date.now();
      const r = await callProvider(name, userMessage, history);
      recStats(name, r.success, r.latency ?? Date.now() - start);
      if (r.success && r.content) return { success: true, content: r.content, provider: name, isPrimary: i === 0, latency: r.latency ?? Date.now() - start };
      errors.push({ provider: name, error: r.error || 'unknown' });
    } catch (err) {
      errors.push({ provider: name, error: String((err as any)?.message || err || '') });
      recStats(name, false);
    }
  }
  return { success: false, content: null, provider: null, isPrimary: false, errors };
}

export async function parallelRoute(userMessage: string, history: any[] = [], maxProviders = 2): Promise<RouteResult> {
  const slice = PROVIDER_ORDER.slice(0, Math.max(1, maxProviders));
  const calls = slice.map(async (name) => {
    try {
      const start = Date.now();
      const r = await callProvider(name, userMessage, history);
      recStats(name, r.success, r.latency ?? Date.now() - start);
      return { name, ...r };
    } catch (err) {
      recStats(name, false);
      return { name, success: false, content: null, error: String((err as any)?.message || err || '') };
    }
  });
  const results = await Promise.all(calls);
  const ok = results.filter((r) => r.success && r.content) as Array<any>;
  if (ok.length) {
    ok.sort((a, b) => (a.latency || 1e9) - (b.latency || 1e9));
    return { success: true, content: ok[0].content, provider: ok[0].name, isPrimary: PROVIDER_ORDER[0] === ok[0].name, latency: ok[0].latency || null };
  }
  const errors = results.map((r) => ({ provider: r.name, error: r.error || 'unknown' }));
  return { success: false, content: null, provider: null, isPrimary: false, errors };
}

export function getProviderStats() { return JSON.parse(JSON.stringify(providerStats)); }
export function resetProviderStats() { Object.keys(providerStats).forEach((k) => delete providerStats[k]); }
