import { recordSearch } from './metrics';

type SearchItem = { title: string; link: string; snippet: string };

function splitList(v?: string) { return (v || '').split(',').map(s => s.trim()).filter(Boolean); }

// Debug variant: returns items and the key/cx indices used (if any)
export async function googleCustomSearchDebug(query: string, opts: { timeoutMs?: number, max?: number } = {}): Promise<{ items: SearchItem[]; used: { keyIndex: number|null; cxIndex: number|null } }> {
  const timeoutMs = opts.timeoutMs ?? 10000;
  const start = Date.now();
  const keyCandidates = [
    process.env.GOOGLE_SEARCH_KEY,
    ...splitList(process.env.GOOGLE_SEARCH_KEYS),
    process.env.GOOGLE_SEARCH_KEY_1,
    process.env.GOOGLE_SEARCH_KEY_2,
    process.env.GOOGLE_SEARCH_KEY_3,
    process.env.GOOGLE_SEARCH_KEY_4,
  ];
  const cxCandidates = [
    process.env.GOOGLE_CX,
    ...splitList(process.env.GOOGLE_CXS),
    process.env.GOOGLE_CX_1,
    process.env.GOOGLE_CX_2,
    process.env.GOOGLE_CX_3,
    process.env.GOOGLE_CX_4,
  ];
  const keys = keyCandidates.filter(Boolean) as string[];
  const cxs = cxCandidates.filter(Boolean) as string[];
  const items: SearchItem[] = [];
  let used: { keyIndex: number|null; cxIndex: number|null } = { keyIndex: null, cxIndex: null };
  if (!keys.length || !cxs.length) {
    try { console.warn('[google_search.debug] missing_keys_or_cx', { keys: keys.length, cxs: cxs.length }); } catch {}
    try { recordSearch({ ok: false, numItems: 0, latencyMs: Date.now() - start }); } catch {}
    return { items, used };
  }
  let hadError = false;
  let hadOk = false;
  for (let ki = 0; ki < keys.length; ki++) {
    const key = keys[ki];
    for (let ci = 0; ci < cxs.length; ci++) {
      const cx = cxs[ci];
      try {
        const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&gl=br&hl=pt-BR&lr=lang_pt`;
        const res = await fetchWithTimeout(url, timeoutMs);
        if (!res.ok) { hadError = true; continue; }
        const data: any = await res.json();
        const found = (data?.items || []).map((i: any) => ({ title: i.title, link: i.link, snippet: i.snippet }));
        for (const it of found) {
          items.push(it);
          if (opts.max && items.length >= opts.max) {
            used = { keyIndex: ki, cxIndex: ci };
            try { recordSearch({ ok: true, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
            return { items, used };
          }
        }
        hadOk = true;
        if (items.length) {
          used = { keyIndex: ki, cxIndex: ci };
          try { recordSearch({ ok: true, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
          return { items, used };
        }
      } catch { continue; }
    }
  }
  try { recordSearch({ ok: hadOk || !hadError, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
  return { items, used };
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { signal: controller.signal }); } finally { clearTimeout(id); }
}

export async function googleCustomSearch(query: string, opts: { timeoutMs?: number, max?: number } = {}) {
  const timeoutMs = opts.timeoutMs ?? 10000;
  const start = Date.now();
  // Accept both single, CSV list, and indexed variants (_1, _2, _3, _4)
  const keyCandidates = [
    process.env.GOOGLE_SEARCH_KEY,
    ...splitList(process.env.GOOGLE_SEARCH_KEYS),
    process.env.GOOGLE_SEARCH_KEY_1,
    process.env.GOOGLE_SEARCH_KEY_2,
    process.env.GOOGLE_SEARCH_KEY_3,
    process.env.GOOGLE_SEARCH_KEY_4,
  ];
  const cxCandidates = [
    process.env.GOOGLE_CX,
    ...splitList(process.env.GOOGLE_CXS),
    process.env.GOOGLE_CX_1,
    process.env.GOOGLE_CX_2,
    process.env.GOOGLE_CX_3,
    process.env.GOOGLE_CX_4,
  ];
  const keys = keyCandidates.filter(Boolean) as string[];
  const cxs = cxCandidates.filter(Boolean) as string[];
  const items: SearchItem[] = [];
  if (!keys.length || !cxs.length) {
    try { console.warn('[google_search] missing_keys_or_cx', { keys: keys.length, cxs: cxs.length }); } catch {}
    try { recordSearch({ ok: false, numItems: 0, latencyMs: Date.now() - start }); } catch {}
    return items;
  }
  let hadError = false;
  let hadOk = false;
  for (let ki = 0; ki < keys.length; ki++) {
    const key = keys[ki];
    for (let ci = 0; ci < cxs.length; ci++) {
      const cx = cxs[ci];
      try {
        const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&gl=br&hl=pt-BR&lr=lang_pt`;
        const res = await fetchWithTimeout(url, timeoutMs);
        if (!res.ok) {
          try { console.warn('[google_search] http_error', { status: res.status, ki, ci }); } catch {}
          hadError = true;
          continue;
        }
        const data: any = await res.json();
        const found = (data?.items || []).map((i: any) => ({ title: i.title, link: i.link, snippet: i.snippet }));
        if (found.length === 0) {
          try { console.info('[google_search] no_items', { ki, ci }); } catch {}
        }
        hadOk = true;
        for (const it of found) {
          items.push(it);
          if (opts.max && items.length >= opts.max) {
            try { recordSearch({ ok: true, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
            return items;
          }
        }
        if (items.length) {
          try { console.info('[google_search] success', { total: items.length, ki, ci }); } catch {}
          try { recordSearch({ ok: true, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
          return items;
        }
      } catch (err) {
        try { console.warn('[google_search] fetch_error', { ki, ci, error: String((err as any)?.message || err || '') }); } catch {}
        hadError = true;
        continue;
      }
    }
  }
  try { recordSearch({ ok: hadOk || !hadError, numItems: items.length, latencyMs: Date.now() - start }); } catch {}
  return items;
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
