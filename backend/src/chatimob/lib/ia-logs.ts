import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(__dirname, '../../chatimob/data');
const LOG_FILE = path.join(DATA_DIR, 'ia-logs.json');

function ensureFile() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
  if (!fs.existsSync(LOG_FILE)) fs.writeFileSync(LOG_FILE, JSON.stringify({ logs: [] }), 'utf-8');
}

function readAll(): { logs: any[] } {
  ensureFile();
  try {
    const raw = fs.readFileSync(LOG_FILE, 'utf-8');
    const json = JSON.parse(raw || '{"logs":[]}');
    if (!json.logs || !Array.isArray(json.logs)) return { logs: [] };
    return json;
  } catch { return { logs: [] }; }
}

function writeAll(data: { logs: any[] }) { ensureFile(); fs.writeFileSync(LOG_FILE, JSON.stringify(data), 'utf-8'); }

export function appendIaLog(entry: { ia_name?: string; model?: string | null; status?: string; latency?: number | null; error_message?: string | null; selected_key_index?: number | null; timestamp?: number }) {
  const now = Date.now();
  const safe = {
    ia_name: String(entry.ia_name || 'unknown'),
    model: entry.model ? String(entry.model) : null,
    status: String(entry.status || 'UNKNOWN'),
    latency: typeof entry.latency === 'number' ? entry.latency : null,
    error_message: entry.error_message ? String(entry.error_message) : null,
    selected_key_index: typeof entry.selected_key_index === 'number' ? entry.selected_key_index : null,
    timestamp: entry.timestamp ? Number(entry.timestamp) : now,
  };
  const data = readAll();
  data.logs.push(safe);
  if (data.logs.length > 5000) data.logs = data.logs.slice(-5000);
  writeAll(data);
}

export function getAllIaLogs() { return readAll().logs.slice().reverse(); }

export function clearIaLogs() { writeAll({ logs: [] }); return true; }

export function getIaStatus() {
  const data = readAll();
  const statusMap: Record<string, any> = {};
  for (let i = data.logs.length - 1; i >= 0; i--) {
    const log = data.logs[i];
    const key = log.ia_name;
    if (!statusMap[key]) {
      statusMap[key] = {
        ia_name: key,
        model: log.model || null,
        lastStatus: log.status,
        lastLatency: log.latency,
        lastTimestamp: log.timestamp,
        consecutiveFailures: 0,
        lastErrorMessage: log.status === 'OK' ? null : (log.error_message || null)
      };
      let j = i;
      while (j >= 0) {
        const l = data.logs[j];
        if (l.ia_name !== key) { j--; continue; }
        if (l.status === 'OK') break;
        statusMap[key].consecutiveFailures += 1;
        j--;
      }
    }
  }
  const expected = [
    { ia_name: 'Gemini 1', model: process.env.GEMINI_MODEL_1 || null },
    { ia_name: 'Gemini 2', model: process.env.GEMINI_MODEL_2 || null },
    { ia_name: 'Gemini 3', model: process.env.GEMINI_MODEL_3 || null },
    { ia_name: 'Gemini 4', model: process.env.GEMINI_MODEL_4 || null },
    { ia_name: 'Fallback Groq', model: process.env.GROQ_MODEL || null },
  ];
  expected.forEach((e) => {
    if (!statusMap[e.ia_name]) {
      statusMap[e.ia_name] = { ia_name: e.ia_name, model: e.model, lastStatus: 'UNKNOWN', lastLatency: null, lastTimestamp: null, consecutiveFailures: 0, lastErrorMessage: null };
    } else if (!statusMap[e.ia_name].model) {
      statusMap[e.ia_name].model = e.model;
    }
  });
  return Object.values(statusMap);
}
