import { Agent, AgentContext, AgentResult } from './types';

export class AutomationAgent implements Agent {
  name = 'automation';

  canHandle(): boolean {
    return true; // router will gate when to include
  }

  async run(ctx: AgentContext): Promise<AgentResult> {
    // Placeholder: here we would dispatch tasks to external tools/APIs/scripts
    const lastUser = [...ctx.messages].reverse().find(m => m.role === 'user')?.content || '';
    const actions: string[] = [];

    if (/\b(gerar|criar)\b.*\b(api|endpoint)\b/i.test(lastUser)) {
      actions.push('Propor scaffold de API');
    }
    if (/\bexecutar\b|\brotina\b|\bautomação\b/i.test(lastUser)) {
      actions.push('Planejar rotina de automação com validação de riscos');
    }

    return {
      name: this.name,
      notes: actions.length ? actions : ['Nenhuma automação concreta identificada'],
      data: { plannedActions: actions }
    };
  }
}
