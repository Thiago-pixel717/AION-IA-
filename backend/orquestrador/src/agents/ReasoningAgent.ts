import { Agent, AgentContext, AgentResult } from './types';

export class ReasoningAgent implements Agent {
  name = 'reasoning';

  canHandle(): boolean {
    return true;
  }

  async run(ctx: AgentContext): Promise<AgentResult> {
    const lastUser = [...ctx.messages].reverse().find(m => m.role === 'user')?.content || '';
    const summary = lastUser.length > 140 ? lastUser.slice(0, 140) + '...' : lastUser;
    const notes: string[] = [];

    // high-level reasoning signals (no chain-of-thought disclosure)
    notes.push(`Intenção: ${ctx.intent.intent} (confiança ${Math.round(ctx.intent.confidence * 100)}%)`);
    if (ctx.intent.tags.length) notes.push(`Sinais: ${ctx.intent.tags.join(', ')}`);
    if (ctx.intent.needsWebSearch) notes.push('Pode requerer dados atualizados');
    if (ctx.intent.needsComputation) notes.push('Pode requerer cálculo');

    return {
      name: this.name,
      notes: [
        `Resumo do pedido: ${summary}`,
        ...notes
      ]
    };
  }
}
