import { IntentClassification, Message } from '../models/types';

export interface AgentContext {
  messages: Message[];
  intent: IntentClassification;
  specialization?: string;
}

export interface AgentResult {
  name: string;
  notes?: string[];
  data?: any;
}

export interface Agent {
  name: string;
  canHandle(intent: IntentClassification): boolean;
  run(ctx: AgentContext): Promise<AgentResult>;
}
