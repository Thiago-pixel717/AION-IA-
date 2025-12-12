import { OrchestrationRequest, OrchestrationResult, PipelineState } from '../models/types';
import { ValidationService } from '../services/ValidationService';
import { ContextManager } from '../context/ContextManager';
import { MemoryManager } from '../memory/MemoryManager';
import { RouterService } from '../router/RouterService';
import { AgentSystem } from '../agents/AgentSystem';
import { NaturalLanguageService } from '../services/NaturalLanguageService';
import { PipelineEngineV2 } from '../pipelines/PipelineEngineV2';
import { logger } from '../utils/logger';

export class BrainEngine {
  private pipeline: PipelineEngineV2;

  constructor(
    private deps: {
      validation: ValidationService;
      context: ContextManager;
      memory: MemoryManager;
      router: RouterService;
      agents: AgentSystem;
      nls: NaturalLanguageService;
    }
  ) {
    this.pipeline = new PipelineEngineV2({
      router: deps.router,
      agents: deps.agents,
      nls: deps.nls,
    });
  }

  async run(request: OrchestrationRequest): Promise<OrchestrationResult> {
    const logs: OrchestrationResult['logs'] = [];
    const log = (level: 'info'|'warn'|'error'|'debug', msg: string, data?: any) => {
      const entry = { ts: new Date().toISOString(), level, msg, data };
      logs!.push(entry);
      try {
        const payload = { phase: msg, ...(data || {}) };
        if (level === 'error') logger.error(payload, 'pipeline');
        else if (level === 'warn') logger.warn(payload, 'pipeline');
        else if (level === 'debug') logger.debug(payload, 'pipeline');
        else logger.info(payload, 'pipeline');
      } catch {}
    };

    // User question (excerpt)
    const lastUser = [...request.messages].reverse().find(m => m.role === 'user')?.content || '';
    log('info', 'user_message', { excerpt: lastUser.slice(0, 300) });

    // 1) Validate
    const req = this.deps.validation.validateRequest(request);
    log('debug', 'validated_request');

    // 2) Load/Build context
    const context = await this.deps.context.load(req.sessionId, req.messages);
    log('debug', 'context_loaded', { recent: context.shortTerm.length });

    // 3) Retrieve long-term memory & related knowledge
    const retrieved = await this.deps.memory.retrieve(req.sessionId, req.messages);
    log('debug', 'memory_retrieved', { items: retrieved?.length || 0 });

    // 4) Classify intent & needs
    const classification = await this.deps.nls.classifyIntent(req.messages, req.specialization);
    log('info', 'intent_classified', classification);

    // 5) Route to agents
    const selectedAgents = this.deps.router.chooseAgents(classification, req.specialization);
    log('info', 'agents_selected', { selectedAgents });

    // 6) Execute pipeline steps
    const state: PipelineState = {
      request: req,
      context,
      classification,
      selectedAgents,
      workingNotes: [],
      intermediate: { retrieved },
    };

    await this.pipeline.run(state, log);

    // 7) Compose final answer
    const reply = await this.deps.nls.generateReply({
      messages: req.messages,
      context,
      classification,
      notes: state.workingNotes || [],
      specialization: req.specialization,
      intermediate: state.intermediate,
    });
    log('info', 'reply_generated');
    log('info', 'reply_excerpt', { excerpt: (reply || '').slice(0, 300) });

    // 8) Persist memory/context
    await this.deps.memory.store(req.sessionId, req.messages, reply, state);
    await this.deps.context.save(req.sessionId, context, req.messages, reply);
    log('debug', 'state_persisted');

    // 9) Return
    return {
      reply,
      reasoning: (state.workingNotes || []).slice(0, 6), // summarized signals only
      activeAgents: selectedAgents,
      logs,
    };
  }
}
