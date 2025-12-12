import crypto from 'crypto';

const CACHE_TTL_MS = 30 * 60 * 1000;

type CacheEntry = { response: string; provider: string; timestamp: number; expiresAt: number };
const CACHE = new Map<string, CacheEntry>();

export function generatePromptHash(message: string, history: Array<{ role: string; content: string }> = []) {
  const payload = JSON.stringify({ message: String(message || ''), history: (history || []).map(h => ({ role: h.role, content: h.content })) });
  return crypto.createHash('md5').update(payload).digest('hex');
}

export function getCachedResponse(promptHash: string): { response: string; provider: string; age_ms: number; cached: boolean } | null {
  const entry = CACHE.get(promptHash);
  if (!entry) return null;
  const now = Date.now();
  if (now > entry.expiresAt) { CACHE.delete(promptHash); return null; }
  return { response: entry.response, provider: entry.provider, age_ms: now - entry.timestamp, cached: true };
}

export function setCachedResponse(promptHash: string, response: string, provider: string) {
  const now = Date.now();
  CACHE.set(promptHash, { response, provider, timestamp: now, expiresAt: now + CACHE_TTL_MS });
  cleanExpiredCache();
}

function cleanExpiredCache() {
  const now = Date.now();
  for (const [k, v] of CACHE.entries()) { if (now > v.expiresAt) CACHE.delete(k); }
}

export function clearCache() { const n = CACHE.size; CACHE.clear(); return n; }

export function getCacheStats() {
  const now = Date.now();
  let active = 0, expired = 0;
  for (const v of CACHE.values()) { if (now > v.expiresAt) expired++; else active++; }
  return { total: CACHE.size, active, expired, ttl_minutes: CACHE_TTL_MS / 60000 };
}
