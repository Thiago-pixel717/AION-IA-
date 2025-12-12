import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { OrchestrationRequestSchema } from '../validators/OrchestrationSchemas';
import { ValidationService } from '../services/ValidationService';
import { BrainEngine } from '../brain/BrainEngine';
import { ContextManager } from '../context/ContextManager';
import { MemoryManager } from '../memory/MemoryManager';
import { NaturalLanguageService } from '../services/NaturalLanguageService';
import { RouterService } from '../router/RouterService';
import { AgentSystem } from '../agents/AgentSystem';
import { getMetricsSnapshot } from '../lib/metrics';

// schema imported from validators

export default async function routes(app: FastifyInstance) {
  const validation = new ValidationService();
  const context = new ContextManager();
  const memory = new MemoryManager();
  const nls = new NaturalLanguageService();
  const router = new RouterService();
  const agents = new AgentSystem(nls);
  const brain = new BrainEngine({ validation, context, memory, router, agents, nls });

  app.get('/health', async () => ({ ok: true }));
  app.get('/metrics', async () => getMetricsSnapshot());

  app.post('/orchestrate', async (req: FastifyRequest, reply: FastifyReply) => {
    const parse = OrchestrationRequestSchema.safeParse(req.body);
    if (!parse.success) {
      reply.code(400);
      return { error: 'Invalid request', details: parse.error.flatten() };
    }

    try {
      const result = await brain.run(parse.data);
      return result;
    } catch (e: any) {
      app.log.error(e);
      reply.code(500);
      return { error: e?.message || 'Internal error' };
    }
  });
}
