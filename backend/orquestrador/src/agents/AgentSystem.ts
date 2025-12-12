import { Agent, AgentContext, AgentResult } from './types';
import { ResearchAgent } from './ResearchAgent';
import { CalculationAgent } from './CalculationAgent';
import { ReasoningAgent } from './ReasoningAgent';
import { PlannerAgent } from './PlannerAgent';
import { AnalystAgent } from './AnalystAgent';
import { AutomationAgent } from './AutomationAgent';
import { NaturalLanguageService } from '../services/NaturalLanguageService';
import { IntentClassification, Message } from '../models/types';

export class AgentSystem {
  private agents: Agent[];

  constructor(private nls: NaturalLanguageService) {
    this.agents = [
      new ResearchAgent(),
      new CalculationAgent(),
      new ReasoningAgent(),
      new PlannerAgent(),
      new AnalystAgent(),
      new AutomationAgent(),
    ];
  }

  async run(
    messages: Message[],
    intent: IntentClassification,
    specialization: string | undefined,
    selected: string[]
  ): Promise<{ ran: string[]; notes: string[]; data: Record<string, any> }>{
    const ctx: AgentContext = { messages, intent, specialization };
    const ran: string[] = [];
    const notes: string[] = [];
    const data: Record<string, any> = {};

    for (const agentName of selected) {
      const agent = this.agents.find(a => a.name === agentName || a.name.toLowerCase().includes(agentName.toLowerCase()));
      if (!agent) continue;
      if (!agent.canHandle(intent)) continue;
      const res: AgentResult = await agent.run(ctx);
      ran.push(res.name);
      if (res.notes?.length) notes.push(...res.notes);
      if (res.data) data[res.name] = res.data;
    }

    return { ran, notes, data };
  }
}
