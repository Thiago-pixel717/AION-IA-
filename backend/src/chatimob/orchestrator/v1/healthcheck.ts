import { callProvider } from './providers';
import { PROVIDER_ORDER } from './config';

export type ProviderHealth = { provider: string; ok: boolean; error?: string | null; latency?: number | null };

export async function testProvider(name: string): Promise<ProviderHealth> {
  const start = Date.now();
  try {
    const r = await callProvider(name, 'ping', []);
    return { provider: name, ok: !!(r.success && r.content), latency: r.latency ?? Date.now() - start };
  } catch (err) {
    return { provider: name, ok: false, error: String((err as any)?.message || err || ''), latency: Date.now() - start };
  }
}

export async function testAllProviders(): Promise<ProviderHealth[]> {
  const out: ProviderHealth[] = [];
  for (const name of PROVIDER_ORDER) out.push(await testProvider(name));
  return out;
}

export async function testAllProvidersParallel(): Promise<ProviderHealth[]> {
  return Promise.all(PROVIDER_ORDER.map((name) => testProvider(name)));
}

export async function hasAvailableProvider(): Promise<boolean> {
  const res = await testAllProvidersParallel();
  return res.some((r) => r.ok);
}

export async function getFirstAvailableProvider(): Promise<string | null> {
  for (const name of PROVIDER_ORDER) {
    const r = await testProvider(name);
    if (r.ok) return name;
  }
  return null;
}

export const globalHealthMonitor = {
  running: false,
  intervalMs: 60000,
  _timer: 0 as any,
  start() {
    if (this.running) return;
    this.running = true;
    const tick = async () => {
      try { await testAllProvidersParallel(); } catch {}
      if (this.running) this._timer = setTimeout(tick, this.intervalMs);
    };
    tick();
  },
  stop() {
    this.running = false;
    if (this._timer) clearTimeout(this._timer);
  },
};
