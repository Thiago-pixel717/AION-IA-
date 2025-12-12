import { Agent, AgentContext, AgentResult } from './types';
import { WebSearchService } from '../services/WebSearchService';
import { FunilGoogleSearch } from '../services/FunilGoogleSearch';
import { DiscernmentEngine } from '../services/DiscernmentEngine';
import { logger } from '../utils/logger';

export class ResearchAgent implements Agent {
  name = 'research';
  private web = new WebSearchService();

  canHandle(intent: AgentContext['intent']): boolean {
    return intent.needsWebSearch || intent.intent === 'research' || intent.tags.includes('web');
  }

  private extractProjects(results: Array<{ title: string; url: string; snippet?: string }>): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (s?: string) => {
      const name = (s || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!seen.has(key)) { seen.add(key); out.push(name); }
    };
    const candFrom = (t: string) => {
      const base = (t || '').split(/\s*[|·•\-–—:]\s*/)[0].trim();
      // Common patterns for Brazilian projects
      const m = /(Residencial\s+[\p{L}'’\- ]{3,}|Condom[íi]nio\s+[\p{L}'’\- ]{3,}|Sou\s+[\p{L}'’\- ]{3,}|Special\s+[\p{L}'’\- ]{3,}|Burle\s+Marx[\p{L}'’\- ]*)/iu.exec(base);
      return (m?.[0] || base).trim();
    };
    for (const r of results) {
      const t = (r.title || '').toString();
      const s = (r.snippet || '').toString();
      const u = (r.url || '').toString();
      let host = '';
      try { host = new URL(u).host.replace(/^www\./,''); } catch {}
      const textAll = `${t} ${s} ${u}`;
      const name = candFrom(t);
      // Skip generic marketing titles
      if (/^(apartamento\s+para\s+morar|empreendimento(s)?|im[óo]vei?s)\b/i.test(name)) continue;
      // Prefer if looks like developer/project page or directory entry
      const ok = /(sousa.?araujo|sousaaraujo\.com\.br|imovelweb\.com\.br|vivareal\.com\.br|orulo\.com\.br|marino|tenda|mrv)/i.test(textAll);
      if (ok) push(name);
    }
    return out.slice(0, 12);
  }

  private detectBrandPresence(results: Array<{ title: string; url: string; snippet?: string }>, brand: string, city: string): { present: boolean; past: boolean; evidence: Array<{ title: string; url: string }> } {
    const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const b = norm(brand);
    const c = norm(city || '');
    const evidence: Array<{ title: string; url: string }> = [];
    let present = false; let past = false;
    for (const r of results.slice(0, 10)) {
      const t = (r.title || '').toString();
      const s = (r.snippet || '').toString();
      const u = (r.url || '').toString();
      const n = norm(`${t} ${s} ${u}`);
      if (!b || !n.includes(b)) continue;
      const inCity = c ? n.includes(c) : true;
      if (!inCity) continue;
      present = true;
      if (/fechou|fechada|encerrou|encerrada|antiga|ex-loja/i.test(`${t} ${s}`)) past = true;
      if (evidence.length < 2) evidence.push({ title: t, url: u });
    }
    return { present, past, evidence };
  }

  private refineForHealthcare(text: string): string {
    // Regra: só adicionar filtros de saúde se o usuário mencionou termos de saúde
    const hasHealth = /(hospital|clinica|cl[ií]nica|upa|ubs|posto|pronto\s*socorro)/i.test(text);
    if (!hasHealth) return '';
    const city = this.detectCity(text);
    const armandoAlias = /(armando\s+salles(\s+de\s+oliveira)?)/i.test(text) ? '"Armando Salles"' : '';
    const tokens: string[] = [];
    if (armandoAlias) tokens.push(armandoAlias);
    if (city) tokens.push(city);
    // Evitar ORs genéricos; manter curto
    if (/hospital/i.test(text)) tokens.push('hospital');
    else if (/upa/i.test(text)) tokens.push('UPA');
    else if (/ubs/i.test(text)) tokens.push('UBS');
    else tokens.push('saúde');
    return tokens.filter(Boolean).join(' ');
  }

  private refineForDeveloper(text: string): string {
    const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const hasSousa = /(sousa\s+araujo|sousa\s+ara[uú]jo)/i.test(text);
    const hasTenda = /\btenda\b/i.test(text);
    const hasMRV = /\bmrv\b/i.test(text);
    const hasMarino = /\bmarino\b/i.test(text);
    const hasDev = hasSousa || hasTenda || hasMRV || hasMarino;
    if (!hasDev) return '';
    const city = this.detectCity(text);
    const tokens: string[] = [];
    const wantsProjects = /(projeto|projetos|empreendimento|empreendimentos|lancamento|lançamento|na planta|condominio|condom[íi]nio)/i.test(text);
    if (hasSousa) {
      tokens.push('"Sousa Araújo" OR "Sousa Araujo"');
      if (city) tokens.push(city);
      if (wantsProjects) tokens.push('(empreendimento OR empreendimentos OR projeto OR projetos OR lançamento OR lançamentos)');
      tokens.push('site:sousaaraujo.com.br OR site:imovelweb.com.br OR site:vivareal.com.br OR site:orulo.com.br');
      tokens.push('-site:facebook.com -site:instagram.com -site:x.com -site:twitter.com');
    } else if (hasTenda) {
      tokens.push('Tenda'); if (city) tokens.push(city);
      if (wantsProjects) tokens.push('(empreendimento OR lançamentos)');
      tokens.push('site:tenda.com OR site:imovelweb.com.br OR site:vivareal.com.br');
    } else if (hasMRV) {
      tokens.push('MRV'); if (city) tokens.push(city);
      if (wantsProjects) tokens.push('(empreendimento OR lançamentos)');
      tokens.push('site:mrv.com.br OR site:imovelweb.com.br OR site:vivareal.com.br');
    } else if (hasMarino) {
      tokens.push('"Construtora Marino" OR "Marino Construtora"'); if (city) tokens.push(city);
      if (wantsProjects) tokens.push('(empreendimento OR lançamentos)');
      tokens.push('site:imovelweb.com.br OR site:vivareal.com.br');
    }
    return tokens.filter(Boolean).join(' ');
  }

  async run(ctx: AgentContext): Promise<AgentResult> {
    const lastUser = [...ctx.messages].reverse().find(m => m.role === 'user')?.content || '';
    const historyJoined = (ctx.messages || []).map(m => m.content || '').join(' \n ');
    const analysis = DiscernmentEngine.analyze(lastUser, historyJoined);
    const raw = lastUser.replace(/^pesquise\s*:?/i, '').trim();
    const query = raw;
    const refinedOffice = this.refineForOffice(raw);
    const refinedDev = this.refineForDeveloper(raw);
    const refinedHealth = this.refineForHealthcare(raw);
    const refinedLegacy = refinedOffice || refinedDev || refinedHealth || this.refineQueryForLocation(raw);
    // Novas regras: gerar queries curtas (6–8 palavras) e uma alternativa
    const { refined: shortRefined, alt: shortAlt } = this.buildShortRefinedQueries(raw, ctx.messages);
    // Use short refined only if it carries useful signals (office/dev/location/health). Otherwise, prefer legacy which keeps street/city.
    const hasLocSig = /(suzano|po[aá]|s[aã]o\s+paulo|\bsp\b|\brua\b|\bavenida\b|\bav\.?\b)/i.test(shortRefined || '');
    const hasHealthSig = /(hospital|cl[ií]nica|clinica|upa|ubs|pronto\s*socorro)/i.test(shortRefined || '');
    const hasOfficeSig = /(prefeit|president|govern)/i.test(shortRefined || '');
    const hasDevSig = /(sousa\s*ara[uú]jo|tenda|mrv|lanç|lanc|empreend)/i.test(shortRefined || '');
    const preferShort = !!shortRefined && (hasOfficeSig || hasDevSig || hasLocSig || (hasHealthSig && hasLocSig));
    const primaryQ = preferShort ? shortRefined : (refinedLegacy || query);
    const altQ = shortAlt || query;
    try { logger.info({ agent: this.name, phase: 'query_refine', primaryQ, altQ, legacy: refinedLegacy }, 'query_refine'); } catch {}
    try { logger.info({ agent: this.name, phase: 'start', query, refined: primaryQ }, 'research_agent_start'); } catch {}

    // Google CSE first, fallback to integrated only if ALL Google combos fail
    try { logger.info({ phase: 'google_first.start', q: primaryQ }, 'google_first_start'); } catch {}
    let cse: Array<{ title: string; url: string; snippet?: string }> = await FunilGoogleSearch.searchStrict(primaryQ || lastUser.slice(0, 140));
    if (cse && cse.length) {
      try { logger.info({ phase: 'google_first.ok', count: cse.length }, 'google_first_ok'); } catch {}
    } else {
      try { logger.info({ phase: 'google_first.empty', q: primaryQ }, 'google_first_empty'); } catch {}
      if (altQ && altQ !== primaryQ) {
        const altRes = await FunilGoogleSearch.searchStrict(altQ, 10);
        try { logger.info({ phase: 'google_first.alt', q: altQ, count: (altRes || []).length }, 'google_first_alt'); } catch {}
        if (altRes && altRes.length) cse = altRes;
      }
      if (!cse || cse.length === 0) {
        const rawRes = await FunilGoogleSearch.searchStrict(query || lastUser.slice(0, 140), 10);
        try { logger.info({ phase: 'google_first.raw', count: (rawRes || []).length }, 'google_first_raw'); } catch {}
        if (rawRes && rawRes.length) cse = rawRes;
      }
    }

    let results = [] as Array<{ title: string; url: string; snippet?: string }>;
    if (cse && cse.length) {
      results = cse;
    } else {
      try { logger.info({ phase: 'integrated_fallback.start', q: primaryQ }, 'integrated_fallback_start'); } catch {}
      const integrated = await this.web.search(primaryQ || lastUser.slice(0, 140));
      try { logger.info({ phase: 'integrated_fallback.ok', count: (integrated || []).length }, 'integrated_fallback_ok'); } catch {}
      results = integrated || [];
    }

    // Re-rank to favor official sources and developer portals
    // Cidade: preferir da pergunta; se ausente, recuperar do histórico (exceto escopo nacional)
    const explicitCity = analysis.city || this.detectCity(lastUser);
    const officeNational = analysis.topic === 'office' && analysis.role === 'presidente' && analysis.scope === 'national';
    const city = officeNational ? '' : (explicitCity || this.extractCityFromHistory(ctx.messages));
    const developer = this.detectDeveloper(lastUser);
    results = this.rankResults(results, city, developer).slice(0, 5);

    // Enforce city: if items não citam a cidade, reconsultar e/ou filtrar
    const cityFiltered = this.filterByCity(results, city).slice(0, 5);
    const replaced = cityFiltered.length && cityFiltered.length < results.length;
    if (cityFiltered.length) {
      results = cityFiltered;
      if (replaced) { try { logger.info({ phase: 'city_enforce.filtered', city, kept: cityFiltered.length }, 'city_enforce_filtered'); } catch {} }
    } else if (city) {
      try { logger.info({ phase: 'city_enforce.requery.start', city }, 'city_enforce_requery_start'); } catch {}
      const variants = [
        `${primaryQ || query} ${city} SP`,
        `${query} ${city} SP`,
        `${primaryQ || ''} site:${city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g,'')}.sp.gov.br`
      ].filter(Boolean);
      const extra: Array<{ title: string; url: string; snippet?: string }> = [];
      for (const v of variants) {
        const out = await FunilGoogleSearch.searchStrict(v, 10);
        try { logger.info({ phase: 'city_enforce.requery.variant', q: v, count: (out || []).length }, 'city_enforce_requery_variant'); } catch {}
        if (out && out.length) extra.push(...out);
      }
      if (extra.length) {
        const merged = [...extra, ...results];
        results = this.rankResults(merged, city, developer).slice(0, 5);
        results = this.filterByCity(results, city).slice(0, 5);
        try { logger.info({ phase: 'city_enforce.requery.done', city, final: results.length }, 'city_enforce_requery_done'); } catch {}
      }
    }

    {
      const brandPresence = analysis && (analysis.topic === 'brand' || analysis.flags?.wantsPresenceCheck);
      const wantsNews = !!analysis?.flags?.wantsNews;
      const contactOrHours = !!(analysis?.flags?.wantsContact || analysis?.flags?.wantsHours);
      const preferHosts = (arr: Array<{ title: string; url: string; snippet?: string }>, prefers: string[], demotes: string[] = []) => {
        try {
          const scoreHost = (u: string) => {
            let host = '';
            try { host = new URL((u||'').toString()).host.replace(/^www\./,''); } catch {}
            let s = 0;
            for (const p of prefers) if (host.endsWith(p) || host === p) s += 10;
            for (const d of demotes) if (host.endsWith(d) || host === d) s -= 5;
            return s;
          };
          return [...arr].sort((a,b) => scoreHost(b.url||'') - scoreHost(a.url||''));
        } catch { return arr; }
      };
      if (wantsNews) {
        const trustedNews = ['g1.globo.com','uol.com.br','folha.uol.com.br','estadao.com.br','bbc.com','reuters.com','apnews.com','cnn.com','nytimes.com'];
        results = preferHosts(results, trustedNews);
      }
      if (brandPresence || contactOrHours) {
        const prefer = ['maps.google.com','google.com','g.page','g.co'];
        const demote = ['facebook.com','instagram.com','tiktok.com','x.com','twitter.com'];
        results = preferHosts(results, prefer, demote);
      }
    }

    // If office query and no official sources present, try an official re-query and merge
    const isOfficeQ = /(prefeit|govern|president)/i.test(lastUser);
    if (isOfficeQ) {
      const isPresidentNational = analysis.topic === 'office' && analysis.role === 'presidente' && analysis.scope === 'national';
      if (isPresidentNational) {
        const hasNatOfficial = results.some(w => {
          try { const host = new URL(w.url || '').host.replace(/^www\./,''); return host.endsWith('whitehouse.gov') || host.endsWith('wikipedia.org') || host.endsWith('britannica.com'); } catch { return false; }
        });
        if (!hasNatOfficial) {
          try { logger.info({ phase: 'office_official_requery_start', scope: 'national', role: 'presidente' }, 'office_official_requery_start'); } catch {}
          const variants = [
            'presidente Estados Unidos 2025 site:whitehouse.gov',
            'presidente Estados Unidos site:en.wikipedia.org',
            'president of the United States site:britannica.com'
          ];
          const nat: Array<{ title: string; url: string; snippet?: string }> = [];
          for (const v of variants) {
            const out = await FunilGoogleSearch.searchStrict(v, 10);
            try { logger.info({ phase: 'office_official_requery_variant', q: v, count: (out || []).length }, 'office_official_requery_variant'); } catch {}
            if (out && out.length) nat.push(...out);
          }
          if (nat.length) {
            results = [...nat, ...results].slice(0, 10);
          }
        }
      } else {
        const citySlug = city ? city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '') : '';
        const cityDomain = citySlug ? `${citySlug}.sp.gov.br` : '';
        const hasOfficial = results.some(w => {
          try {
            const host = new URL(w.url || '').host;
            const txt = `${w.title || ''} ${w.snippet || ''}`;
            return (cityDomain && host.endsWith(cityDomain)) || /tse\.jus\.br$/i.test(host) || /tre-\w+\.jus\.br$/i.test(host);
          } catch { return false; }
        });
        if (!hasOfficial && cityDomain) {
          try { logger.info({ phase: 'office_official_requery_start', city, cityDomain }, 'office_official_requery_start'); } catch {}
          const variants = [
            `site:${cityDomain} (prefeito OR prefeita) ${city}`,
            `site:${cityDomain} (gabinete do prefeito OR chefe do executivo) ${city}`,
            `(prefeito OR prefeita) ${city} site:tse.jus.br`,
            `(prefeito OR prefeita) ${city} site:divulgacandcont.tse.jus.br`,
            `(prefeito OR prefeita) ${city} site:tre-sp.jus.br`
          ];
          const collected: Array<{ title: string; url: string; snippet?: string }> = [];
          for (const v of variants) {
            const out = await FunilGoogleSearch.searchStrict(v, 10);
            try { logger.info({ phase: 'office_official_requery_variant', q: v, count: (out || []).length }, 'office_official_requery_variant'); } catch {}
            if (out && out.length) collected.push(...out);
          }
          if (collected.length) {
            const merged = [...collected, ...results];
            results = this.rankResults(merged, city, developer).slice(0, 5);
          }
        }
      }
    }
    // Higiene final: remover vazios/Untitled; filtrar portais imobiliários em saúde; priorizar marcas
    {
      const isHealthQ = /(hospital|clinica|cl[íi]nica|consultorio|consultório|laboratorio|laboratório|fisioterapia|odontologia|upa|ubs|pronto\s*socorro)/i.test(lastUser);
      const cleaned = results.filter(r => {
        const t = (r.title || '').toString().trim();
        const u = (r.url || '').toString().trim();
        if (!t || !u) return false;
        if (/^untitled$/i.test(t)) return false;
        if (isHealthQ) {
          try {
            const host = new URL(u).host.replace(/^www\./,'');
            if (/(imovelweb|vivareal|lopes|zapimoveis|olx|tenda|mrv|trisul|cyrela|eztec|direcional|even|gafisa)\./i.test(host)) return false;
          } catch {}
        }
        return true;
      });
      results = cleaned;
      // Reordenar por presença de marca (ex.: Lojão do Brás) dentro da cidade
      const brand = this.detectBrand(lastUser);
      if (brand) {
        const cityB = this.detectCity(lastUser) || this.extractCityFromHistory(ctx.messages);
        const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const b = brand === 'lojao-do-bras' ? 'lojao do bras' : brand;
        const c = norm(cityB);
        const preferred = results.filter(r => {
          const hay = `${r.title || ''} ${r.snippet || ''} ${r.url || ''}`;
          const n = norm(hay);
          return n.includes(b) && (!c || n.includes(c));
        });
        const rest = results.filter(r => preferred.indexOf(r) === -1);
        if (preferred.length) {
          results = [...preferred, ...rest];
          try { logger.info({ phase: 'brand_prioritize', brand, city: cityB, promoted: preferred.length }, 'brand_prioritize'); } catch {}
        }
      }
      // Cap final a 5 itens
      results = results.slice(0, 5);
    }

    // Se resultados vazios, retornar recomendação de query (curta)
    const recommendedQuery = (!results || results.length === 0) ? (shortRefined || refinedLegacy || query) : undefined;
    const analysisNote = `Analise: topic=${analysis.topic}${analysis.role ? ` role=${analysis.role}` : ''} scope=${analysis.scope}${analysis.city ? ` city=${analysis.city}` : ''}${analysis.country ? ` country=${analysis.country}` : ''}`;
    return {
      name: this.name,
      notes: [
        `Consulta: ${primaryQ || query || lastUser.slice(0, 80)}...`,
        `Alt: ${altQ}`,
        `Retornos: ${results.length}`,
        analysisNote
      ],
      data: { results: results.slice(0, 5), refined: primaryQ, alt: altQ, recommendedQuery }
    };
  }

