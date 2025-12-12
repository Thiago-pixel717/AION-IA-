import { ContextState, Message } from '../models/types';

const MAX_SHORT_TERM = Math.max(6, Math.min(50, Number(process.env.CONTEXT_SHORT_TERM || 18)));

export class ContextManager {
  private store = new Map<string, ContextState>();

  async load(sessionId: string, messages: Message[]): Promise<ContextState> {
    const existing = this.store.get(sessionId);
    const shortTerm = messages.slice(-MAX_SHORT_TERM);
    const state: ContextState = existing ?? {
      sessionId,
      shortTerm,
      conversationState: {},
      global: {},
    };
    // always refresh short term with latest
    state.shortTerm = shortTerm;
    this.store.set(sessionId, state);
    return state;
  }

  async save(sessionId: string, context: ContextState, messages: Message[], reply: string): Promise<void> {
    const updated: ContextState = {
      ...context,
      shortTerm: [...context.shortTerm, { role: 'assistant', content: reply } as Message].slice(-MAX_SHORT_TERM),
    };
    this.store.set(sessionId, updated);
  }
}
