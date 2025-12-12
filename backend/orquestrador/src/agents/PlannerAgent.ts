import { Agent, AgentContext, AgentResult } from './types';

export class PlannerAgent implements Agent {
  name = 'planner';

  canHandle(): boolean {
    return true;
  }

  async run(ctx: AgentContext): Promise<AgentResult> {
    const lastUser = [...ctx.messages].reverse().find(m => m.role === 'user')?.content || '';
    const steps = [
      'Entender objetivo',
      'Coletar requisitos',
      'Quebrar em tarefas',
      'Priorizar e sequenciar',
      'Definir entregáveis',
    ];

    const notes = [
      `Plano base para: ${lastUser.slice(0, 80)}...`,
      ...steps.map((s, i) => `${i + 1}. ${s}`),
    ];

    return { name: this.name, notes };
  }
}