  private refineQueryForLocation(text: string): string {
    const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const mStreet = /(rua|avenida|av\.?|estrada|rodovia)\s+([^,\n]+?)(?=\s+(em|na|no|,|\-|–|—|\(|$))/i.exec(text);
    const mCity = /(suzano|poa|poá|sao paulo|são paulo)/i.exec(text);
    const street = mStreet ? mStreet[0].trim() : '';
    const city = mCity ? mCity[0] : '';
    const isBusiness = (t.includes('clinica') || t.includes('clínica') || t.includes('consultorio') || t.includes('consultório') || t.includes('hospital'));
    const brand = this.detectBrand(text);
    const parts = [] as string[];
    if (street) parts.push(`"${street}"`);
    if (city) parts.push(city);
    // Regra: não adicionar filtros genéricos se o usuário não mencionou
    if (isBusiness) {
      if (/hospital/i.test(text)) parts.push('hospital');
      else if (/cl[ií]nica|clinica/i.test(text)) parts.push('clínica');
      else if (/consult[óo]rio|consultorio/i.test(text)) parts.push('consultório');
    }
    if (brand === 'lojao-do-bras') parts.push('"Lojão do Brás"');
    const q = parts.filter(Boolean).join(' ');
    return q || text;
  }

  private refineForOffice(text: string): string {
    const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const isOffice = /(quem\s+(e|é)|presidente|presidenta|prefeito|prefeita|governador|governadora)/i.test(text);
    if (!isOffice) return '';
    // Detect city/country
    const cityMatch = /(poa|poá|suzano|sao paulo|são paulo)/i.exec(text);
    const isUS = /estados unidos|eua|usa|united states|us\b/i.test(text);
    const tokens: string[] = [];
    if (cityMatch) {
      const cityName = cityMatch[0];
      const citySlug = cityName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
      const cityDomain = `${citySlug}.sp.gov.br`;
      tokens.push(`("prefeito atual" OR "prefeita atual") ${cityName}`);
      tokens.push('2025');
      tokens.push(`site:${cityDomain} OR site:sp.gov.br OR site:tse.jus.br`);
      if (citySlug !== 'saopaulo') tokens.push('-site:prefeitura.sp.gov.br');
    } else if (isUS) {
      tokens.push('presidente atual Estados Unidos');
      tokens.push('2025');
      tokens.push('site:whitehouse.gov OR site:en.wikipedia.org OR site:britannica.com');
    } else if (/presidente/i.test(text)) {
      tokens.push('presidente atual');
      tokens.push('2025');
    }
    if (tokens.length) return tokens.join(' ');
    return '';
  }

  private detectCity(text: string): string {
    const m = /(poa|poá|suzano|sao paulo|são paulo)/i.exec(text);
    return m ? m[0] : '';
  }

  private extractCityFromHistory(messages: AgentContext['messages']): string {
    const joined = messages.map(m => m.content || '').join(' \n ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const m = /(poa|poá|suzano|sao paulo|são paulo)/i.exec(joined);
    return m ? m[0] : '';
  }

  private detectBrand(text: string): string {
    const norm = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (/lojao\s+do\s+bras/.test(norm)) return 'lojao-do-bras';
    return '';
  }

  private detectDeveloper(text: string): string {
    if (/(sousa\s+araujo|sousa\s+ara[uú]jo)/i.test(text)) return 'sousa-araujo';
    if (/\btenda\b/i.test(text)) return 'tenda';
    if (/\bmrv\b/i.test(text)) return 'mrv';
    if (/\blopes\b/i.test(text)) return 'lopes';
    if (/\bmarino\b/i.test(text)) return 'marino';
    return '';
  }

  private rankResults(results: Array<{ title: string; url: string; snippet?: string }>, city: string, developer?: string) {
    const citySlug = city ? city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '') : '';
    const badHosts = ['facebook.com','m.facebook.com','instagram.com','x.com','twitter.com','tiktok.com'];
    const goodHosts = ['tse.jus.br','ibge.gov.br'];
    const preferWord = city ? new RegExp(city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
    const preferSlug = citySlug ? new RegExp(citySlug, 'i') : null;
    const cityDomain = citySlug ? `${citySlug}.sp.gov.br` : '';
    const scored = results.map(r => {
      let score = 0;
      const url = (r.url || '').toString();
      const title = (r.title || '').toString();
      const snippet = (r.snippet || '').toString();
      let host = '';
      try { host = new URL(url).host; } catch {}
      if (cityDomain && host.endsWith(cityDomain)) score += 50;
      if (/prefeitura/i.test(host) || /prefeitura/i.test(url)) score += 30;
      if (goodHosts.some(h => host.endsWith(h))) score += 30;
      if (preferWord && preferWord.test(title)) score += 10;
      if (preferWord && preferWord.test(snippet)) score += 6;
      if (preferSlug && preferSlug.test(host)) score += 8;
      if (badHosts.some(b => host.endsWith(b))) score -= 12;
      if (/^https?:\/\/www\.google\.com\/search\?/i.test(url)) score -= 20;
      // files like pdf from sp.gov.br can still be good
      if (/\.pdf($|\?)/i.test(url) && host && host.endsWith('sp.gov.br')) score += 6;
      // Developer preference
      if (developer === 'sousa-araujo' && /sousaaraujo\.com\.br$/i.test(host)) score += 40;
      if (developer && /(imovelweb\.com\.br|vivareal\.com\.br|orulo\.com\.br)$/i.test(host)) score += 18;
      return { r, score };
    });
    scored.sort((a,b) => b.score - a.score);
    return scored.map(s => s.r);
  }

  private filterByCity(results: Array<{ title: string; url: string; snippet?: string }>, city: string) {
    if (!city) return results;
    const cityNorm = city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const isPoaCity = /po[áa]\b/i.test(city);
    const filtered = results.filter(r => {
      try {
        const host = new URL(r.url || '').host.toLowerCase();
        const textNorm = `${r.title || ''} ${r.snippet || ''} ${r.url || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const textRaw = `${r.title || ''} ${r.snippet || ''} ${r.url || ''}`;
        const domainOk = host.endsWith(`${cityNorm}.sp.gov.br`);
        if (isPoaCity) {
          // Evitar confusão com POA (Porto Alegre)
          const accented = /poá/i.test(textRaw);
          return domainOk || accented;
        }
        return textNorm.includes(cityNorm) || domainOk;
      } catch { return false; }
    });
    try { logger.info({ phase: 'city_filter', city, before: results.length, after: filtered.length }, 'city_filter'); } catch {}
    return filtered.length ? filtered : results;
  }

  private key(url?: string) {
    try { const u = new URL(url || ''); return u.host.replace(/^www\./,'') + u.pathname; } catch { return (url || '').trim(); }
  }

  private host(url?: string) {
    try { const u = new URL(url || ''); return u.host.replace(/^www\./,''); } catch { return ''; }
  }

  private compareResults(a: Array<{ title: string; url: string }>, b: Array<{ title: string; url: string }>) {
    const ah = new Set(a.map(r => this.host(r.url)).filter(Boolean));
    const bh = new Set(b.map(r => this.host(r.url)).filter(Boolean));
    const bad = new Set(['facebook.com','m.facebook.com','instagram.com','x.com','twitter.com','tiktok.com']);
    for (const h of Array.from(ah)) if (bad.has(h)) ah.delete(h);
    for (const h of Array.from(bh)) if (bad.has(h)) bh.delete(h);
    const overlap = Array.from(ah).filter(h => bh.has(h));
    const union = new Set([...Array.from(ah), ...Array.from(bh)]);
    const ratio = union.size ? overlap.length / union.size : 0;
    const matched = overlap.length >= 1 || ratio >= 0.34; // at least 1 host em comum ou ~1/3 de interseção
    return { overlapHosts: overlap, overlapRatio: ratio, matched };
  }

  private extractFromHistory(messages: AgentContext['messages']): { city?: string; street?: string; entity?: string; developer?: string } {
    const joined = messages.map(m => m.content || '').join(' \n ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    // Last street-like token
    const streetRe = /(rua|avenida|av\.?|estrada|rodovia)\s+([^,\n]+?)(?:,|\s|$)/gi;
    let street: string | undefined;
    let m: RegExpExecArray | null;
    while ((m = streetRe.exec(joined))) {
      street = `${m[1]} ${m[2]}`.trim();
    }
    // Entity
    const entity = /(clinica|cl[iní]nica)/i.test(joined) ? 'clínica'
      : (/pronto\s*socorro/i.test(joined) ? 'pronto socorro'
      : (/upa/i.test(joined) ? 'UPA'
      : (/ubs/i.test(joined) ? 'UBS'
      : (/hospital/i.test(joined) ? 'hospital' : undefined))));
    // City
    const city = this.extractCityFromHistory(messages);
    // Developer
    const developer = this.detectDeveloper(joined);
    return { city, street, entity, developer };
  }

  // Gera queries curtas (6–8 palavras) e uma alternativa, respeitando cidade do histórico
  private buildShortRefinedQueries(text: string, history: AgentContext['messages']): { refined: string; alt: string } {
    // Strip filler starters like "legal,", "ok,", "certo,"
    const cleanedText = (text || '').replace(/^(legal|certo|ok|beleza|ola|olá|oi)[,!.;:]?\s*/i, '');
    const norm = cleanedText.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const city = this.detectCity(cleanedText) || this.extractCityFromHistory(history);
    const cityToken = city ? `${city} SP` : '';
    const trimWords = (s: string) => s.trim().split(/\s+/).slice(0, 8).join(' ').trim();

    // Prefeito/autoridade (não casar 'prefeitura')
    const officeRole = /\b(prefeito|prefeita|presidente|presidenta|governador|governadora|senador|senadora|ministro|ministra)\b/i.test(text);
    const whoAsk = /quem\s+(e|é)/i.test(text);
    if (officeRole || whoAsk) {
      const hasPres = /\b(presidente|presidenta)\b/i.test(text);
      const hasMayor = /\b(prefeito|prefeita)\b/i.test(text);
      const hasGov = /\b(governador|governadora)\b/i.test(text);
      const usMention = /(estados unidos|eua|usa|united states|us\b)/i.test(cleanedText);
      const brMention = /(brasil|brazil)\b/i.test(cleanedText);

      // Presidente (EUA/Brasil)
      if (hasPres || (!hasMayor && !hasGov && usMention)) {
        const country = usMention ? 'Estados Unidos' : (brMention ? 'Brasil' : 'Brasil');
        const main = ['presidente', country, '2025'].filter(Boolean).join(' ');
        const alt = ['presidente atual', country].filter(Boolean).join(' ');
        return { refined: trimWords(main), alt: trimWords(alt) };
      }
      // Governador (heurística simples)
      if (hasGov) {
        const uf = 'SP';
        const main = ['governador', uf, '2025'].filter(Boolean).join(' ');
        const alt = ['governadora', uf, '2025'].filter(Boolean).join(' ');
        return { refined: trimWords(main), alt: trimWords(alt) };
      }
      // Prefeito (quando há cidade)
      const main = ['prefeito', cityToken || 'Brasil', '2025'].filter(Boolean).join(' ');
      const alt = ['prefeita', cityToken || 'Brasil', 'prefeitura'].filter(Boolean).join(' ');
      return { refined: trimWords(main), alt: trimWords(alt) };
    }

    // Telefone/contato
    if (/(telefone|contato|whats|whatsapp)/i.test(cleanedText)) {
      const main = ['telefone', cityToken ? 'prefeitura' : '', cityToken].filter(Boolean).join(' ');
      const alt = ['contato', cityToken ? 'prefeitura' : '', cityToken].filter(Boolean).join(' ');
      return { refined: trimWords(main), alt: trimWords(alt) };
    }

    // Cotação
    if (/(cotacao|preco).*dolar|dolar.*(hoje|cotacao)/i.test(norm)) {
      return {
        refined: trimWords('cotação dólar hoje BRL USD'),
        alt: trimWords('dólar hoje cotação comercial')
      };
    }

    // Edital
    if (/edital/i.test(cleanedText)) {
      const main = ['edital', cityToken || 'SP', 'prefeitura'].filter(Boolean).join(' ');
      const alt = ['diário oficial', cityToken || 'SP'].filter(Boolean).join(' ');
      return { refined: trimWords(main), alt: trimWords(alt) };
    }

    // Lançamento/empreendimento com possível construtora
    const dev = this.detectDeveloper(text);
    if (/lancament|lançamento|empreendimento|projeto/i.test(cleanedText) || dev) {
      const main = ['lançamento', dev || '', cityToken].filter(Boolean).join(' ');
      const alt = ['empreendimento', dev || '', cityToken].filter(Boolean).join(' ');
      return { refined: trimWords(main), alt: trimWords(alt) };
    }

    // Saúde/local (apenas se usuário mencionou)
    if (/(hospital|cl[íi]nica|clinica|upa|ubs|pronto\s*socorro)/i.test(cleanedText)) {
      const mStreet = /(rua|avenida|av\.?|estrada|rodovia)\s+([^,\n]+?)(?=\s+(em|na|no|,|\-|–|—|\(|$))/i.exec(cleanedText);
      const street = mStreet ? mStreet[0].trim() : '';
      const token = /cl[íi]nica|clinica/i.test(cleanedText) ? 'clínica' : (/pronto\s*socorro/i.test(cleanedText) ? 'pronto socorro' : 'hospital');
      const streetPhrase = street ? `"${street}"` : '';
      const main = [token, cityToken, streetPhrase].filter(Boolean).join(' ');
      const alt = [token === 'clínica' ? 'hospital' : 'clínica', cityToken, streetPhrase].filter(Boolean).join(' ');
      return { refined: trimWords(main), alt: trimWords(alt) };
    }

    // Histórico: se a pergunta atual for muito curta ou ambígua, use rua/cidade/entidade do histórico
    const fewWords = cleanedText.trim().split(/\s+/).length <= 4;
    const lacksSignals = !/(prefeit|president|govern|lanc|lan[cç]ament|empreend|projeto|hospital|cl[íi]nica|clinica|upa|ubs|pronto\s*socorro)/i.test(cleanedText);
    if (fewWords && lacksSignals) {
      const h = this.extractFromHistory(history);
      const ent = h.entity || (h.developer ? 'empreendimento' : undefined) || (cityToken ? 'prefeito' : undefined) || '';
      const main = [ent, h.developer || '', h.city ? `${h.city} SP` : '', h.street || ''].filter(Boolean).join(' ');
      const alt = [ent || 'contato', h.developer || '', h.city ? `${h.city} SP` : ''].filter(Boolean).join(' ');
      const refined = trimWords(main || cleanedText);
      const refinedAlt = trimWords(alt || refined);
      if (refined) return { refined, alt: refinedAlt };
    }

    // Fallback: usar parte curta da pergunta + cidade do histórico
    const base = trimWords(cleanedText.replace(/\s{2,}/g, ' ').trim());
    const main = trimWords([base, cityToken].filter(Boolean).join(' '));
    return { refined: main, alt: main };
  }
}
