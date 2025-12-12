// Simple in-memory vector store simulator for dev/testing
export class MemoryManagerV2 {
  private static instance: MemoryManagerV2;
  private store: Array<{ id: string; text: string; meta: any; vector: number[]; ts: number }> = [];
  private constructor() {}
  static getInstance() {
    if (!MemoryManagerV2.instance) MemoryManagerV2.instance = new MemoryManagerV2();
    return MemoryManagerV2.instance;
  }

  private fakeEmbed(text: string) {
    const arr = new Array(32).fill(0);
    for (let i = 0; i < Math.min(128, text.length); i++) arr[i % 32] += text.charCodeAt(i);
    const norm = Math.sqrt(arr.reduce((s, v) => s + v * v, 0)) || 1;
    return arr.map(v => v / norm);
  }

  save(text: string, meta: any = {}) {
    const id = `m_${Date.now()}_${this.store.length}`;
    const v = this.fakeEmbed(text);
    const item = { id, text, meta, vector: v, ts: Date.now() };
    this.store.push(item);
    return item;
  }

  private cosine(a: number[], b: number[]) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i]*a[i]; nb += b[i]*b[i]; }
    return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-9);
  }

  query(text: string, topK = 5) {
    if (!text) return [] as Array<any>;
    const qv = this.fakeEmbed(text);
    const scored = this.store.map(it => ({ item: it, score: this.cosine(qv, it.vector) }));
    scored.sort((a,b) => b.score - a.score);
    return scored.slice(0, topK).map(s => ({ ...s.item, score: s.score }));
  }
}
