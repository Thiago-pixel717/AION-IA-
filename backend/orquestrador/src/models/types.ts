export type Role = 'user' | 'assistant' | 'system';

export interface Message {
  role: Role;
  content: string;
  metadata?: Record<string, any>;
}

export interface OrchestrationRequest {
  sessionId: string;
  messages: Message[];
  specialization?: string;
  metadata?: Record<string, any>;
}

export interface OrchestrationResult {
  reply: string;
  reasoning?: string[]; // summarized, not revealing chain-of-thought
  activeAgents?: string[];
  logs?: Array<{ ts: string; level: 'info'|'warn'|'error'|'debug'; msg: string; data?: any }>;
}

export interface IntentClassification {
  intent: string;
  confidence: number; // 0..1
  tags: string[];
  needsWebSearch?: boolean;
  needsComputation?: boolean;
}

export interface ContextState {
  sessionId: string;
  shortTerm: Message[]; // recent messages
  conversationState: Record<string, any>;
  global?: Record<string, any>;
}

export interface PipelineState {
  request: OrchestrationRequest;
  context: ContextState;
  classification?: IntentClassification;
  selectedAgents?: string[];
  workingNotes?: string[];
  intermediate?: Record<string, any>;
}
