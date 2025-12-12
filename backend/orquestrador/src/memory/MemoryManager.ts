import { Message, PipelineState } from '../models/types';

interface MemoryRecord {
  sessionId: string;
  messages: Message[];
  vector?: number[];
  createdAt: number;
}

export class MemoryManager {
  private records: MemoryRecord[] = [];

  async store(sessionId: string, messages: Message[], reply: string, state: PipelineState): Promise<void> {
    const assistantMsg: Message = { role: 'assistant', content: reply };
    const all: Message[] = [...messages, assistantMsg];
    this.records.push({ sessionId, messages: all, createdAt: Date.now() });
    if (this.records.length > 1000) this.records.shift();
  }

  async retrieve(sessionId: string, messages: Message[]): Promise<Message[]> {
    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const terms = lastUser.toLowerCase().split(/\W+/).filter(Boolean);
    const recs = this.records.filter(r => r.sessionId === sessionId).slice(-50);
    const scored = recs.map(r => ({
      rec: r,
      score: r.messages.reduce((acc, m) => acc + (terms.some(t => m.content.toLowerCase().includes(t)) ? 1 : 0), 0)
    }));
    scored.sort((a,b) => b.score - a.score);
    const top = scored.slice(0, 3).flatMap(s => s.rec.messages).slice(-20);
    return top;
  }
}
