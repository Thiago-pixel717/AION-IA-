import { useEffect, useRef, useState, useCallback } from "react";

function buildApiBase(): string | null {
  const chatUrl = import.meta.env.VITE_BACKEND_CHAT_URL as string | undefined;
  if (chatUrl) {
    try {
      const u = new URL(chatUrl);
      // If points to /chat, assume API at same origin without path prefix
      return `${u.origin}`;
    } catch {}
    // Fallback: remove trailing /chat
    if (chatUrl.endsWith('/chat')) return chatUrl.slice(0, -5);
    return chatUrl.replace(/\/$/, '');
  }
  return null;
}

export type IaStatus = {
  ia_name: string;
  model?: string;
  lastStatus?: string;
  lastLatency?: number;
  lastTimestamp?: number;
  consecutiveFailures?: number;
};

export type IaLog = {
  ia_name: string;
  model?: string;
  status?: string;
  latency?: number;
  selected_key_index?: number;
  timestamp?: number;
};

export default function useIaLogs({ auto = true, intervalMs = 5000 }: { auto?: boolean; intervalMs?: number } = {}) {
  const [logs, setLogs] = useState<IaLog[]>([]);
  const [status, setStatus] = useState<IaStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const hasLoadedRef = useRef(false);
  const lastStatusSigRef = useRef('');
  const lastLogsSigRef = useRef('');

  const API_BASE = buildApiBase();

  const fetchAll = useCallback(async () => {
    if (!API_BASE) return; // gracefully no-op if backend base unknown
    if (!hasLoadedRef.current) setLoading(true);
    setError(null);
    try {
      const [s, l] = await Promise.all([
        fetch(`${API_BASE}/logs/ias/status`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/logs/ias`).then(r => r.ok ? r.json() : []),
      ]);
      const nextStatus: IaStatus[] = Array.isArray(s) ? s : [];
      const nextEvents: IaLog[] = Array.isArray(l) ? l.slice(0, 200) : [];
      const statusSig = JSON.stringify(nextStatus.map(x => [x.ia_name, x.model, x.lastStatus, x.lastLatency, x.lastTimestamp, x.consecutiveFailures]));
      const logsSig = JSON.stringify(nextEvents.slice(0, 60).map(x => [x.ia_name, x.model, x.status, x.latency, x.selected_key_index, x.timestamp]));
      if (statusSig !== lastStatusSigRef.current) {
        setStatus(nextStatus);
        lastStatusSigRef.current = statusSig;
      }
      if (logsSig !== lastLogsSigRef.current) {
        setLogs(nextEvents);
        lastLogsSigRef.current = logsSig;
      }
      hasLoadedRef.current = true;
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar logs.');
    } finally {
      setLoading(false);
    }
  }, [API_BASE]);

  const clear = useCallback(async () => {
    if (!API_BASE) return false;
    try {
      await fetch(`${API_BASE}/logs/ias/clear`).then(() => undefined);
      await fetchAll();
      return true;
    } catch (err: any) {
      setError(err?.message || 'Falha ao limpar logs.');
      return false;
    }
  }, [API_BASE, fetchAll]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  useEffect(() => {
    if (!auto || !API_BASE) return;
    const tick = () => { if (document.visibilityState === 'visible') fetchAll(); };
    const id = window.setInterval(tick, intervalMs);
    timerRef.current = id;
    document.addEventListener('visibilitychange', tick);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [auto, intervalMs, fetchAll, API_BASE]);

  return { logs, status, loading, error, refresh: fetchAll, clear };
}
