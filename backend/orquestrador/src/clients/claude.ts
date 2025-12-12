import axios from 'axios';

const CLAUDE_API_KEY = (process.env.CLAUDE_API_KEY || '').trim();
const CLAUDE_MODEL = (process.env.CLAUDE_MODEL || 'claude-3-opus-20240229').trim();

export async function getChatCompletion(message: string, history: Array<{ role: 'user'|'assistant'; content: string }> = []): Promise<string> {
  if (!CLAUDE_API_KEY) throw new Error('Claude API key not configured');
  const messages = [
    ...history,
    { role: 'user', content: message }
  ];
  const res = await axios.post('https://api.anthropic.com/v1/messages', {
    model: CLAUDE_MODEL,
    max_tokens: 1024,
    temperature: 0.7,
    system: `Você é um assistente útil, versátil e generalista. Responda sempre em português brasileiro, de forma clara, objetiva e útil.`,
    messages
  }, {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': CLAUDE_API_KEY,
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
  model: CLAUDE_MODEL,
  capabilities: ['chat'],
  requiredEnvVars: ['CLAUDE_API_KEY']
};
