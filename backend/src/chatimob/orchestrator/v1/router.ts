import { callProvider } from './providers';
import { PROVIDER_ORDER, RETRY_CONFIG, isRetryableError, debugLog } from './config';

export type RouteResult = { success: boolean; content: string | null; provider?: string | null; isPrimary?: boolean; latency?: number | null; errors?: Array<{ provider: string; error: string; skipped?: boolean; latency?: number }>; timestamp?: string; mode?: string; error?: string };

const providerStats = {
  failures: {} as Record<string, number>,
  lastFailure: {} as Record<string, number | null>,
  successCount: {} as Record<string, number>,
  totalCalls: {} as Record<string, number>,
};

const PROVIDER_FAILURE_THRESHOLD = Number(process.env.PROVIDER_FAILURE_THRESHOLD || 3);
const PROVIDER_COOLDOWN_MS = Number(process.env.PROVIDER_COOLDOWN_MS || (5 * 60 * 1000));

function initProviderStats() {
  for (const provider of PROVIDER_ORDER) {
    if (typeof providerStats.failures[provider] !== 'number') providerStats.failures[provider] = 0;
    if (typeof providerStats.successCount[provider] !== 'number') providerStats.successCount[provider] = 0;
    if (typeof providerStats.totalCalls[provider] !== 'number') providerStats.totalCalls[provider] = 0;
    if (!(provider in providerStats.lastFailure)) providerStats.lastFailure[provider] = null;
  }
}

function recordFailure(providerName: string) {
  providerStats.failures[providerName] = (providerStats.failures[providerName] || 0) + 1;
  providerStats.lastFailure[providerName] = Date.now();
  providerStats.totalCalls[providerName] = (providerStats.totalCalls[providerName] || 0) + 1;
  debugLog(`Falha registrada para ${providerName}. Total de falhas: ${providerStats.failures[providerName]}`);
}

function recordSuccess(providerName: string) {
  providerStats.successCount[providerName] = (providerStats.successCount[providerName] || 0) + 1;
  providerStats.totalCalls[providerName] = (providerStats.totalCalls[providerName] || 0) + 1;
  if ((providerStats.failures[providerName] || 0) > 0) {
    debugLog(`Sucesso em ${providerName}. Resetando contador de falhas.`);
    providerStats.failures[providerName] = 0;
  }
}

function shouldSkipProvider(providerName: string) {
  const failures = providerStats.failures[providerName] || 0;
  const lastFailure = providerStats.lastFailure[providerName];
  if (failures >= PROVIDER_FAILURE_THRESHOLD && lastFailure) {
    const timeSinceFailure = Date.now() - lastFailure;
    if (timeSinceFailure < PROVIDER_COOLDOWN_MS) {
      const remainingTime = Math.ceil((PROVIDER_COOLDOWN_MS - timeSinceFailure) / 1000);
      debugLog(`Ignorando ${providerName} por ${remainingTime}s devido a falhas consecutivas`);
      return true;
    }
  }
  return false;
}

