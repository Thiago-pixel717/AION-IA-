export async function huggingfaceChatCompletion(message: string, model?: string, timeoutMs = 8000): Promise<string> {
  const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
  if (!HF_API_KEY) throw new Error('Hugging Face API key not configured');
  const HF_MODEL = model || process.env.HUGGINGFACE_MODEL || 'microsoft/DialoGPT-medium';
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api-inference.huggingface.co/models/${HF_MODEL}`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs: message, parameters: { max_length: 1000, temperature: 0.7, do_sample: true } }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HuggingFace HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (Array.isArray(data) && data[0]?.generated_text) return String(data[0].generated_text).trim();
    throw new Error('Invalid HuggingFace response');
  } finally { clearTimeout(id); }
}
