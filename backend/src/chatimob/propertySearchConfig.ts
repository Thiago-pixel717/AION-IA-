export type PropertySite = { name: string; url: string; priority: number; isPrimary: boolean; searchPattern: string; description: string };

export const PROPERTY_SITES: PropertySite[] = [
  { name: 'Imobiliária Sozo', url: 'https://imobiliariasozo.com.br/', priority: 1, isPrimary: true, searchPattern: 'site:imobiliariasozo.com.br', description: 'Imobiliária parceira - sempre buscar primeiro' },
  { name: 'VivaReal', url: 'https://www.vivareal.com.br/', priority: 2, isPrimary: false, searchPattern: 'site:vivareal.com.br', description: 'Portal imobiliário nacional' },
  { name: 'OLX Imóveis', url: 'https://www.olx.com.br/imoveis/estado-sp', priority: 3, isPrimary: false, searchPattern: 'site:olx.com.br/imoveis', description: 'Classificados de imóveis' },
  { name: 'Lopes', url: 'https://www.lopes.com.br/', priority: 4, isPrimary: false, searchPattern: 'site:lopes.com.br', description: 'Imobiliária tradicional' },
  { name: 'Orulo', url: 'https://www.orulo.com.br/', priority: 5, isPrimary: false, searchPattern: 'site:orulo.com.br', description: 'Plataforma de imóveis' },
];

export function generatePropertySearchQuery(userQuery: string, location = ''): string {
  const baseQuery = (userQuery || '').toLowerCase().trim();
  let detectedLocation = String(location || '').trim();
  if (!detectedLocation) {
    const knownLocations = ['poá','poa','suzano','guarulhos','são paulo','sao paulo','sp','osasco','mogi','itaquera','zona leste','zona sul','zona norte','zona oeste','centro'];
    const found = knownLocations.find((kw) => baseQuery.includes(kw));
    if (found) detectedLocation = found;
    if (!detectedLocation) {
      const m = /\bem\s+([a-zà-ú]{3,}(?:\s+[a-zà-ú]{2,}){0,3})\b/i.exec(baseQuery);
      if (m?.[1]) detectedLocation = m[1].trim();
    }
    const dl = detectedLocation.toLowerCase();
    if (dl === 'sp') detectedLocation = 'são paulo';
    if (dl === 'poa') detectedLocation = 'poá';
    if (dl === 'sao paulo') detectedLocation = 'são paulo';
  }
  const propertyTypes: Record<string, string[]> = {
    apartamento: ['apartamento', 'apto', 'ap'],
    casa: ['casa', 'sobrado'],
    terreno: ['terreno', 'lote'],
    comercial: ['comercial', 'loja', 'sala comercial', 'galpão']
  };
  let detectedType = '';
  for (const [type, keywords] of Object.entries(propertyTypes)) {
    if (keywords.some((kw) => baseQuery.includes(kw))) { detectedType = type; break; }
  }
  const parts: string[] = [];
  if (detectedType) parts.push(detectedType);
  if (detectedLocation) parts.push(detectedLocation);
  if (baseQuery.includes('venda')) parts.push('venda');
  if (baseQuery.includes('aluguel') || baseQuery.includes('alugar')) parts.push('aluguel');
  if (baseQuery.includes('barato') || baseQuery.includes('econômico')) parts.push('preço baixo');
  if (baseQuery.includes('luxo') || baseQuery.includes('alto padrão')) parts.push('alto padrão');
  return parts.join(' ');
}

export function generateMultiSiteQueries(userQuery: string, location = '') {
  const baseQuery = generatePropertySearchQuery(userQuery, location);
  return PROPERTY_SITES.map(site => ({ site: site.name, query: `${baseQuery} ${site.searchPattern}`, priority: site.priority, isPrimary: site.isPrimary, url: site.url }))
    .sort((a, b) => a.priority - b.priority);
}

export function formatPropertyResults(results: Array<{ title: string; snippet: string; link: string }>) {
  if (!results || results.length === 0) return null as string | null;
  const sozo = results.filter((r) => r.link?.includes('imobiliariasozo.com.br'));
  const other = results.filter((r) => !r.link?.includes('imobiliariasozo.com.br'));
  let formatted = '';
  if (sozo.length > 0) {
    formatted += '🏆 **IMOBILIÁRIA SOZO** (Nossos Imóveis):\n\n';
    sozo.forEach((r, i) => { formatted += `${i + 1}) **${r.title}**\n   ${r.snippet}\n   🔗 [Ver imóvel](${r.link})\n\n`; });
  }
  if (other.length > 0) {
    formatted += '\n📋 **Outros Portais**:\n\n';
    other.forEach((r, i) => {
      let portal = 'Outro';
      if (r.link?.includes('vivareal.com.br')) portal = 'VivaReal';
      else if (r.link?.includes('olx.com.br')) portal = 'OLX';
      else if (r.link?.includes('lopes.com.br')) portal = 'Lopes';
      else if (r.link?.includes('orulo.com.br')) portal = 'Orulo';
      formatted += `${i + 1}) [${portal}] **${r.title}**\n   ${r.snippet}\n   🔗 [Ver imóvel](${r.link})\n\n`;
    });
  }
  return formatted;
}

export function isPropertySearchQuery(query: string) {
  const lower = (query || '').toLowerCase();
  const propertyKeywords = ['apartamento','apto','ap','casa','sobrado','terreno','lote','imóvel','imovel','comprar','vender','alugar','aluguel','venda','locação','comercial','loja','sala comercial','galpão'];
  const locationKeywords = ['suzano','guarulhos','são paulo','sp','osasco','mogi','itaquera','zona leste','zona sul','zona norte','zona oeste','centro','bairro'];
  const hasProperty = propertyKeywords.some((kw) => lower.includes(kw));
  const hasLocation = locationKeywords.some((kw) => lower.includes(kw));
  return hasProperty || (hasLocation && /\b(imobiliaria|imobiliária|corretor|corretagem|condominio|condomínio|empreendimento|lancamento|lançamento)\b/i.test(query || ''));
}

export default { PROPERTY_SITES, generatePropertySearchQuery, generateMultiSiteQueries, formatPropertyResults, isPropertySearchQuery };
