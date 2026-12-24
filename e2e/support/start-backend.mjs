// Starts the VoyageHub backend for Playwright against a throwaway embedded (PGlite) database:
// wipe e2e data -> migrate -> seed destinations -> seed demo accounts -> run the API.
// The backend's own .env is NOT loaded (DOTENV_CONFIG_PATH points to a missing file), so a
// DATABASE_URL configured there can never be touched by an e2e run.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(here, '../..');
const backendDir = resolve(process.env.VOYAGEHUB_BACKEND_DIR ?? resolve(frontendDir, '../VoyageHub_back'));
const dataDir = resolve(frontendDir, 'e2e/.data');
const apiPort = process.env.E2E_API_PORT ?? '4100';
const webPort = process.env.E2E_WEB_PORT ?? '5190';

if (!existsSync(resolve(backendDir, 'src/server.js'))) {
  console.error(`VoyageHub backend not found at ${backendDir}. Set VOYAGEHUB_BACKEND_DIR.`);
  process.exit(1);
}

const key = () => randomBytes(32).toString('base64');
const env = {
  ...process.env,
  DOTENV_CONFIG_PATH: resolve(dataDir, 'no-such.env'),
  NODE_ENV: 'development',
  PORT: apiPort,
  APP_BASE_URL: `http://localhost:${webPort}`,
  LOCAL_DATABASE_DIRECTORY: resolve(dataDir, 'db'),
  EMAIL_PROVIDER: 'console',
  STORAGE_PROVIDER: 'local',
  LOCAL_STORAGE_DIRECTORY: resolve(dataDir, 'storage'),
  LOCAL_STORAGE_PUBLIC_URL: `http://localhost:${apiPort}`,
  MALWARE_SCANNER: 'development',
  EMAIL_TOKEN_ENCRYPTION_KEY: key(),
  MFA_ENCRYPTION_KEY: key(),
  GUEST_DATA_ENCRYPTION_KEY: key(),
  WEBHOOK_SECRET_ENCRYPTION_KEY: key(),
  LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
};
delete env.DATABASE_URL;
delete env.BACKUP_DATABASE_URL;

function run(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, args, { cwd: backendDir, env, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolvePromise() : reject(new Error(`node ${args.join(' ')} exited with ${code}`))));
  });
}

rmSync(dataDir, { recursive: true, force: true });
await run(['scripts/migrate.js']);
await run([resolve(here, 'seed-destinations.mjs')]);
await run(['scripts/seed-demo.js']);

const server = spawn(process.execPath, ['src/server.js'], { cwd: backendDir, env, stdio: 'inherit' });
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', stop);
server.on('exit', (code) => process.exit(code ?? 0));
