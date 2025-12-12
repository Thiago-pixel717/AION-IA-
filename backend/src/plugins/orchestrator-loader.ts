import type { FastifyInstance } from 'fastify';
import proxy from '@fastify/http-proxy';
import path from 'path';
import { pathToFileURL } from 'url';

export async function registerOrchestrator(app: FastifyInstance, opts: { mode: 'load'|'proxy'; path: string; url: string; prefix?: string }) {
  const prefix = opts.prefix || '/orchestrator';

  if (opts.mode === 'load') {
    try {
      const abs = path.isAbsolute(opts.path) ? opts.path : path.resolve(process.cwd(), opts.path);
      const mod = await import(pathToFileURL(abs).toString());
      const routes = mod.default || mod.routes || mod;
      if (typeof routes !== 'function') throw new Error('Orquestrador routes export is not a function');
      await app.register(routes, { prefix });
      app.log.info({ mode: 'load', prefix, file: abs }, 'Orquestrador carregado como plugin');
      return;
    } catch (e) {
      app.log.warn({ err: e }, 'Falha ao carregar orquestrador por import. Alternando para proxy.');
    }
  }

  // Proxy fallback
  await app.register(proxy, {
    upstream: opts.url,
    prefix,
    http2: false,
    replyOptions: { rewriteRequestHeaders: (_req: any, headers: Record<string, any>) => headers }
  });
  app.log.info({ mode: 'proxy', prefix, upstream: opts.url }, 'Orquestrador registrado via proxy');
}
