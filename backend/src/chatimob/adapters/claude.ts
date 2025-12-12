export type ClaudeMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export async function claudeChatCompletion(
  messages: ClaudeMsg[],
  opts: { model?: string; timeoutMs?: number } = {}
): Promise<string> {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error('Claude API key not configured');
  const model = opts.model || process.env.CLAUDE_MODEL || 'claude-3-opus-20240229';
  const timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 8000;

  let system = '';
  const chat: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages || []) {
    if (m.role === 'system' && !system) system = m.content || '';
    else if (m.role === 'user' || m.role === 'assistant') chat.push({ role: m.role, content: m.content || '' });
  }

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({ model, max_tokens: 1024, temperature: 0.2, system: system || undefined, messages: chat }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    const text = (Array.isArray(data?.content) && data.content[0]?.text)
      || (typeof data?.completion === 'string' ? data.completion : '')
      || (typeof data?.output === 'string' ? data.output : '')
      || '';
    return typeof text === 'string' ? text : '';
  } finally {
    clearTimeout(id);
  }
}
