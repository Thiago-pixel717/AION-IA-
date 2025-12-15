import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { classifyIntention, IntentionResult } from '../ai/intentionClassifier';
import { refineQuery } from '../ai/queryRefiner';
import { buildContext } from '../ai/contextBuilder';
import { shapeResponse } from '../ai/responseShaper';
import { sanitize } from '../ai/sanitizer';
import { smartRoute } from '../ai/smartRouting';
import { evaluateConfidence } from '../ai/factConfidenceEvaluator';

// Feature flags (defaults keep behavior enabled)
const ENABLE_SMART_ROUTING = process.env.ENABLE_SMART_ROUTING !== 'false';
const ENABLE_CONTEXT_BUILDER = process.env.ENABLE_CONTEXT_BUILDER !== 'false';
const ENABLE_RESPONSE_SHAPER = process.env.ENABLE_RESPONSE_SHAPER !== 'false';
const ENABLE_SANITIZER = process.env.ENABLE_SANITIZER !== 'false';
const ALLOW_EMOJIS = process.env.ALLOW_EMOJIS === 'true';
const SYSTEM_RULES_SNIPPET = process.env.SYSTEM_RULES_SNIPPET || 'Siga regras do AION: sem cabeçalhos proibidos, links em Markdown, concisão.';

function extractLinks(text: string): Array<{ url: string; title?: string; trusted?: boolean }> {
  const items: Array<{ url: string; title?: string; trusted?: boolean }> = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
  const trustedRoots = [
    'sp.gov.br','tse.jus.br','ibge.gov.br','wikipedia.org',
    'g1.globo.com','uol.com.br','folha.uol.com.br','estadao.com.br'
  ];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    try {
      const title = m[1];
      const url = m[2];
      const host = new URL(url).host.replace(/^www\./,'');
      const trusted = trustedRoots.some(t => host.endsWith(t));
      items.push({ url, title, trusted });
    } catch {}
  }
  return items;
}

