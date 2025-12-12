type Msg = { role: 'system'|'user'|'assistant'; content: string };

export async function openaiChatCompletion(messages: Msg[], model?: string, timeoutMs = 12000): Promise<string> {
  const key = process.env.OPENAI_API_KEY || '';
  if (!key) throw new Error('OPENAI_API_KEY not configured');
  const used = model || process.env.OPENAI_MODEL || 'gpt-3.5-turbo';

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const body = { model: used, messages, max_tokens: 1200, temperature: 0.7 } as any;
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${await res.text().catch(()=>'')}`);
    const data: any = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return String(text || '');
  } finally { clearTimeout(id); }
}
