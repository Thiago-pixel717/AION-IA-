import { PipelineState } from '../models/types';
import { RouterService } from '../router/RouterService';
import { AgentSystem } from '../agents/AgentSystem';
import { NaturalLanguageService } from '../services/NaturalLanguageService';
import { NaturalLanguageServiceV2 } from '../services/NaturalLanguageService.v2';
import { MemoryManagerV2 } from '../memory/MemoryManagerV2';

export class PipelineEngineV2 {
  constructor(private deps: { router: RouterService; agents: AgentSystem; nls: NaturalLanguageService }) {}

  async run(state: PipelineState, log: (level: any, msg: string, data?: any) => void): Promise<void> {
    // Pre-process (use v1 util for now)
    state.request.messages = this.deps.nls.preprocessMessages(state.request.messages);
    log('debug', 'preprocessed');

    const nls2 = NaturalLanguageServiceV2.getInstance();

    // Build text sample from last user msg
    const lastUser = [...state.request.messages].reverse().find(m => m.role === 'user')?.content || '';

    // Always get NLSv2 signal and blend with existing classification
    const scored = await nls2.classifyWithScores(lastUser);
    log('info', 'nls2_signal', scored);
    if (!state.classification) {
      state.classification = {
        intent: this.mapIntent(scored.intent),
        confidence: Math.min(Math.max(scored.confidence, 0), 1),
        tags: [],
        needsWebSearch: scored.intent === 'search',
        needsComputation: scored.intent === 'calc',
      };
      log('info', 'classified_v2', state.classification);
    } else {
      // Merge: if NLSv2 suggests search/calc, elevate flags and tags
      if (scored.intent === 'search' && !state.classification.needsWebSearch) {
        state.classification.needsWebSearch = true;
        state.classification.intent = 'research';
        state.classification.tags = Array.from(new Set([...(state.classification.tags || []), 'web']));
      }
      if (scored.intent === 'calc' && !state.classification.needsComputation) {
        state.classification.needsComputation = true;
      }
    }

    // Memory recall
    const memv2 = MemoryManagerV2.getInstance();
    const recall = memv2.query(lastUser, 3);
    state.intermediate = { ...(state.intermediate || {}), recall };
    if (!state.workingNotes) state.workingNotes = [];
    if (recall?.length) state.workingNotes.push(`memory_recall_top_score=${recall[0].score?.toFixed(3)}`);

    // Select agents if empty
    if (!state.selectedAgents || state.selectedAgents.length === 0) {
      state.selectedAgents = this.deps.router.chooseAgents(state.classification!, state.request.specialization);
      log('debug', 'agents_selected_v2', { agents: state.selectedAgents });
    }

    // Execute agents
    const runRes = await this.deps.agents.run(
      state.request.messages,
      state.classification!,
      state.request.specialization,
      state.selectedAgents
    );
    state.workingNotes = [...(state.workingNotes || []), ...runRes.notes];
    state.intermediate = { ...(state.intermediate || {}), agentsRun: runRes.ran, agentData: runRes.data };
    log('info', 'agents_executed_v2', { ran: runRes.ran });
  }

  private mapIntent(i: string): string {
    switch (i) {
      case 'search': return 'research';
      case 'calc': return 'calculation';
      case 'plan': return 'planning';
      case 'analyze': return 'analysis';
      case 'automate': return 'automation';
      default: return 'general_query';
    }
  }
}
