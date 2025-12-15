import { callProvider } from './providers';
import { PROVIDER_ORDER, getProviderConfig } from './config';

export type ProviderHealth = { provider: string; status: string; available: boolean; latency: number | null; model?: string | null; error: string | null };
export type HealthReport = { overall: string; timestamp: string; summary: { total: number; available: number; unavailable: number }; providers: ProviderHealth[] };

export async function testProvider(name: string): Promise<ProviderHealth> {
  const config = getProviderConfig(name);
  if (!config || !config.enabled) {
    return {
      provider: name,
      status: 'DISABLED',
      available: false,
      latency: null,
      model: config?.model || null,
      error: 'Provedor não configurado ou desabilitado'
    };
  }
  const start = Date.now();
  try {
    const r = await callProvider(name, 'ping', [{ role: 'system', content: 'Responda apenas com "pong"' }]);
    const latency = r.latency ?? Date.now() - start;
    if (r.success) {
      return { provider: name, status: 'OK', available: true, latency, model: config?.model || null, error: null };
    }
    return { provider: name, status: 'ERROR', available: false, latency, model: config?.model || null, error: String(r.error || 'Erro desconhecido') };
  } catch (err: any) {
    const latency = Date.now() - start;
    const errorMsg = String(err?.message || err || '');
    const em = errorMsg.toLowerCase();
    let status = 'ERROR';
    if (em.includes('timeout')) status = 'TIMEOUT';
    else if (em.includes('quota') || em.includes('429')) status = 'QUOTA_EXCEEDED';
    else if (em.includes('401') || em.includes('403')) status = 'AUTH_ERROR';
    else if (em.includes('404')) status = 'NOT_FOUND';
    else if (em.includes('500') || em.includes('502') || em.includes('503')) status = 'SERVER_ERROR';
    return { provider: name, status, available: false, latency, model: config?.model || null, error: errorMsg || 'Erro desconhecido' };
  }
}

function buildReport(results: ProviderHealth[]): HealthReport {
  const available = results.filter((r) => r.available).length;
  const total = results.length;
  const overallStatus = available > 0 ? 'OPERATIONAL' : 'ALL_DOWN';
  return {
    overall: overallStatus,
    timestamp: new Date().toISOString(),
    summary: { total, available, unavailable: total - available },
    providers: results,
  };
}

export async function testAllProviders(): Promise<HealthReport> {
  const results: ProviderHealth[] = [];
  for (const name of PROVIDER_ORDER) results.push(await testProvider(name));
  return buildReport(results);
}

export async function testAllProvidersParallel(): Promise<HealthReport> {
  const results = await Promise.all(PROVIDER_ORDER.map((name) => testProvider(name)));
  return buildReport(results);
}

export async function hasAvailableProvider(): Promise<boolean> {
  const res = await testAllProvidersParallel();
  return res.providers.some((r) => r.available);
}

export async function getFirstAvailableProvider(): Promise<{ key: string; name?: string; icon?: string; model?: string | null; latency?: number | null } | null> {
  for (const name of PROVIDER_ORDER) {
    const r = await testProvider(name);
    if (r.available) {
      const cfg: any = getProviderConfig(name);
      return { key: name, name: cfg?.name, icon: cfg?.icon, model: cfg?.model || null, latency: r.latency };
    }
  }
  return null;
}

export class HealthMonitor {
  intervalMs: number;
  intervalId: any;
  lastCheck: HealthReport | null;
  history: HealthReport[];
  maxHistory: number;

  constructor(intervalMs = 60000) {
    this.intervalMs = intervalMs;
    this.intervalId = null;
    this.lastCheck = null;
    this.history = [];
    this.maxHistory = 100;
  }

  start() {
    if (this.intervalId) return;
    const tick = async () => {
      try {
        const result = await testAllProvidersParallel();
        this.lastCheck = result;
        this.history.push(result);
        if (this.history.length > this.maxHistory) this.history.shift();
      } catch {}
      this.intervalId = setTimeout(tick, this.intervalMs);
    };
    tick();
  }

  stop() {
    if (this.intervalId) {
      clearTimeout(this.intervalId);
      this.intervalId = null;
    }
  }

  getLastCheck() { return this.lastCheck; }
  getHistory() { return this.history; }
  getStats() {
    if (!this.history.length) return null;
    const stats: Record<string, any> = {};
    for (const provider of PROVIDER_ORDER) {
      const providerChecks = this.history
        .map(h => h.providers.find(p => p.provider === provider))
        .filter(Boolean) as ProviderHealth[];
      const available = providerChecks.filter(c => c.available).length;
      const total = providerChecks.length;
      const latVals = providerChecks.map(c => c.latency).filter((v): v is number => typeof v === 'number');
      const avgLatency = latVals.length ? (latVals.reduce((sum, v) => sum + v, 0) / latVals.length) : null;
      const cfg: any = getProviderConfig(provider);
      stats[provider] = {
        name: cfg?.name || provider,
        uptime: total > 0 ? (available / total * 100).toFixed(2) + '%' : 'N/A',
        avgLatency: avgLatency !== null ? Math.round(avgLatency) + 'ms' : 'N/A',
        checks: total,
        available,
        unavailable: total - available,
      };
    }
    return {
      period: {
        start: this.history[0]?.timestamp,
        end: this.history[this.history.length - 1]?.timestamp,
        checks: this.history.length,
      },
      providers: stats,
    };
  }
}

export const globalHealthMonitor = new HealthMonitor();
