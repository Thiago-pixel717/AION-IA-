import { callGeminiWithRotation } from '../lib/gemini-rotator';

type Msg = { role: 'system'|'user'|'assistant'; content: string };

function toGeminiChatInput(messages: Msg[]) {
  const system = (messages || [])
    .filter((m) => m.role === 'system')
    .map((m) => m.content || '')
    .join('\n');

  const rest = (messages || []).filter((m) => m.role !== 'system');
  const history = rest.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content || '' }] }));
  while (history.length > 0 && history[0].role === 'model') history.shift();

  return { history, system };
}

export async function geminiChatCompletion(messages: Msg[], _model?: string, timeoutMs = 15000): Promise<string> {
  const { history, system } = toGeminiChatInput(messages);
  const modelName = _model || process.env.GEMINI_MODEL || process.env.GEMINI_MODEL_1 || 'gemini-2.0-flash';
  const { text } = await callGeminiWithRotation({ modelName, history: history as any, system, timeoutMs });
  return typeof text === 'string' ? text : '';
}
