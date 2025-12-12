import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

async function readSSEasText(resp: Response): Promise<{ text: string; headers: Record<string, string> }> {
  const hdrs: Record<string, string> = {};
  resp.headers.forEach((v, k) => { hdrs[k] = v; });
  if (!resp.body) return { text: await resp.text(), headers: hdrs };
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
  }
  const text = buf.split(/\r?\n/)
    .filter((l) => l.startsWith('data: '))
    .map((l) => l.slice(6))
    .join('');
  return { text: text || buf, headers: hdrs };
}

export async function registerChatImobOrchestrator(app: FastifyInstance, opts?: { prefix?: string }) {
  const prefix = (opts?.prefix || '/orchestrator').replace(/\/$/, '');

  app.post(`${prefix}/orchestrate`, async (req: FastifyRequest, reply: FastifyReply) => {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseKey) {
      return reply.code(500).send({ ok: false, error: 'supabase_env_missing' });
    }
    try {
      const body = (await req.body) as any;
      const res = await fetch(`${supabaseUrl}/functions/v1/smart-chat`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: body?.messages, specialization: body?.specialization || 'general' })
      });
      if (!res.ok) {
        const errTxt = await res.text();
        return reply.code(res.status).send({ ok: false, error: errTxt });
      }
      const { text, headers } = await readSSEasText(res);
      const meta = {
        provider: headers['x-provider'] || '',
        fallback: headers['x-fallback'] === 'true',
        ragUsed: headers['x-rag-used'] === 'true',
        searchNeeded: headers['x-search-needed'] === 'true',
        searchReason: headers['x-search-reason'] ? decodeURIComponent(headers['x-search-reason']) : ''
      };
      return reply.code(200).send({ ok: true, result: { reply: text, meta } });
    } catch (e: any) {
      req.log.error(e, 'chatimob_orchestrate_failed');
      return reply.code(500).send({ ok: false, error: e?.message || 'internal_error' });
    }
  });
}

export default registerChatImobOrchestrator;
