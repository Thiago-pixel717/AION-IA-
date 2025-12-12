export type Analysis = {
  topic: 'office' | 'health' | 'brand' | 'developer' | 'project' | 'finance' | 'general';
  role?: 'presidente' | 'prefeito' | 'governador' | 'senador' | 'ministro';
  scope: 'local' | 'national' | 'global';
  city?: string;
  street?: string;
  country?: 'Brasil' | 'Estados Unidos' | string;
  flags?: {
    wantsContact?: boolean;
    wantsHours?: boolean;
    wantsNews?: boolean;
    wantsDecision?: boolean;
    wantsPresenceCheck?: boolean;
  };
};

export class DiscernmentEngine {
  static analyze(text: string, historyJoined?: string): Analysis {
    const raw = (text || '').toString();
    const norm = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const cityMatch = /(poa|po\u00e1|poá|suzano|sao paulo|s\u00e3o paulo|são paulo)/i.exec(raw);
    const streetMatch = /(rua|avenida|av\.?|estrada|rodovia)\s+([^,\n]+?)(?:,|\s|$)/i.exec(raw);

    // Topic and role
    let topic: Analysis['topic'] = 'general';
    let role: Analysis['role'] | undefined;
    if (/(prefeit|president|governador|governadora|senador|senadora|ministro|ministra)/i.test(raw)) {
      topic = 'office';
      if (/president/i.test(norm) || /presidente|presidenta/i.test(raw)) role = 'presidente';
      else if (/prefeit/i.test(norm)) role = 'prefeito';
      else if (/governador|governadora/i.test(raw)) role = 'governador';
    } else if (/(hospital|clinica|cl[ií]nica|upa|ubs|pronto\s*socorro)/i.test(raw)) {
      topic = 'health';
    } else if (/(sousa\s*araujo|tenda|mrv|direcional|cyrela|eztec|trisul|even|gafisa|marino)/i.test(raw)) {
      topic = 'developer';
    } else if (/(empreendimento|projeto|lan[cç]amento|na planta|condominio|condom[ií]nio)/i.test(raw)) {
      topic = 'project';
    } else if (/(dolar|cota[cç][aã]o|pre[cç]o)/i.test(raw)) {
      topic = 'finance';
    } else if (/(loja|restaurante|mercado|farm(á|a)cia|banco|shopping|academia|loj[aã]o|magalu|americanas|extra|carrefour|atacad(ão|ao)|loj[aã]o do br[aá]s)/i.test(raw)) {
      topic = 'brand';
    }

    // Scope & country
    let scope: Analysis['scope'] = 'local';
    let country: Analysis['country'] | undefined;
    if (topic === 'office' && role === 'presidente') {
      if (/(estados unidos|eua|usa|united states|\bus\b)/i.test(raw)) { country = 'Estados Unidos'; scope = 'national'; }
      else if (/(brasil|brazil)/i.test(raw)) { country = 'Brasil'; scope = 'national'; }
      else { country = 'Brasil'; scope = 'national'; }
    } else if (cityMatch) {
      scope = 'local';
    } else {
      // If mentions only country or no locality
      if (/(brasil|brazil|estados unidos|eua|usa|united states)/i.test(raw)) scope = 'national';
    }

    const city = cityMatch ? cityMatch[0] : undefined;
    const street = streetMatch ? streetMatch[0].trim() : undefined;

    // Flags
    const wantsContact = /(telefone|contato|whats|whatsapp|email|site\b)/i.test(raw);
    const wantsHours = /(hor[áa]rio|abre|fecha|aberto|fechado)/i.test(raw);
    const wantsNews = /(not[ií]cia|noticias|notícias|últim|ultim|breaking|de\s+hoje|agora)/i.test(norm);
    const wantsDecision = /(vale a pena|melhor op[cç][aã]o|comparar|decidi[rs]|estrat[ée]gia|consultoria)/i.test(norm);
    const wantsPresenceCheck = /(tem|existe|possui)\s+[^?]*\b(em|na|no)\b\s+(suzano|po[aá]|s[aã]o\s+paulo|sp|brasil)/i.test(norm) || /\btem\b/i.test(norm) && topic === 'brand';

    const flags = { wantsContact, wantsHours, wantsNews, wantsDecision, wantsPresenceCheck };
    return { topic, role, scope, city, street, country, flags };
  }
}
