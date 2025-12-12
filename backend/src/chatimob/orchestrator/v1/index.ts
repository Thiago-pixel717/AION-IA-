/**
 * Port da pasta backend/orchestrator do Chat-Imob
 * Superfície compatível para uso e testes, mapeando para o núcleo local do AION
 */
import { routeToProvider, smartRoute, parallelRoute, getProviderStats, resetProviderStats } from './router';
import { testProvider, testAllProviders, testAllProvidersParallel, hasAvailableProvider, getFirstAvailableProvider, globalHealthMonitor } from './healthcheck';
import { callProvider, PROVIDERS_MAP, tryGeminiFunnel, getGeminiFunnelInfo, GEMINI_FUNNEL } from './providers';
import { getConfigSummary, getActiveProviders, getProviderConfig, PROVIDER_ORDER } from './config';

export async function orchestrateResponse(userMessage: string, context: Array<{ role: string; content: string }> = [], options: any = {}) {
  try {
    if (!userMessage || typeof userMessage !== 'string') {
      return { success: false, content: null, provider: null, error: 'Mensagem inválida' };
    }
    const history = Array.isArray(context) ? context : [];
    const { mode = 'sequential', preferredProvider, taskType } = options || {};

    let result: any;
    switch (mode) {
      case 'parallel':
        result = await parallelRoute(userMessage, history, options.maxProviders || 2);
        break;
      case 'smart':
        result = await smartRoute(userMessage, history, { preferredProvider, taskType });
        break;
      case 'sequential':
      default:
        result = await routeToProvider(userMessage, history);
        break;
    }
    result.timestamp = new Date().toISOString();
    result.mode = mode;
    return result;
  } catch (error: any) {
    return { success: false, content: null, provider: null, error: error?.message || 'Erro desconhecido no orquestrador', timestamp: new Date().toISOString() };
  }
}

export async function getQuickResponse(userMessage: string) {
  const r = await orchestrateResponse(userMessage, [], { mode: 'sequential' });
  return r?.success ? r.content : null;
}

export async function checkHealth() { return await testAllProviders(); }
export async function checkHealthFast() { return await testAllProvidersParallel(); }

export function getOrchestratorInfo() {
  return {
    version: '1.0.0-port',
    name: 'ChatImob AI Orchestrator (AION local) — v1 compat',
    config: getConfigSummary(),
    providers: getActiveProviders(),
    stats: getProviderStats(),
    geminiFunnel: getGeminiFunnelInfo()
  };
}

export function initOrchestrator(options: { healthMonitor?: boolean; healthMonitorInterval?: number } = {}) {
  const cfg = getConfigSummary();
  if (options.healthMonitor) {
    globalHealthMonitor.intervalMs = options.healthMonitorInterval || 60000;
    globalHealthMonitor.start();
  }
  return {
    orchestrate: orchestrateResponse,
    health: checkHealth,
    info: getOrchestratorInfo,
    stats: getProviderStats,
    config: cfg,
  };
}

export {
  // Router
  routeToProvider,
  smartRoute,
  parallelRoute,
  getProviderStats,
  resetProviderStats,
  // Health
  testProvider,
  testAllProviders,
  testAllProvidersParallel,
  hasAvailableProvider,
  getFirstAvailableProvider,
  globalHealthMonitor,
  // Providers
  callProvider,
  PROVIDERS_MAP,
  tryGeminiFunnel,
  getGeminiFunnelInfo,
  GEMINI_FUNNEL,
  // Config
  getConfigSummary,
  getActiveProviders,
  getProviderConfig,
  PROVIDER_ORDER,
};

export default {
  orchestrateResponse,
  getQuickResponse,
  checkHealth,
  checkHealthFast,
  getOrchestratorInfo,
  initOrchestrator,
  routeToProvider,
  smartRoute,
  parallelRoute,
  testProvider,
  testAllProviders,
  getProviderStats,
  resetProviderStats,
  getActiveProviders,
  getProviderConfig,
};
