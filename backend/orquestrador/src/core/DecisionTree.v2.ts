export class DecisionTreeV2 {
  /** Weighted decision taking signals: { intent, confidence, memoryScore? } */
  static decide(signals: { intent?: string; confidence?: number; memoryScore?: number }) {
    const intent = signals.intent || 'general';
    const c = signals.confidence ?? 0;
    if (intent === 'calc' && c > 0.6) return { module: 'calculation', reason: 'high_confidence_calc' };
    if (intent === 'search' && c > 0.4) return { module: 'research', reason: 'search_signal' };
    if ((signals.memoryScore ?? 0) > 0.6) return { module: 'reasoning', reason: 'memory_related' };
    if (intent === 'plan') return { module: 'planner', reason: 'plan' };
    if (intent === 'automate') return { module: 'automation', reason: 'automate' };
    return { module: 'reasoning', reason: 'fallback' };
  }
}