async function callProviderWithRetry(providerName: string, message: string, history: any[]) {
  let lastError: any = null;
  for (let attempt = 1; attempt <= RETRY_CONFIG.maxRetries; attempt++) {
    try {
      debugLog(`Tentativa ${attempt}/${RETRY_CONFIG.maxRetries} para ${providerName}`);
      const result = await callProvider(providerName, message, history);
      if (result.success) return result;
      lastError = result.error;
      if (!isRetryableError(result.error)) {
        debugLog(`Erro não retentável em ${providerName}: ${String(result.error || '')}`);
        break;
      }
      if (attempt < RETRY_CONFIG.maxRetries) {
        const delay = RETRY_CONFIG.retryDelay * attempt;
        debugLog(`Aguardando ${delay}ms antes de tentar novamente...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    } catch (error: any) {
      lastError = error?.message || 'Erro desconhecido';
      if (!isRetryableError(error)) {
        debugLog(`Erro não retentável em ${providerName}: ${String(error?.message || error || '')}`);
        break;
      }
      if (attempt < RETRY_CONFIG.maxRetries) {
        const delay = RETRY_CONFIG.retryDelay * attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  return { success: false, content: null, error: lastError || 'Falha após múltiplas tentativas' };
}

export async function routeToProvider(userMessage: string, history: any[] = []): Promise<RouteResult> {
  initProviderStats();
  const errors: Array<{ provider: string; error: string; skipped?: boolean; latency?: number }> = [];
  let attemptedProviders = 0;
  debugLog(`Iniciando roteamento para ${PROVIDER_ORDER.length} provedores`);
  for (const providerName of PROVIDER_ORDER) {
    if (shouldSkipProvider(providerName)) {
      errors.push({ provider: providerName, error: 'Provedor temporariamente desabilitado devido a falhas consecutivas', skipped: true });
      continue;
    }
    attemptedProviders++;
    const isPrimary = attemptedProviders === 1;
    const fallbackText = isPrimary ? '' : ` (fallback ${attemptedProviders - 1})`;
    try {
      console.log(`🔄 Tentando ${providerName}${fallbackText}...`);
      const startTime = Date.now();
      const result = await callProviderWithRetry(providerName, userMessage, history);
      const latency = Date.now() - startTime;
      if (result.success && result.content) {
        recordSuccess(providerName);
        console.log(`✅ ${providerName} respondeu com sucesso (${latency}ms)`);
        return { success: true, content: result.content, provider: providerName, isPrimary, latency, errors };
      }
      recordFailure(providerName);
      console.warn(`⚠️ ${providerName} falhou: ${String(result.error || '')}`);
      errors.push({ provider: providerName, error: String(result.error || 'unknown'), latency });
    } catch (error: any) {
      recordFailure(providerName);
      console.error(`❌ ${providerName} erro: ${String(error?.message || error || '')}`);
      errors.push({ provider: providerName, error: String(error?.message || error || '') });
    }
  }
  console.error('💥 Todos os provedores falharam');
  return { success: false, content: null, provider: null, isPrimary: false, latency: null, errors };
}

export async function smartRoute(userMessage: string, history: any[] = [], opts: { preferredProvider?: string; taskType?: string } = {}): Promise<RouteResult> {
  initProviderStats();
  const { preferredProvider } = opts;
  if (preferredProvider && PROVIDER_ORDER.includes(preferredProvider)) {
    debugLog(`Tentando provedor preferido: ${preferredProvider}`);
    if (!shouldSkipProvider(preferredProvider)) {
      const result = await callProviderWithRetry(preferredProvider, userMessage, history);
      if (result.success) {
        recordSuccess(preferredProvider);
        return { success: true, content: result.content, provider: preferredProvider, isPrimary: true, errors: [] };
      }
      recordFailure(preferredProvider);
      debugLog(`Provedor preferido ${preferredProvider} falhou, usando fallback`);
    }
  }
  return await routeToProvider(userMessage, history);
}

export async function parallelRoute(userMessage: string, history: any[] = [], maxProviders = 2): Promise<RouteResult> {
  initProviderStats();
  const providersToTry = PROVIDER_ORDER.filter((p) => !shouldSkipProvider(p)).slice(0, Math.max(1, maxProviders));
  if (!providersToTry.length) {
    return { success: false, content: null, provider: null, error: 'Nenhum provedor disponível' };
  }
  debugLog(`Tentando ${providersToTry.length} provedores em paralelo`);
  const promises = providersToTry.map(async (providerName) => {
    const startTime = Date.now();
    const result = await callProvider(providerName, userMessage, history);
    const latency = Date.now() - startTime;
    return { providerName, result, latency };
  });
  try {
    const winner = await Promise.race(promises);
    if (winner.result.success) {
      recordSuccess(winner.providerName);
      console.log(`✅ ${winner.providerName} venceu a corrida (${winner.latency}ms)`);
      return { success: true, content: winner.result.content, provider: winner.providerName, isPrimary: true, latency: winner.latency, mode: 'parallel' };
    }
    recordFailure(winner.providerName);
    return await routeToProvider(userMessage, history);
  } catch (error: any) {
    console.error('❌ Erro no roteamento paralelo:', String(error?.message || error || ''));
    return await routeToProvider(userMessage, history);
  }
}

export function getProviderStats() {
  initProviderStats();
  return {
    ...providerStats,
    summary: PROVIDER_ORDER.map((provider) => ({
      provider,
      totalCalls: providerStats.totalCalls[provider] || 0,
      successes: providerStats.successCount[provider] || 0,
      failures: providerStats.failures[provider] || 0,
      successRate: (providerStats.totalCalls[provider] || 0) > 0
        ? (((providerStats.successCount[provider] || 0) / (providerStats.totalCalls[provider] || 1)) * 100).toFixed(2) + '%'
        : 'N/A',
      lastFailure: providerStats.lastFailure[provider] ? new Date(providerStats.lastFailure[provider] as number).toISOString() : null,
    }))
  };
}

export function resetProviderStats(providerName?: string) {
  initProviderStats();
  if (providerName) {
    providerStats.failures[providerName] = 0;
    providerStats.lastFailure[providerName] = null;
    providerStats.successCount[providerName] = 0;
    providerStats.totalCalls[providerName] = 0;
    debugLog(`Estatísticas resetadas para ${providerName}`);
    return;
  }
  for (const provider of PROVIDER_ORDER) {
    providerStats.failures[provider] = 0;
    providerStats.lastFailure[provider] = null;
    providerStats.successCount[provider] = 0;
    providerStats.totalCalls[provider] = 0;
  }
  debugLog('Todas as estatísticas foram resetadas');
}
