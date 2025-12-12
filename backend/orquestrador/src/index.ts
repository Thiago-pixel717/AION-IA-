import * as dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { createServer } from './api/server';
import { seedMemoryOnStartup } from './memory/seed-loader';

// Force-load backend/.env as the single source of truth for orchestrator
(() => {
  const candidates = [
    // From backend/orquestrador/src -> ../../.env resolves to backend/.env
    path.resolve(__dirname, '../../.env'),
    // Fallback when starting from repo root or other CWDs
    path.resolve(process.cwd(), 'backend/.env'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      dotenv.config({ path: p, override: true });
      break;
    }
  }
})();

const port = Number(process.env.ORCHESTRATOR_PORT || 4350);

async function main() {
  const app = await createServer();
  try {
    await seedMemoryOnStartup(app.log);
    await app.listen({ port, host: '0.0.0.0' });
    app.log.info(`Orchestrator listening on port ${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
