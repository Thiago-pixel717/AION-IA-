#!/usr/bin/env node
import 'dotenv/config';
import fs from 'fs';
import path from 'path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const [k, v] = a.split('=');
    const key = k.replace(/^--/, '');
    args[key] = v ?? argv[++i];
  }
  return args;
}

async function ensureFetch() {
  if (typeof fetch !== 'undefined') return fetch;
  const { default: nodeFetch } = await import('node-fetch');
  return nodeFetch;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function preview(str, n = 200) {
  const s = (str || '').toString();
  return s.length > n ? s.slice(0, n) + '…' : s;
}

async function callSmartChat({ endpoint, key, fn = 'smart-chat', specialization = 'imobiliario', question }) {
  const f = await ensureFetch();
  const url = `${endpoint.replace(/\/$/, '')}/functions/v1/${fn}`;
  const res = await f(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ specialization, messages: [{ role: 'user', content: question }] }),
  });
  const headers = {
    status: res.status,
    'X-Search-Needed': res.headers.get('X-Search-Needed'),
    'X-Provider': res.headers.get('X-Provider'),
    'X-RAG-Used': res.headers.get('X-RAG-Used'),
    'X-Fallback': res.headers.get('X-Fallback'),
  };
  // Read body as text (SSE compatible)
  const bodyText = await res.text();
  return { headers, bodyText };
}

async function fetchIaLogs({ endpoint, key, limit = 20 }) {
  const f = await ensureFetch();
  const url = `${endpoint.replace(/\/$/, '')}/rest/v1/ia_logs?select=created_at,question_preview,provider,rag_used,rag_sufficient,websearch_needed,websearch_used&order=created_at.desc&limit=${limit}`;
  const res = await f(url, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) return [];
  return res.json();
}

function includesAny(text, keywords = []) {
  const lower = (text || '').toLowerCase();
  return keywords.some(k => lower.includes(k.toLowerCase()));
}

async function main() {
  const args = parseArgs(process.argv);
  const endpoint = args.endpoint || args.url || process.env.SUPABASE_URL;
  const key = args.apikey || args.key || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const fn = args.function || 'smart-chat';
  const spec = args.specialization || 'imobiliario';
  const samplePath = args.sample || path.resolve('tests/sample-chats.json');
  const outPath = path.resolve('tests/report.json');

  if (!endpoint || !key) {
    console.error('Usage: node run-smart-chat-tests.mjs --endpoint=https://<proj>.supabase.co --apikey=<SERVICE_ROLE_KEY> [--function=smart-chat] [--specialization=imobiliario]');
    process.exit(1);
  }

  if (!fs.existsSync(samplePath)) {
    console.error(`Sample file not found: ${samplePath}`);
    process.exit(1);
  }

  const samples = JSON.parse(fs.readFileSync(samplePath, 'utf-8'));
  const results = [];

  for (const tc of samples) {
    const question = tc.question;
    const expect = tc.expect || {};

    let headers = {};
    let bodyText = '';
    let okHeaders = false;
    let okTextIncludes = true; // default true if no keywords
    let okLogRecorded = false;
    let error = null;

    try {
      const call = await callSmartChat({ endpoint, key, fn, specialization: spec, question });
      headers = call.headers;
      bodyText = call.bodyText;

      // Basic header checks
      const searchNeeded = headers['X-Search-Needed'];
      const provider = headers['X-Provider'];
      okHeaders = provider != null; // at least a provider should be reported
      if (typeof expect.searchNeeded === 'boolean') {
        okHeaders = okHeaders && String(expect.searchNeeded) === String(searchNeeded);
      }

      if (Array.isArray(expect.keywords) && expect.keywords.length) {
        okTextIncludes = includesAny(bodyText, expect.keywords);
      }

      // Give DB a moment to store logs
      await sleep(800);
      const logs = await fetchIaLogs({ endpoint, key, limit: 20 });
      const found = logs.find(row => (row?.question_preview || '').length && question.includes(row.question_preview));
      okLogRecorded = Boolean(found);
    } catch (e) {
      error = e.message || String(e);
    }

    const pass = okHeaders && okTextIncludes && okLogRecorded && !error;
    results.push({
      id: tc.id,
      type: tc.type,
      question,
      headers,
      textPreview: preview(bodyText, 300),
      okHeaders,
      okTextIncludes,
      okLogRecorded,
      error,
      pass,
    });
  }

  const summary = {
    total: results.length,
    passed: results.filter(r => r.pass).length,
    failed: results.filter(r => !r.pass).length,
    timestamp: new Date().toISOString(),
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ summary, results }, null, 2));
  console.log(`Done. Report saved to ${outPath}`);
  console.log(summary);
}

main().catch((e) => { console.error(e); process.exit(1); });
