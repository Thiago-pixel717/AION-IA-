import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { decideIfUseWebSearch, orchestrate } from './orchestrator/index';
import * as v1 from './orchestrator/v1/index';
import { getMetricsSnapshot } from './lib/metrics';
import { getCacheStats, clearCache } from './lib/response-cache';
import { retryStats } from './lib/retry';
import { getAllIaLogs, getIaStatus, clearIaLogs } from './lib/ia-logs';
import { classifyIntention } from '../ai/intentionClassifier';
import { refineQuery } from '../ai/queryRefiner';
import { smartRoute, providerOrder as baseProviderOrder } from '../ai/smartRouting';
import { callGeminiWithRotation } from './lib/gemini-rotator';
import { googleCustomSearchDebug } from './lib/googleSearchFunnel';

export default async function routes(app: FastifyInstance) {
  app.post('/orchestrate', async (req: FastifyRequest, reply: FastifyReply) => {
    const t0 = Date.now();
    try {
      const body: any = await req.body;
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      const specialization = body?.specialization || 'general';
      if (!messages.length) {
        return reply.code(400).send({ ok: false, error: 'invalid payload: messages required' });
      }
      // Decision per AION rules (factual => needsWeb true)
      const lastUser: string = [...messages].reverse().find((m: any) => m?.role === 'user')?.content?.toString() || '';
      const userTexts = (messages || []).filter((m: any) => m?.role === 'user').map((m: any) => String(m?.content || ''));
      const history = userTexts.slice(0, Math.max(0, userTexts.length - 1)).slice(-6);
      const intention = classifyIntention(lastUser, { history });
      const intentOut = intention.needsWeb ? 'factual' : (/passo a passo|como\b|tutorial/i.test(lastUser) ? 'instructional' : (/\b(escreva|redija|poema|história|historia|crie|roteiro|post|legenda)\b/i.test(lastUser) ? 'creative' : 'conversation'));
      const routing = smartRoute({ intention });
      const providersNorm = (routing.providerOrder || []).map(p => p.split(':')[0]).filter((v, i, a) => a.indexOf(v) === i);
      // Enforce AION priority over legacy: if needsWeb true, require real web
      const backendAi = (body?.metadata && body.metadata.backendAi) ? body.metadata.backendAi : null;
      const requireWeb = !!(backendAi?.intention?.needsWeb ?? intention.needsWeb);
      let allowWeb = requireWeb;
      try {
        allowWeb = allowWeb || (await decideIfUseWebSearch(lastUser));
      } catch {}
      const enforceOfficial = !!(backendAi?.smartRouting?.enforceOfficial || intention.type === 'autoridade');
      let searchQuery = typeof backendAi?.refinedQuery === 'string' ? backendAi.refinedQuery : undefined;
      let searchQueryAlt = typeof backendAi?.refinedQueryAlt === 'string' ? backendAi.refinedQueryAlt : undefined;
      if (allowWeb && (!searchQuery || !searchQueryAlt)) {
        try {
          const out = refineQuery({ userText: lastUser, historyCity: body?.metadata?.historyCity || undefined, intention: { type: backendAi?.intention?.type || intention.type } });
          if (!searchQuery) searchQuery = out.refined;
          if (!searchQueryAlt) searchQueryAlt = out.alt;
        } catch {}
      }
      const res = await orchestrate(messages, specialization, { requireWeb, allowWeb, enforceOfficial, searchQuery, searchQueryAlt });
      const tookMs = Date.now() - t0;
      return reply.code(200).send({ ok: true, result: { ...res, meta: { ...(res.meta || {}), tookMs, decision: { intent: intentOut, needsWeb: requireWeb, routingHint: { route: routing.route, providerOrder: providersNorm } } } } });
    } catch (e: any) {
      req.log.error(e, 'chatimob.local.orchestrate_failed');
      return reply.code(500).send({ ok: false, error: e?.message || 'internal_error' });
    }
  });

  // Pure decision endpoint (no LLM call), strictly following AION rules
  app.post('/route', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body: any = await req.body;
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      if (!messages.length) {
        return reply.code(400).send({ ok: false, error: 'invalid payload: messages required' });
      }
      const lastUser: string = [...messages].reverse().find((m: any) => m?.role === 'user')?.content?.toString() || '';
      const userTexts = (messages || []).filter((m: any) => m?.role === 'user').map((m: any) => String(m?.content || ''));
      const history = userTexts.slice(0, Math.max(0, userTexts.length - 1)).slice(-6);
      const intention = classifyIntention(lastUser, { history });
      const intentOut = intention.needsWeb ? 'factual' : (/passo a passo|como\b|tutorial/i.test(lastUser) ? 'instructional' : (/\b(escreva|redija|poema|história|historia|crie|roteiro|post|legenda)\b/i.test(lastUser) ? 'creative' : 'conversation'));
      const routing = smartRoute({ intention });
      const providersNorm = (routing.providerOrder || []).map(p => p.split(':')[0]).filter((v, i, a) => a.indexOf(v) === i);
      return reply.code(200).send({ intent: intentOut, needsWeb: intention.needsWeb, routingHint: { route: routing.route, providerOrder: providersNorm } });
    } catch (e: any) {
      return reply.code(500).send({ error: e?.message || 'internal_error' });
    }
  });

  // Test Gemini funnel: cycles GEMINI_API_KEY_1..4 then GEMINI_API_KEY
  app.get('/test-gemini', async (_req, reply) => {
    try {
      const { text, selectedKeyIndex, selectedModel } = await callGeminiWithRotation({
        modelName: 'gemini-2.0-flash',
        history: [{ role: 'user', parts: [{ text: 'Responda somente OK.' }] }] as any,
        timeoutMs: 8000
      });
      return reply.code(200).send({ ok: true, model: selectedModel || 'gemini-2.0-flash', selectedKeyIndex, excerpt: String(text).slice(0, 200) });
    } catch (e: any) {
      return reply.code(500).send({ ok: false, error: e?.message || 'gemini_failed' });
    }
  });

  // Test Google Custom Search funnel with key/cx rotation
  app.get('/test-search', async (req: any, reply) => {
    try {
      const q = String(req.query?.q || 'prefeito suzano 2025');
      const { items, used } = await googleCustomSearchDebug(q, { timeoutMs: 8000, max: 5 });
      const usedKeyIndex = typeof used?.keyIndex === 'number' ? used.keyIndex : null;
      return reply.code(200).send({ ok: true, query: q, usedKeyIndex, count: items.length, items });
    } catch (e: any) {
      return reply.code(500).send({ ok: false, error: e?.message || 'search_failed' });
    }
  });

  app.get('/health', async (_req, reply) => reply.code(200).send({ ok: true, service: 'chatimob-local-orchestrator', ts: Date.now() }));

  // v1 compatibility (Chat-Imob orchestrator folder surface)
  app.post('/v1/orchestrate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body: any = await req.body;
      const userMessage = String(body?.message || body?.userMessage || '');
      const context = Array.isArray(body?.context) ? body.context : (Array.isArray(body?.messages) ? body.messages : []);
      if (!userMessage) return reply.code(400).send({ success: false, error: 'message required' });
      const res = await v1.orchestrateResponse(userMessage, context);
      return reply.code(200).send(res);
    } catch (e: any) { return reply.code(500).send({ success: false, error: e?.message || 'internal_error' }); }
  });
  app.get('/v1/info', async (_req, reply) => reply.code(200).send(v1.getOrchestratorInfo()));
  app.get('/v1/health', async (_req, reply) => reply.code(200).send(await v1.checkHealth()));
  app.get('/v1/providers/test', async (_req, reply) => reply.code(200).send(await v1.checkHealthFast()));

  // Metrics snapshot
  app.get('/metrics', async (_req, reply) => {
    try {
      const snapshot = getMetricsSnapshot();
      const cache = getCacheStats();
      const retries = retryStats.getStats();
      return reply.code(200).send({ ok: true, ...snapshot, cache, retries });
    } catch (err: any) {
      return reply.code(500).send({ ok: false, error: err?.message || 'metrics_unavailable' });
    }
  });

  // Cache control
  app.post('/cache/clear', async (_req, reply) => {
    try { const n = clearCache(); return reply.code(200).send({ ok: true, cleared: n }); }
    catch (err: any) { return reply.code(500).send({ ok: false, error: err?.message || 'cache_clear_failed' }); }
  });

  // IA logs endpoints (optional observability)
  app.get('/logs/ias', async (_req, reply) => {
    try { return reply.code(200).send(getAllIaLogs()); }
    catch { return reply.code(500).send({ error: 'failed to read logs' }); }
  });
  app.get('/logs/ias/status', async (_req, reply) => {
    try { return reply.code(200).send(getIaStatus()); }
    catch { return reply.code(500).send({ error: 'failed to read status' }); }
  });
  app.post('/logs/ias/clear', async (_req, reply) => {
    try { clearIaLogs(); return reply.code(200).send({ success: true }); }
    catch { return reply.code(500).send({ success: false }); }
  });
}
