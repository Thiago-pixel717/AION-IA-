import { IntentionResult, IntentionType } from "./intentionClassifier";

export type RouteKind =
  | "local_time"
  | "web_search"
  | "memory_web"
  | "llm_direct"
  | "llm_fallback";

export interface RoutingInput {
  intention: IntentionResult | { type: IntentionType; needsWeb?: boolean };
  hasRecall?: boolean;
  hasWebResults?: boolean;
  isOfficeAsk?: boolean;
  rateLimitedProviders?: string[]; // e.g., ['gemini']
}

export interface RoutingDecision {
  route: RouteKind;
  providerOrder: string[]; // e.g., ['groq:llama-3.1-8b-instant','openai:gpt-4o']
  enforceOfficial?: boolean; // prefer official sources for offices
}

export function smartRoute(input: RoutingInput): RoutingDecision {
  const type = (input.intention?.type as IntentionType) || 'consulta';
  const needsWeb = !!(input as any).intention?.needsWeb;
  const reasons = ((input as any).intention?.reasons || []) as string[];

  // Local time → evitar web e LLM pesado
  if (type === 'factual' && !needsWeb && Array.isArray(reasons) && reasons.includes('local_time')) {
    return { route: 'local_time', providerOrder: [] };
  }

  // Autoridade pública → web + oficial
  if (type === 'autoridade' || input.isOfficeAsk) {
    return {
      route: 'web_search',
      providerOrder: providerOrder(input.rateLimitedProviders),
      enforceOfficial: true,
    };
  }

  // Contato/cotação/factual com web
  if (needsWeb) {
    // Se houver memórias úteis, combinar com web
    if (input.hasRecall) {
      return { route: 'memory_web', providerOrder: providerOrder(input.rateLimitedProviders) };
    }
    return { route: 'web_search', providerOrder: providerOrder(input.rateLimitedProviders) };
  }

  // Sem web: LLM direto
  return { route: 'llm_direct', providerOrder: providerOrder(input.rateLimitedProviders) };
}

export function providerOrder(rateLimited?: string[]): string[] {
  const rl = new Set((rateLimited || []).map(s => s.toLowerCase()));
  const base = [
    'gemini:gemini-2.0-flash',
    'groq:llama-3.1-8b-instant',
    'groq:llama-3.1-70b-versatile',
    'openai:gpt-4o',
    'anthropic:claude-3-5-sonnet',
    'huggingface:mixtral-8x7b',
  ];
  // Se gemini estiver rate-limitado, jogue-o para o fim
  const healthy = base.filter(p => !rl.has(p.split(':')[0]));
  const penalized = base.filter(p => rl.has(p.split(':')[0]));
  return [...healthy, ...penalized];
}
