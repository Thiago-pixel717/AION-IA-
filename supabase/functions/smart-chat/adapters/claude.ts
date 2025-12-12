export type ClaudeMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export async function callClaudeDirect(
  messages: ClaudeMsg[],
  opts: { model?: string; timeoutMs?: number } = {},
): Promise<{ text: string; raw: unknown }> {
  const apiKey = Deno.env.get('CLAUDE_API_KEY');
  if (!apiKey) throw new Error('Claude API key not configured');

  const model = opts.model || Deno.env.get('CLAUDE_MODEL') || 'claude-3-opus-20240229';
  const timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 8000;

  // Separate optional system instruction (first system)
  let system = '';
  const nonSystem: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages || []) {
    if (m.role === 'system' && !system) {
      system = m.content || '';
    } else if (m.role === 'user' || m.role === 'assistant') {
      nonSystem.push({ role: m.role, content: m.content || '' });
    }
  }

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        temperature: 0.2,
        system: system || undefined,
        messages: nonSystem,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Anthropic HTTP ${res.status}: ${errText}`);
    }
    const data = await res.json();
    const text = (Array.isArray(data?.content) && data.content[0]?.text)
      || (typeof data?.completion === 'string' ? data.completion : '')
      || (typeof data?.output === 'string' ? data.output : '')
      || '';
    return { text: typeof text === 'string' ? text : '', raw: data };
  } finally {
    clearTimeout(id);
  }
}
