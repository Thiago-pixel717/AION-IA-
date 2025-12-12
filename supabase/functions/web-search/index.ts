/// <reference lib="dom" />
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { query, searchType = "general", stream = true } = await req.json();

    console.log(`Web search request - Query: ${query}, Type: ${searchType}`);

    function parseFunnel() {
      const keys: string[] = [];
      const cxs: string[] = [];
      const pushIf = (v?: string | null) => (v && v.trim() ? v.trim() : null);
      const seq = [1, 2, 3, 4];
      for (const i of seq) {
        const k = pushIf(Deno.env.get(`GOOGLE_SEARCH_KEY_${i}`));
        const cx = pushIf(Deno.env.get(`GOOGLE_CX_${i}`));
        if (k && cx) {
          keys.push(k); cxs.push(cx);
        }
      }
      const extraKeys = (Deno.env.get('GOOGLE_SEARCH_KEYS') || '').split(',').map((s: string)=>s.trim()).filter(Boolean);
      const extraCxs = (Deno.env.get('GOOGLE_CXS') || '').split(',').map((s: string)=>s.trim()).filter(Boolean);
      for (let i=0;i<Math.min(extraKeys.length, extraCxs.length);i++) {
        keys.push(extraKeys[i]); cxs.push(extraCxs[i]);
      }
      const k0 = pushIf(Deno.env.get('GOOGLE_SEARCH_KEY'));
      const cx0 = pushIf(Deno.env.get('GOOGLE_CX'));
      if (k0 && cx0) {
        if (!keys.includes(k0)) { keys.unshift(k0); cxs.unshift(cx0); }
      }
      const arr = keys.map((k, i) => ({ key: k, cx: cxs[i], name: `Google Search ${i+1}` })).filter(x=>!!x.key && !!x.cx);
      return arr;
    }

    async function googleSearchOnce(q: string, key: string, cx: string, num = 3, timeout = 10000) {
      const params = new URLSearchParams({ key, cx, q, num: String(num) });
      const url = `https://www.googleapis.com/customsearch/v1?${params}`;
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeout);
      try {
        const resp = await fetch(url, { signal: controller.signal });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
        const data = await resp.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        return items.map((it: any) => ({ title: it.title, link: it.link, snippet: it.snippet, displayLink: it.displayLink }));
      } finally {
        clearTimeout(id);
      }
    }

    function propertySites() {
      return [
        { name: 'Imobiliária Sozo', url: 'https://imobiliariasozo.com.br/', priority: 1, isPrimary: true, pattern: 'site:imobiliariasozo.com.br' },
        { name: 'VivaReal', url: 'https://www.vivareal.com.br/', priority: 2, isPrimary: false, pattern: 'site:vivareal.com.br' },
        { name: 'OLX Imóveis', url: 'https://www.olx.com.br/imoveis/estado-sp', priority: 3, isPrimary: false, pattern: 'site:olx.com.br/imoveis' },
        { name: 'Lopes', url: 'https://www.lopes.com.br/', priority: 4, isPrimary: false, pattern: 'site:lopes.com.br' },
        { name: 'Orulo', url: 'https://www.orulo.com.br/', priority: 5, isPrimary: false, pattern: 'site:orulo.com.br' },
      ];
    }

    function generatePropertySearchQuery(userQuery: string, location = '') {
      const base = (userQuery || '').toLowerCase().trim();
      const propertyTypes: Record<string, string[]> = { apartamento: ['apartamento','apto','ap'], casa: ['casa','sobrado'], terreno: ['terreno','lote'], comercial: ['comercial','loja','sala comercial','galpão'] };
      let detected = '';
      for (const [type, kws] of Object.entries(propertyTypes)) {
        if (kws.some(kw => base.includes(kw))) { detected = type; break; }
      }
      const parts: string[] = [];
      if (detected) parts.push(detected);
      if (location) parts.push(location);
      if (base.includes('venda')) parts.push('venda');
      if (base.includes('aluguel') || base.includes('alugar')) parts.push('aluguel');
      if (base.includes('barato') || base.includes('econômico')) parts.push('preço baixo');
      if (base.includes('luxo') || base.includes('alto padrão')) parts.push('alto padrão');
      return parts.join(' ');
    }

    function generateMultiSiteQueries(userQuery: string, location = '') {
      const baseQ = generatePropertySearchQuery(userQuery, location);
      return propertySites().map((s) => ({ site: s.name, query: `${baseQ} ${s.pattern}`.trim(), priority: s.priority, isPrimary: s.isPrimary, url: s.url })).sort((a,b)=>a.priority-b.priority);
    }

    function formatPropertyResults(results: Array<{title:string;link:string;snippet:string;displayLink?:string}>) {
      if (!results || !results.length) return '';
      const sozo = results.filter(r => r.link?.includes('imobiliariasozo.com.br'));
      const others = results.filter(r => !r.link?.includes('imobiliariasozo.com.br'));
      let out = '';
      if (sozo.length) {
        out += '🏆 IMOBILIÁRIA SOZO (Nossos Imóveis):\n\n';
        sozo.forEach((r, i) => { out += `${i+1}) ${r.title}\n   ${r.snippet}\n   [Ver imóvel](${r.link})\n\n`; });
      }
      if (others.length) {
        out += (out ? '\n' : '') + '📋 Outros Portais:\n\n';
        others.forEach((r, i) => {
          let portal = 'Outro';
          if (r.link?.includes('vivareal.com.br')) portal = 'VivaReal';
          else if (r.link?.includes('olx.com.br')) portal = 'OLX';
          else if (r.link?.includes('lopes.com.br')) portal = 'Lopes';
          else if (r.link?.includes('orulo.com.br')) portal = 'Orulo';
          out += `${i+1}) [${portal}] ${r.title}\n   ${r.snippet}\n   [Ver imóvel](${r.link})\n\n`;
        });
      }
      return out;
    }

    async function runFunnel(singleQuery: string, maxResults = 3) {
      const funnel = parseFunnel();
      if (!funnel.length) throw new Error('No Google Search keys configured');
      const retryable = (msg: string) => {
        const m = msg.toLowerCase();
        return ['429','quota','rate limit','limit exceeded','timeout','500','502','503','504','econnrefused','enotfound','etimedout'].some(x=>m.includes(x));
      };
      let lastErr = '';
      for (let i=0;i<funnel.length;i++) {
        const f = funnel[i];
        try {
          const items = await googleSearchOnce(singleQuery, f.key, f.cx, maxResults, 10000);
          return items;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          lastErr = msg;
          if (!retryable(msg)) break;
          if (i === funnel.length - 1) throw new Error(msg);
        }
      }
      throw new Error(lastErr || 'GOOGLE_SEARCH_FUNNEL_FAILED');
    }

    async function execute() {
      if (searchType === 'imoveis') {
        const queries = generateMultiSiteQueries(query);
        const results: any[] = [];
        for (const q of queries) {
          try {
            const part = await runFunnel(q.query, 3);
            results.push(...part);
          } catch (_) {}
        }
        const text = formatPropertyResults(results);
        return text || '';
      } else {
        const items = await runFunnel(query, 5);
        const lines = items.map((it:any, idx:number)=> `${idx+1}) ${it.title}\n   ${it.snippet}\n   [Fonte](${it.link})`).join('\n\n');
        return lines;
      }
    }

    const textOut = await execute();

    if (stream) {
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          const payload = `data: ${textOut}\n\n`;
          controller.enqueue(encoder.encode(payload));
          controller.close();
        }
      });
      return new Response(body, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    } else {
      return new Response(JSON.stringify({ text: textOut }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
  } catch (e) {
    console.error("Web search error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
