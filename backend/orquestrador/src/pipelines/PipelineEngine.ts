import { PipelineState } from '../models/types';
import { RouterService } from '../router/RouterService';
import { AgentSystem } from '../agents/AgentSystem';
import { NaturalLanguageService } from '../services/NaturalLanguageService';

export class PipelineEngine {
  constructor(private deps: { router: RouterService; agents: AgentSystem; nls: NaturalLanguageService }) {}

  async run(state: PipelineState, log: (level: any, msg: string, data?: any) => void): Promise<void> {
    // Pre-process
    state.request.messages = this.deps.nls.preprocessMessages(state.request.messages);
    log('debug', 'preprocessed');

    // Classify if missing
    if (!state.classification) {
      state.classification = await this.deps.nls.classifyIntent(state.request.messages, state.request.specialization);
      log('debug', 'classified_in_pipeline', state.classification);
    }

    // Select agents if empty
    if (!state.selectedAgents || state.selectedAgents.length === 0) {
      state.selectedAgents = this.deps.router.chooseAgents(state.classification!, state.request.specialization);
      log('debug', 'agents_selected_in_pipeline', { agents: state.selectedAgents });
    }

    // Execute agents
    const agentRun = await this.deps.agents.run(state.request.messages, state.classification!, state.request.specialization, state.selectedAgents);
    state.workingNotes = [...(state.workingNotes || []), ...agentRun.notes];
    state.intermediate = {
      ...(state.intermediate || {}),
      agentsRun: agentRun.ran,
      agentData: agentRun.data,
    };
    log('info', 'agents_executed', { ran: agentRun.ran });

    // Post-process placeholder
    // Could include verification or safety checks
  }
}
