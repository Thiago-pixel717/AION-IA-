import axios from 'axios';

const ANTHROPIC_API_KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
const ANTHROPIC_MODEL = (process.env.ANTHROPIC_MODEL || 'claude-3-haiku-20240307').trim();

export async function getChatCompletion(message: string, history: Array<{ role: 'user'|'assistant'; content: string }> = []): Promise<string> {
  if (!ANTHROPIC_API_KEY) throw new Error('Anthropic API key not configured');
  const messages = [
    ...history.map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: message }
  ];
  const res = await axios.post('https://api.anthropic.com/v1/messages', {
    model: ANTHROPIC_MODEL,
    max_tokens: 1000,
    temperature: 0.7,
    messages
  }, {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    timeout: 30000,
  });
  const text = res.data?.content?.[0]?.text || '';
  return text.toString();
}

export const adapterInfo = {
  name: 'Claude',
  provider: 'Anthropic',
  model: ANTHROPIC_MODEL,
  capabilities: ['chat'],
  requiredEnvVars: ['ANTHROPIC_API_KEY']
};
