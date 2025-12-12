import axios from 'axios';

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = (process.env.OPENAI_MODEL || 'gpt-3.5-turbo').trim();

export async function getChatCompletion(message: string, history: Array<{ role: 'user'|'assistant'; content: string }> = []): Promise<string> {
  if (!OPENAI_API_KEY) throw new Error('OpenAI API key not configured');
  const messages = [
    ...history.map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: message }
  ];
  const res = await axios.post('https://api.openai.com/v1/chat/completions', {
    model: OPENAI_MODEL,
    messages,
    max_tokens: 1000,
    temperature: 0.7,
  }, {
    headers: { 'Authorization': `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    timeout: 30000,
  });
  return (res.data?.choices?.[0]?.message?.content || '').toString();
}

export const adapterInfo = {
  name: 'OpenAI GPT',
  provider: 'OpenAI',
  model: OPENAI_MODEL,
  capabilities: ['chat'],
  requiredEnvVars: ['OPENAI_API_KEY']
};
