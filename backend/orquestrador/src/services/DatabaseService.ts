type AnyObj = Record<string, any>;

export class DatabaseService {
  private logs: AnyObj[] = [];
  private memories: AnyObj[] = [];

  async saveLog(entry: AnyObj) {
    this.logs.push({ ...entry, ts: new Date().toISOString() });
    if (this.logs.length > 5000) this.logs.shift();
  }

  async queryLogs(limit = 100) {
    return this.logs.slice(-limit);
  }

  async saveMemory(record: { sessionId: string; data: AnyObj }) {
    this.memories.push({ ...record, ts: Date.now() });
    if (this.memories.length > 5000) this.memories.shift();
  }

  async findMemories(sessionId: string, limit = 50) {
    return this.memories.filter(m => m.sessionId === sessionId).slice(-limit);
  }
}
