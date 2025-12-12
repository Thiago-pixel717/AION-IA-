import { get } from '../utils/http';
import { logger } from '../utils/logger';

export class WebSearchService {
  async search(query: string): Promise<Array<{ title: string; url: string; snippet?: string }>> {
    const apiUrl = process.env.WEBSEARCH_API_URL;
    const apiKey = process.env.WEBSEARCH_API_KEY;

    if (apiUrl && apiKey) {
      try {
        logger.info({ phase: 'search.integrated.try', url: apiUrl, q: query }, 'web_integrated_attempt');
        const data = await get<any>(`${apiUrl}?q=${encodeURIComponent(query)}`, {
          Authorization: `Bearer ${apiKey}`
        });
        // normalize
        const items = data?.items || data?.results || [];
        logger.info({ phase: 'search.integrated.ok', count: items.length }, 'web_integrated_success');
        return items.map((it: any) => ({
          title: it.title || it.name || 'Resultado',
          url: it.link || it.url,
          snippet: it.snippet || it.description
        }));
      } catch {
        logger.warn({ phase: 'search.integrated.fail' }, 'web_integrated_error');
        // fallthrough
      }
    }

    logger.warn({ phase: 'search.integrated.fallback', q: query }, 'web_integrated_fallback_to_google');
    return [
      { title: `Resultados sobre: ${query}`, url: 'https://www.google.com/search?q=' + encodeURIComponent(query), snippet: 'Link de pesquisa no Google.' }
    ];
  }
}
