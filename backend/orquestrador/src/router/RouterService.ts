import { IntentClassification } from '../models/types';

export class RouterService {
  chooseAgents(classification: IntentClassification, specialization?: string): string[] {
    const agents: string[] = [];
    if (classification.needsWebSearch || classification.intent === 'research') agents.push('research');
    if (classification.needsComputation) agents.push('calculation');
    if (classification.intent === 'planning') agents.push('planner');
    agents.push('reasoning');
    agents.push('analyst');
    // future: automation based on tags/spec
    if (specialization && ['programacao','automacao','automation'].includes(specialization)) {
      agents.push('automation');
    }
    // unique
    return [...new Set(agents)];
  }
}
