import axios from 'axios';

const HF_API_KEY = (process.env.HUGGINGFACE_API_KEY || '').trim();
const HF_MODEL = (process.env.HUGGINGFACE_MODEL || 'microsoft/DialoGPT-medium').trim();

export async function getChatCompletion(message: string, history: Array<{ role: 'user'|'assistant'; content: string }> = []): Promise<string> {
  if (!HF_API_KEY) throw new Error('Hugging Face API key not configured');
  const res = await axios.post(`https://api-inference.huggingface.co/models/${HF_MODEL}`,
    {
      inputs: message,
      parameters: { max_length: 1000, temperature: 0.7, do_sample: true },
      options: { wait_for_model: true }
    },
    { headers: { Authorization: `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 30000 }
  );
  const data = res.data;
  if (Array.isArray(data) && data[0]?.generated_text) {
    return String(data[0].generated_text).replace(message, '').trim();
  }
  if (typeof data === 'string') return data;
  throw new Error('Invalid response format from Hugging Face');
}

export const adapterInfo = {
  name: 'Hugging Face',
  provider: 'Hugging Face',
  model: HF_MODEL,
  capabilities: ['chat'],
  requiredEnvVars: ['HUGGINGFACE_API_KEY']
};
