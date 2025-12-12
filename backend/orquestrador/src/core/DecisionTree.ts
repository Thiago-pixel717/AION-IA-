import { IntentClassification } from '../models/types';

export type Decision = 'research' | 'calc' | 'plan' | 'analyze' | 'general';

export class DecisionTree {
  decide(c: IntentClassification): Decision {
    if (c.needsWebSearch || c.intent === 'research') return 'research';
    if (c.needsComputation) return 'calc';
    if (c.intent === 'planning') return 'plan';
    if (c.tags.includes('analysis') || c.intent === 'analysis') return 'analyze';
    return 'general';
  }
}
