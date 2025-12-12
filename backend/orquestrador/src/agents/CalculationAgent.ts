import { Agent, AgentContext, AgentResult } from './types';

function safeCalcExpression(expr: string): number | null {
  // allow digits, spaces, parentheses, and basic ops
  const cleaned = expr.replace(/[^0-9+\-*/()., ]/g, '').replace(/,/g, '.');
  if (!cleaned.trim()) return null;
  try {
    // very limited eval of arithmetic only
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return (${cleaned})`);
    const val = fn();
    if (typeof val === 'number' && isFinite(val)) return val;
    return null;
  } catch {
    return null;
  }
}

export class CalculationAgent implements Agent {
  name = 'calculation';

  canHandle(intent: AgentContext['intent']): boolean {
    return intent.needsComputation || intent.tags.includes('calc');
  }

  async run(ctx: AgentContext): Promise<AgentResult> {
    const lastUser = [...ctx.messages].reverse().find(m => m.role === 'user')?.content || '';

    // Try to extract expression after keywords
    const match = lastUser.match(/(?:calcule|calcular|calc)[:\s]*([0-9+\-*/()., ]+)/i);
    const expr = match?.[1] || lastUser;
    const value = safeCalcExpression(expr);

    return {
      name: this.name,
      notes: value != null
        ? [`Expressão: ${expr.trim()}`, `Resultado: ${value}`]
        : ['Nenhuma expressão aritmética válida detectada'],
      data: value != null ? { expression: expr.trim(), result: value } : undefined,
    };
  }
}