export default async function chatRoutes(app: FastifyInstance) {
  app.post('/chat', async (req: FastifyRequest, reply: FastifyReply) => {
    const t0 = Date.now();
    try {
      const body: any = await req.body;
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      const specialization = body?.specialization || 'general';
      const isImobiliario = specialization === 'imobiliario';
      const sessionId = body?.sessionId || `sess-${Date.now()}`;

      if (!messages.length) {
        return reply.code(400).send({ ok: false, error: 'invalid payload: messages required' });
      }

      const lastUser: string = [...messages].reverse().find((m: any) => m?.role === 'user')?.content?.toString() || '';

      // 1) Intention classification
      let intention: IntentionResult = { type: 'consulta', needsWeb: false, confidence: 0.5 } as any;
      try {
        const userTexts = (messages || []).filter((m: any) => m?.role === 'user').map((m: any) => String(m?.content || ''));
        const history = userTexts.slice(0, Math.max(0, userTexts.length - 1)).slice(-6);
        intention = classifyIntention(String(lastUser), { history });
        req.log.debug({ intent: intention.type, confidence: intention.confidence, needsWeb: intention.needsWeb }, 'intent_classified');
      } catch (err) {
        req.log.warn({ err }, 'intention classifier failed, fallback to consulta');
      }

      // 2) Query refinement (if needs web)
      let refined: { refined?: string; alt?: string } = {};
      try {
        if (intention.needsWeb) {
          const historyCity = body?.metadata?.historyCity || undefined;
          const out = refineQuery({ userText: lastUser, historyCity, intention: { type: intention.type } });
          refined = { refined: out.refined, alt: out.alt };
          req.log.debug({ refined }, 'query_refine');
        }
      } catch (err) {
        req.log.warn({ err }, 'queryRefiner failed');
      }

      // 3) Smart routing hint (non-invasive)
      let routingHint: any = undefined;
      try {
        if (ENABLE_SMART_ROUTING) {
          routingHint = smartRoute({ intention });
          req.log.debug({ routingHint }, 'smart_routing_decision');
        }
      } catch (err) {
        req.log.warn({ err }, 'smartRouting failed');
      }

      // Fast-path: local time questions
      try {
        if ((routingHint as any)?.route === 'local_time') {
          const now = new Date();
          const tz = 'America/Sao_Paulo';
          const time = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz });
          const date = now.toLocaleDateString('pt-BR', { timeZone: tz });
          const text = `Agora são ${time} em São Paulo (BRT). Data: ${date}.`;
          const tookMs = Date.now() - t0;
          req.log.info({ tookMs }, 'chat.reply.local_time');
          return reply.code(200).send({ ok: true, result: { reply: text, provider: 'Local', meta: { ragUsed: false, webUsed: false, searchNeeded: false } } });
        }
      } catch {}

      // 4) Optional context build (non-verbal, as metadata hint only)
      let builtContext: { system: string; sensitiveFound: boolean } | undefined;
      try {
        if (ENABLE_CONTEXT_BUILDER) {
          const ctx = buildContext({
            messages: (messages || []).map((m: any) => ({ role: m.role, content: String(m.content || '') })),
            recall: [],
            systemInstructions: [SYSTEM_RULES_SNIPPET],
            includeLogs: false,
            officeAsk: intention.type === 'autoridade',
          });
          builtContext = { system: ctx.system, sensitiveFound: ctx.sensitiveFound };
        }
      } catch (err) {
        req.log.warn({ err }, 'contextBuilder failed');
      }

      // Build orchestrator request payload (schema-safe: sessionId, messages, specialization, metadata)
      const orchPayload = {
        sessionId,
        messages,
        specialization,
        metadata: {
          ...(body?.metadata || {}),
          backendAi: {
            intention,
            refinedQuery: refined.refined,
            refinedQueryAlt: refined.alt,
            smartRouting: routingHint,
            builtContext,
          }
        }
      };

      // Call orchestrator locally via inject
      const res = await app.inject({
        method: 'POST',
        url: '/orchestrator/orchestrate',
        payload: orchPayload
      });

      if (res.statusCode >= 200 && res.statusCode < 300) {
        const payload = res.json() as any; // May be { ok, result: {...} } or directly { reply, ... }
        const orch = (payload && typeof payload === 'object' && 'result' in payload) ? payload.result : payload;
        const rawReply: string = String(orch?.reply || '');
        try { req.log.info({ excerpt: rawReply.slice(0, 300) }, 'orchestrator.raw_reply'); } catch {}

        // Helper: filter or drop "Resultados de pesquisa" section to avoid contradições
        function filterSourcesSection(text: string, allowedHosts: string[]): { text: string; kept: number; dropped: number } {
          try {
            const lines = (text || '').split(/\r?\n/);
            const idx = lines.findIndex(l => l.replace(/^[ \t]*#{1,6}[ \t]*/, '').trim().toLowerCase().startsWith('resultados de pesquisa'));
            if (idx === -1) return { text, kept: 0, dropped: 0 };
            const out: string[] = [];
            let kept = 0, dropped = 0;
            for (let i = idx + 1; i < lines.length; i++) {
              const raw = lines[i] || '';
              const isBullet = /^\s*-\s+/.test(raw) || /^\s*\d+\.\s+/.test(raw);
              if (!isBullet) break;
              const m = /\((https?:\/\/[^)]+)\)/.exec(raw);
              let ok = false;
              if (m && m[1]) {
                try {
                  const host = new URL(m[1]).host.replace(/^www\./,'');
                  ok = allowedHosts.some(h => host.endsWith(h));
                } catch {}
              }
              if (ok) { out.push(raw); kept++; } else { dropped++; }
              lines[i] = '';
            }
            if (kept === 0) {
              // remove o cabeçalho também
              lines[idx] = '';
            } else {
              // mantém o cabeçalho e insere bullets filtrados logo abaixo
              lines.splice(idx + 1, 0, ...out);
            }
            return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n'), kept, dropped };
          } catch {
            return { text, kept: 0, dropped: 0 };
          }
        }

        // 5) Postprocess: shape main body (preserving sources section), then sanitize
        let finalText = rawReply;
        try {
          // Separate sources section if present
          const srcRe = /(?:^|\n)Resultados de pesquisa:\s*[\s\S]*$/i;
          const m = srcRe.exec(rawReply);
          const sourcesSection = m ? rawReply.slice(m.index).trim() : '';
          const mainBody = m ? rawReply.slice(0, m.index).trim() : rawReply;
          if (sourcesSection) { try { req.log.info({ hasSources: true }, 'backend.sources_detected'); } catch {} }

          let shaped = mainBody;
          const hasStructuredMarkdown =
            /```/.test(mainBody) ||
            /(?:^|\n)\s*[-*•]\s+/.test(mainBody) ||
            /(?:^|\n)\s*\d+\.\s+/.test(mainBody) ||
            /\n\s*\n/.test(mainBody);

          if (ENABLE_RESPONSE_SHAPER && !isImobiliario && !hasStructuredMarkdown) {
            const wantsDetailed = /passo a passo|em detalhes|detalhado/i.test(lastUser);
            shaped = shapeResponse({ intention, text: mainBody, wantsDetailed }, { noEmojis: !ALLOW_EMOJIS });
          }
          finalText = sourcesSection ? `${shaped}\n\n${sourcesSection}` : shaped;
          // Always sanitize at the end to canonicalize bullets/links
          if ((ENABLE_SANITIZER || ENABLE_RESPONSE_SHAPER) && !isImobiliario) {
            finalText = sanitize(finalText, { noEmojis: !ALLOW_EMOJIS });
          }
          // Evitar contradição: se não confirmou, não sugerir links não-oficiais
          const contradictory = /não consegui confirmar/i.test(finalText);
          if (contradictory) {
            const isUSPresidentQ = /presidente\s+dos\s+estados\s+unidos|president\s+of\s+the\s+united\s+states|\beua\b|\busa\b/i.test(lastUser);
            const allowed = isImobiliario
              ? ['imobiliariasozo.com.br','vivareal.com.br','olx.com.br','lopes.com.br','orulo.com.br','imovelweb.com.br','zapimoveis.com.br']
              : (isUSPresidentQ
                ? ['whitehouse.gov','wikipedia.org','britannica.com','usembassy.gov','state.gov']
                : ['sp.gov.br','tse.jus.br','ibge.gov.br','wikipedia.org','g1.globo.com','uol.com.br','folha.uol.com.br','estadao.com.br']);
            const resFilt = filterSourcesSection(finalText, allowed);
            finalText = resFilt.text;
            if (resFilt.dropped) { try { req.log.info({ kept: resFilt.kept, dropped: resFilt.dropped, isUSPresidentQ }, 'backend.sources_filtered'); } catch {} }
          }
          try { req.log.info({ excerpt: finalText.slice(0, 300) }, 'backend.final_reply'); } catch {}
        } catch (err) {
          req.log.warn({ err }, 'responseShaper failed');
          if (ENABLE_SANITIZER && !isImobiliario) {
            finalText = sanitize(rawReply, { noEmojis: !ALLOW_EMOJIS });
          } else {
            finalText = rawReply;
          }
          try { req.log.info({ excerpt: finalText.slice(0, 300) }, 'backend.final_reply'); } catch {}
        }

        // 6) Confidence evaluation from detected links
        let confidence = { confidence: 'media', justification: 'Não foram encontradas fontes; resposta fornecida com cautela.' };
        try {
          const links = extractLinks(finalText);
          const webResults = links.map(l => ({ source: l.url, trusted: !!l.trusted, matchesQuery: true }));
          const llmUncertain = /não consegui confirmar|não tenho certeza|não sei/i.test(finalText);
          const inferenceOnly = !webResults.length;
          confidence = evaluateConfidence({ webResults, contradictions: false, llmUncertain, inferenceOnly });
        } catch (err) {
          req.log.warn({ err }, 'confidence evaluator failed');
        }

        const tookMs = Date.now() - t0;
        req.log.info({ intent: intention.type, needsWeb: intention.needsWeb, tookMs }, 'chat.reply');

        return reply.code(200).send({
          ok: true,
          result: {
            ...orch,
            reply: finalText,
            confidence,
            orchestrationMeta: {
              intent: intention,
              refinedQuery: refined,
              routingHint,
              tookMs,
            }
          },
        });
      }

      return reply.code(res.statusCode).send({ ok: false, error: res.body });
    } catch (e: any) {
      req.log.error(e, 'chat route failed');
      return reply.code(500).send({ ok: false, error: e?.message || 'internal_error' });
    }
  });
}
