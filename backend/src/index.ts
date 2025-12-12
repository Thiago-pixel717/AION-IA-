import Fastify from 'fastify';
import cors from '@fastify/cors';
import { registerOrchestrator } from './plugins/orchestrator-loader';
import { registerChatImobOrchestrator } from './plugins/chatimob-orchestrator';
import chatRoutes from './routes/chat';
import * as dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Load env from backend/.env as the single source of truth (with minimal fallbacks)
const envPaths = [
  // Prefer backend/.env
  path.resolve(process.cwd(), 'backend/.env'),
  path.resolve(__dirname, '../../backend/.env'),
  // Optional, non-overriding fallbacks
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '../../.env'),
];
const loadedEnvPaths: string[] = [];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    const isBackendEnv = p.replace(/\\/g, '/').endsWith('/backend/.env');
    dotenv.config({ path: p, override: isBackendEnv });
    loadedEnvPaths.push(p);
  }
}

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || 'info'
  }
});

async function main() {
  await app.register(cors, {
    origin: (process.env.CORS_ORIGIN || '*').split(',').map(s => s.trim())
  });

  // Prefer local Chat-Imob orchestrator by default; proxy only if explicitly disabled
  if (process.env.AION_ORCHESTRATOR_LOCAL !== 'false') {
    const mod = await import('./chatimob/routes');
    const routes = mod.default || mod;
    await app.register(routes, { prefix: '/orchestrator' });
    app.log.info({ mode: 'local' }, 'Chat-Imob orchestrator registered locally');
    try {
      const hasGemini = !!(process.env.GEMINI_API_KEY || process.env.GEMINI_KEYS || process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY_3 || process.env.GEMINI_API_KEY_4 || process.env.GOOGLE_API_KEY);
      const hasGroq = !!process.env.GROQ_API_KEY;
      const hasGoogle = !!(process.env.GOOGLE_SEARCH_KEY || process.env.GOOGLE_CX || process.env.GOOGLE_SEARCH_KEY_1 || process.env.GOOGLE_CX_1 || process.env.GOOGLE_SEARCH_KEY_2 || process.env.GOOGLE_CX_2 || process.env.GOOGLE_SEARCH_KEY_3 || process.env.GOOGLE_CX_3);
      app.log.info({ loadedEnvPaths, hasGemini, hasGroq, hasGoogle, providerOrderEnv: process.env.PROVIDER_ORDER || '' }, 'env.summary');
    } catch {}
    try {
      const { getProviderOrder } = await import('./chatimob/orchestrator/providers');
      const order = getProviderOrder();
      app.log.info({ order }, 'providers.order');
    } catch {}
  } else {
    // Proxy to Supabase smart-chat
    await registerChatImobOrchestrator(app, { prefix: '/orchestrator' });
  }

  // Keep legacy orchestrator loader under a different prefix to avoid conflicts
  const envOrchRel = (process.env.ORCHESTRATOR_PATH || '').trim();
  const orchCandidates = [
    envOrchRel,
    'backend/orquestrador/src/api/routes.ts',
    'orquestrador/src/api/routes.ts',
  ].filter(Boolean) as string[];
  let orchRel = orchCandidates[0] || 'backend/orquestrador/src/api/routes.ts';
  try {
    let picked: string | null = null;
    for (const c of orchCandidates) {
      const abs = path.isAbsolute(c) ? c : path.resolve(process.cwd(), c);
      if (fs.existsSync(abs)) { picked = c; break; }
    }
    if (picked) {
      orchRel = picked;
    } else {
      app.log.warn({ envOrchRel, tried: orchCandidates }, 'ORCHESTRATOR_PATH not found in candidates; will attempt first');
    }
  } catch {}

  await registerOrchestrator(app, {
    mode: (process.env.ORCHESTRATOR_MODE || 'load') as 'load'|'proxy',
    path: orchRel,
    url: process.env.ORCHESTRATOR_URL || 'http://127.0.0.1:4350',
    prefix: '/orchestrator_legacy'
  });

  // Simple chat endpoint that forwards to orchestrator
  await app.register(chatRoutes);

  app.get('/health', async () => ({ ok: true, service: 'backend', ts: Date.now() }));

  const port = Number(process.env.BACKEND_PORT || 4000);
  await app.listen({ port, host: '0.0.0.0' });
  app.log.info(`Backend listening on ${port}`);
}

main().catch((e) => {
  app.log.error(e, 'Backend failed to start');
  process.exit(1);
});
