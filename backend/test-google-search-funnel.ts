import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { tryGoogleSearchFunnel, getGoogleSearchFunnelInfo } from './src/chatimob/lib/googleSearchFunnel';

type SearchItem = { title: string; link: string; snippet: string; displayLink?: string };

type SearchResult =
  | {
      success: true;
      results: SearchItem[];
      error: null;
      source: 'google_search';
      latency: number;
      used?: { keyIndex: number | null; cxIndex: number | null };
      funnelPosition?: number | null;
      funnelTotal?: number;
      totalResults?: number | null;
    }
  | {
      success: false;
      results: SearchItem[];
      error: string;
      source: 'google_search';
      latency: number;
      funnelTotal?: number;
      lastError?: string;
    };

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

function formatUsed(used?: { keyIndex: number | null; cxIndex: number | null }) {
  if (!used) return 'n/a';
  const ki = used.keyIndex;
  const ci = used.cxIndex;
  if (typeof ki !== 'number' || typeof ci !== 'number') return 'n/a';
  return `keyIndex=${ki + 1}, cxIndex=${ci + 1}`;
}

async function runQuery(label: string, query: string) {
  console.log(`\n\n🔄 ${label}`);
  console.log(`Query: "${query}"\n`);

  const startTime = Date.now();

  try {
    const result = (await tryGoogleSearchFunnel(query, { num: 3, timeoutMs: 10000 })) as SearchResult;
    const totalTime = Date.now() - startTime;

    console.log('\n📊 Resultado:');
    console.log(`  Status: ${result.success ? '✅ Sucesso' : '❌ Falha'}`);

    if (result.success) {
      console.log(`  Usado: ${formatUsed(result.used)}`);
      if (typeof result.funnelPosition === 'number' && typeof result.funnelTotal === 'number') {
        console.log(`  Posição no funil: ${result.funnelPosition}/${result.funnelTotal}`);
      }
      console.log(`  Latência (funnel): ${result.latency}ms`);
      console.log(`  Tempo total: ${totalTime}ms`);
      console.log(`  Resultados encontrados: ${result.results.length}`);

      if (result.results.length > 0) {
        console.log('\n  📄 Primeiros resultados:');
        result.results.slice(0, 3).forEach((item, i) => {
          console.log(`    ${i + 1}. ${item.title}`);
          console.log(`       ${item.link}`);
          console.log(`       ${String(item.snippet || '').substring(0, 120)}...`);
        });
      }

      return { ok: true, result };
    }

    console.log(`  Erro: ${result.error}`);
    if (result.lastError) console.log(`  lastError: ${result.lastError}`);
    if (typeof result.funnelTotal === 'number') console.log(`  Funil total (keys*cxs): ${result.funnelTotal}`);
    console.log(`  Tempo total: ${totalTime}ms`);

    return { ok: false, result };
  } catch (error) {
    const msg = String((error as any)?.message || error || '');
    console.error('💥 Erro no teste:', msg);
    return { ok: false, error: msg };
  }
}

async function main() {
  loadEnv();

  console.log('🧪 Testando Funil de Google Search\n');

  console.log('📋 Configuração do Funil:');
  const info = getGoogleSearchFunnelInfo();
  console.log(JSON.stringify(info, null, 2));

  if (!info.enabled) {
    console.error('\n❌ Funil não configurado! Configure pelo menos GOOGLE_SEARCH_KEY_1 e GOOGLE_CX_1 (ou GOOGLE_SEARCH_KEY/GOOGLE_CX) no .env');
    process.exit(1);
  }

  await runQuery('Teste 1: Busca simples', 'imóveis em São Paulo');
  await runQuery('Teste 2: Busca com termo diferente', 'apartamentos Rio de Janeiro');

  console.log('\n\n✅ Testes concluídos!');
  console.log('\nDicas:');
  console.log('- Se der erro 429/quota, o funil tenta automaticamente outras combinações de KEY/CX');
  console.log('- Para testar fallback, remova temporariamente GOOGLE_SEARCH_KEY_1 ou GOOGLE_CX_1');
}

main().catch((e) => {
  console.error('💥 Erro fatal no teste:', (e as any)?.message || e);
  process.exit(1);
});
