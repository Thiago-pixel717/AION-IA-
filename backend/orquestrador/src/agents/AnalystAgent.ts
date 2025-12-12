import { Agent, AgentContext, AgentResult } from './types';

export class AnalystAgent implements Agent {
  name = 'analyst';

  canHandle(): boolean {
    return true;
  }

  async run(ctx: AgentContext): Promise<AgentResult> {
    const lastUser = [...ctx.messages].reverse().find(m => m.role === 'user')?.content || '';

    const heuristics: string[] = [];
    if (lastUser.length > 200) heuristics.push('Texto longo: dividir em seções e tópicos.');
    if (/\b(cpc|cpm|ctr|roas|cac)\b/i.test(lastUser)) heuristics.push('Métricas de tráfego detectadas: sugerir otimizações e benchmarks.');
    if (/\bparcelas|financi|juros|%\b/i.test(lastUser)) heuristics.push('Cálculos financeiros: considerar simulações SAC/PRICE.');
    if (/\bapi|endpoint|autentica|token|jwt\b/i.test(lastUser)) heuristics.push('Contexto técnico: fornecer arquitetura de API e segurança.');

    const suggestions = [
      'Organizar resposta em seções (Contexto, Análise, Recomendações, Próximos Passos).',
      'Adicionar exemplos práticos e checagens de risco.',
      'Confirmar pressupostos antes de decisões arriscadas.'
    ];

    return {
      name: this.name,
      notes: [
        ...(heuristics.length ? ['Heurísticas: ' + heuristics.join(' | ')] : []),
        'Sugestões: ' + suggestions.join(' | ')
      ]
    };
  }
}
