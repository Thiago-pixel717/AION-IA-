import fs from 'fs';
import path from 'path';
import { MemoryManagerV2 } from './MemoryManagerV2';

let seeded = false;

function resolveSeedPath(rel: string) {
  const cands = [
    path.resolve(process.cwd(), 'orquestrador', 'seeds', rel),
    path.resolve(process.cwd(), 'seeds', rel),
    path.resolve(__dirname, '../../seeds', rel),
  ];
  for (const p of cands) {
    try { if (fs.existsSync(p)) return p; } catch {}
  }
  return undefined;
}

function readText(rel: string): string | undefined {
  const p = resolveSeedPath(rel);
  if (!p) return undefined;
  try {
    const t = fs.readFileSync(p, 'utf-8');
    return t?.trim() ? t.trim() : undefined;
  } catch { return undefined; }
}

function readJson<T = any>(rel: string): T | undefined {
  const p = resolveSeedPath(rel);
  if (!p) return undefined;
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')); } catch { return undefined; }
}

function chunkText(text: string, maxLen = 1200): string[] {
  const paras = text.split(/\n{2,}/g).map(s => s.trim()).filter(Boolean);
  const out: string[] = [];
  let buf = '';
  for (const p of paras) {
    if ((buf + '\n\n' + p).length > maxLen) {
      if (buf.trim()) out.push(buf.trim());
      buf = p;
    } else {
      buf = buf ? `${buf}\n\n${p}` : p;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

export async function seedMemoryOnStartup(logger?: { info: Function; warn: Function }) {
  if (seeded) return; // in-process idempotency
  if (process.env.ORQ_SEED_DISABLE === '1') return;
  seeded = true;
  try {
    const mem = MemoryManagerV2.getInstance();

    const prefs = readJson<any>('preferences.json');
    if (prefs) {
      const summary = [
        'Preferências do usuário:',
        prefs.concise ? '- respostas concisas' : undefined,
        prefs.no_emojis ? '- sem emojis' : undefined,
        prefs.no_headers ? '- sem cabeçalhos (#)' : undefined,
        prefs.links_markdown ? '- links em Markdown [texto](url)' : undefined,
        Array.isArray(prefs.priority_links) && prefs.priority_links.length
          ? `Links confiáveis: ${prefs.priority_links.join(', ')}`
          : undefined,
      ].filter(Boolean).join('\n');
      mem.save(summary, { type: 'preferences', source: 'seeds/preferences.json' });
    }

    const transcripts = readText('transcripts.txt');
    if (transcripts) {
      const chunks = chunkText(transcripts, 1500);
      chunks.forEach((ch, i) => mem.save(ch, { type: 'transcript', source: 'seeds/transcripts.txt', idx: i }));
      logger?.info?.({ chunks: chunks.length }, 'seed.transcripts_loaded');
    } else {
      logger?.warn?.({}, 'seed.no_transcripts_found');
    }
  } catch (e) {
    logger?.warn?.({ err: (e as Error).message }, 'seed.failed');
  }
}
