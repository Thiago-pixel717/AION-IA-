import { Md5 } from "https://deno.land/std@0.168.0/hash/md5.ts";

// In-memory cache with TTL similar to Chat-Imob
const CACHE_TTL_MS = 30 * 60 * 1000; // 30min

type CacheEntry = { response: string; provider: string; timestamp: number; expiresAt: number };
const CACHE = new Map<string, CacheEntry>();

export function generatePromptHash(message: string, history: Array<{ role: string; content: string }> = []) {
  const payload = JSON.stringify({
    message: String(message || ""),
    history: (history || []).map((h) => ({ role: h.role, content: h.content })),
  });
  const md5 = new Md5();
  md5.update(payload);
  return md5.toString();
}

export function getCachedResponse(promptHash: string): { response: string; provider: string; age_ms: number; cached: boolean } | null {
  const entry = CACHE.get(promptHash);
  if (!entry) return null;
  const now = Date.now();
  if (now > entry.expiresAt) {
    CACHE.delete(promptHash);
    return null;
  }
  return { response: entry.response, provider: entry.provider, age_ms: now - entry.timestamp, cached: true };
}

export function setCachedResponse(promptHash: string, response: string, provider: string) {
  const now = Date.now();
  CACHE.set(promptHash, { response, provider, timestamp: now, expiresAt: now + CACHE_TTL_MS });
  cleanExpiredCache();
}

function cleanExpiredCache() {
  const now = Date.now();
  let cleaned = 0;
  for (const [key, value] of CACHE.entries()) {
    if (now > value.expiresAt) { CACHE.delete(key); cleaned++; }
  }
  if (cleaned > 0) console.log(`🧹 Cache: ${cleaned} entradas expiradas removidas`);
}

export function getCacheStats() {
  const now = Date.now();
  let active = 0, expired = 0;
  for (const v of CACHE.values()) { if (now > v.expiresAt) expired++; else active++; }
  return { total: CACHE.size, active, expired, ttl_minutes: CACHE_TTL_MS / 60000 };
}

export function clearCache() {
  const size = CACHE.size; CACHE.clear(); console.log(`🧹 Cache limpo: ${size} entradas removidas`); return size;
}
