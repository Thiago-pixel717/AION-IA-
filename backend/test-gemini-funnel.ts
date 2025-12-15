import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { callGeminiWithRotation } from './src/chatimob/lib/gemini-rotator';

type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

type Part = { text: string };
type HistoryItem = { role: 'user' | 'model'; parts: Part[] };

function loadEnv() {
  const backendEnvCandidates = [
    path.resolve(process.cwd(), 'backend/.env'),
    path.resolve(__dirname, '.env'),
  ];

  for (const p of backendEnvCandidates) {
    if (fs.existsSync(p)) {
      dotenv.config({ path: p, override: true });
      return;
    }
  }

  const fallback = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(fallback)) {
    dotenv.config({ path: fallback, override: false });
  }
}

function splitList(v?: string) {
  return (v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function getGeminiKeys(): string[] {
  const candidates = [
    ...splitList(process.env.GEMINI_KEYS),
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ].filter(Boolean) as string[];
  return uniq(candidates);
}

function getGeminiModelCandidates(): string[] {
  return uniq(
    [
      process.env.GEMINI_MODEL_1,
      process.env.GEMINI_MODEL_2,
      process.env.GEMINI_MODEL_3,
      process.env.GEMINI_MODEL_4,
      process.env.GEMINI_MODEL,
      'gemini-2.0-flash',
    ]
      .map((m) => String(m || '').trim())
      .filter(Boolean)
  );
}

function toGeminiChatInput(messages: Msg[]) {
  const system = (messages || [])
    .filter((m) => m.role === 'system')
    .map((m) => m.content || '')
    .join('\n');

  const rest = (messages || []).filter((m) => m.role !== 'system');

  let lastUserIdx = -1;
  for (let i = rest.length - 1; i >= 0; i--) {
    if (rest[i]?.role === 'user') {
      lastUserIdx = i;
      break;
    }
  }

  const history: HistoryItem[] = rest.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content || '' }],
  }));

  while (history.length > 0 && history[0].role === 'model') history.shift();

  return { history, system };
}

async function runTest(label: string, messages: Msg[]) {
  console.log(`\n\n🔄 ${label}`);

  const modelName =
    process.env.GEMINI_MODEL_1 || process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const { history, system } = toGeminiChatInput(messages);

  const start = Date.now();
  try {
    const { text, selectedKeyIndex, selectedModel } = await callGeminiWithRotation({
      modelName,
      history,
      system,
      timeoutMs: 15000,
    });

    const totalTime = Date.now() - start;
    const keys = getGeminiKeys();

    console.log('\n📊 Resultado:');
    console.log('  Status: ✅ Sucesso');
    console.log(`  Modelo usado: ${selectedModel || modelName}`);
    console.log(`  Posição no funil (chaves): ${selectedKeyIndex + 1}/${keys.length}`);
    console.log(`  Tempo total: ${totalTime}ms`);
    console.log(`  Resposta: ${String(text).trim().slice(0, 200)}...`);

    return { ok: true, text: String(text) };
  } catch (err) {
    const totalTime = Date.now() - start;
    const msg = String((err as any)?.message || err || '');

    console.log('\n📊 Resultado:');
    console.log('  Status: ❌ Falha');
    console.log(`  Tempo total: ${totalTime}ms`);
    console.log(`  Erro: ${msg}`);

    return { ok: false, error: msg };
  }
}

async function main() {
  loadEnv();

  console.log('🧪 Testando Funil de Gemini\n');

  const keys = getGeminiKeys();
  const models = getGeminiModelCandidates();

  console.log('📋 Configuração do Funil:');
  console.log(
    JSON.stringify(
      {
        enabled: keys.length > 0,
        keyCount: keys.length,
        modelCandidates: models,
      },
      null,
      2
    )
  );

  if (!keys.length) {
    console.error('\n❌ Funil não configurado! Configure pelo menos GEMINI_API_KEY_1 ou GEMINI_KEYS no .env');
    process.exit(1);
  }

  await runTest('Teste 1: Pergunta simples ("Olá, como você está?")', [
    { role: 'user', content: 'Olá, como você está?' },
  ]);

  const history: Msg[] = [
    { role: 'user', content: 'Meu nome é João' },
    { role: 'assistant', content: 'Prazer em conhecê-lo, João!' },
    { role: 'user', content: 'Qual é o meu nome?' },
  ];

  const r2 = await runTest('Teste 2: Pergunta com contexto ("Qual é o meu nome?")', history);

  if (r2.ok && String((r2 as any).text || '').toLowerCase().includes('joão')) {
    console.log('  ✅ Contexto preservado corretamente!');
  } else if (r2.ok) {
    console.log('  ⚠️  Resposta não menciona o nome do contexto');
  }

  console.log('\n\n✅ Testes concluídos!');
}

main().catch((e) => {
  console.error('💥 Erro fatal no teste:', (e as any)?.message || e);
  process.exit(1);
});
