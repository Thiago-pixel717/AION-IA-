import axios from 'axios';
import { logger } from '../utils/logger';
import { recordProviderCall } from '../lib/metrics';
import { FunilGemini } from './FunilGemini';
import { getChatCompletion as openaiChat } from '../clients/openai';
import { getChatCompletion as anthropicChat } from '../clients/anthropic';
import { getChatCompletion as hfChat } from '../clients/huggingface';
import { getChatCompletion as claudeChat } from '../clients/claude';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export class LLMFunnelService {
  static async generate(opts: { system?: string; user: string; contextNotes?: string }): Promise<string> {
    const userContent = [opts.user, opts.contextNotes?.trim() ? `\n\n[Contexto]\n${opts.contextNotes.trim()}` : undefined]
      .filter(Boolean)
      .join('');

    // Track attempts for final fallback message
    const attempted: string[] = [];

    // 1) Try Gemini cascade via FunilGemini (keys/models from .env)
    try {
      logger.info({ provider: 'gemini', phase: 'funil.start' }, 'llm.try.gemini.funil');
      attempted.push('gemini:funil');
      const text = await FunilGemini.generate(opts.system, userContent);
      if (text && text.trim()) {
        recordProviderCall('gemini:funil', { ok: true });
        logger.info({ provider: 'gemini', phase: 'funil.ok' }, 'llm.ok.gemini.funil');
        return text.trim();
      }
    } catch (e: any) {
      recordProviderCall('gemini:funil', { ok: false });
      logger.warn({ provider: 'gemini', phase: 'funil.fail', err: e?.message || String(e) }, 'llm.fail.gemini.funil');
    }

    // 2) Fallback to Groq (try multiple models if necessary)
    const groqKey = process.env.GROQ_API_KEY;
    const groqPrimary = (process.env.GROQ_MODEL || 'llama-3.1-70b-versatile').trim();
    const groqCandidates = Array.from(new Set([
      groqPrimary,
      'llama-3.1-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768',
    ].filter(Boolean)));
    if (groqKey) {
      for (let j = 0; j < groqCandidates.length; j++) {
        const model = groqCandidates[j];
        const t0 = Date.now();
        try {
          logger.info({ provider: 'groq', model, attempt: j + 1 }, 'llm.try.groq');
          attempted.push(`groq:${model}`);
          const text = await this.callGroq(groqKey, model, opts.system, userContent);
          if (text) {
            recordProviderCall(`groq:${model}`, { ok: true, latencyMs: Date.now() - t0 });
            logger.info({ provider: 'groq', model, attempt: j + 1 }, 'llm.ok.groq');
            return text;
          }
        } catch (e: any) {
          recordProviderCall(`groq:${model}`, { ok: false, latencyMs: Date.now() - t0 });
          logger.warn({ provider: 'groq', model, attempt: j + 1, err: e?.message || String(e) }, 'llm.fail.groq');
          continue;
        }
      }
    }

    // 2b) Optional: try other providers if configured
    const stitched = [opts.system, userContent].filter(Boolean).join('\n\n');
    if (process.env.OPENAI_API_KEY) {
      const t0 = Date.now();
      try {
        logger.info({ provider: 'openai' }, 'llm.try.openai');
        attempted.push('openai');
        const text = await openaiChat(stitched, []);
        if (text && text.trim()) {
          recordProviderCall('openai', { ok: true, latencyMs: Date.now() - t0 });
          return text.trim();
        }
      } catch (e: any) {
        recordProviderCall('openai', { ok: false, latencyMs: Date.now() - t0 });
        logger.warn({ provider: 'openai', err: e?.message || String(e) }, 'llm.fail.openai');
      }
    }
    if (process.env.ANTHROPIC_API_KEY) {
      const t0 = Date.now();
      try {
        logger.info({ provider: 'anthropic' }, 'llm.try.anthropic');
        attempted.push('anthropic');
        const text = await anthropicChat(stitched, []);
        if (text && text.trim()) {
          recordProviderCall('anthropic', { ok: true, latencyMs: Date.now() - t0 });
          return text.trim();
        }
      } catch (e: any) {
        recordProviderCall('anthropic', { ok: false, latencyMs: Date.now() - t0 });
        logger.warn({ provider: 'anthropic', err: e?.message || String(e) }, 'llm.fail.anthropic');
      }
    }
    if (process.env.CLAUDE_API_KEY) {
      const t0 = Date.now();
      try {
        logger.info({ provider: 'claude' }, 'llm.try.claude');
        attempted.push('claude');
        const text = await claudeChat(stitched, []);
        if (text && text.trim()) {
          recordProviderCall('claude', { ok: true, latencyMs: Date.now() - t0 });
          return text.trim();
        }
      } catch (e: any) {
        recordProviderCall('claude', { ok: false, latencyMs: Date.now() - t0 });
        logger.warn({ provider: 'claude', err: e?.message || String(e) }, 'llm.fail.claude');
      }
    }
    if (process.env.HUGGINGFACE_API_KEY) {
      const t0 = Date.now();
      try {
        logger.info({ provider: 'huggingface' }, 'llm.try.huggingface');
        attempted.push('huggingface');
        const text = await hfChat(stitched, []);
        if (text && text.trim()) {
          recordProviderCall('huggingface', { ok: true, latencyMs: Date.now() - t0 });
          return text.trim();
        }
      } catch (e: any) {
        recordProviderCall('huggingface', { ok: false, latencyMs: Date.now() - t0 });
        logger.warn({ provider: 'huggingface', err: e?.message || String(e) }, 'llm.fail.huggingface');
      }
    }

    // 3) Final fallback
    logger.error({ provider: 'llm', funnel: 'gemini->groq->other', status: 'failed_all', attempted }, 'llm.funnel_failed');
    const uniq = Array.from(new Set(attempted));
    const brief = uniq.slice(0, 4).join(', ') + (uniq.length > 4 ? ', ...' : '');
    return `Tentei provedores agora (fallback em cadeia): ${brief}. Nenhum respondeu no momento.`;
  }

  private static async callGemini(apiKey: string, model: string, system?: string, userContent?: string): Promise<string | null> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body: any = {
      contents: [
        { role: 'user', parts: [{ text: userContent || '' }] }
      ],
    };
    if (system && system.trim()) {
      body.systemInstruction = { role: 'system', parts: [{ text: system }] };
    }

    const res = await axios.post(url, body, { timeout: 30000 });
    const candidates = res.data?.candidates || [];
    const parts = candidates?.[0]?.content?.parts || [];
    const text = parts?.[0]?.text;
    return typeof text === 'string' ? text : null;
  }

  private static async callGroq(apiKey: string, model: string, system?: string, userContent?: string): Promise<string | null> {
    const url = 'https://api.groq.com/openai/v1/chat/completions';
    const messages: ChatMessage[] = [];
    if (system && system.trim()) messages.push({ role: 'system', content: system });
    messages.push({ role: 'user', content: userContent || '' });

    const res = await axios.post(url, {
      model,
      messages,
      stream: false,
      temperature: 0.7,
    }, {
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      timeout: 30000
    });
    const text = res.data?.choices?.[0]?.message?.content;
    return typeof text === 'string' ? text : null;
  }
}
