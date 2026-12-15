// Runs the dev environment: starts the Postgres and Mailpit containers, runs `turbo run dev`
// and stops them when turbo exits (Ctrl+C, `q` in the turbo UI, a
// crash or a closed terminal), so port 5432 is free for other projects.
import { spawn, spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const backendScript = (name) => ['--workspace', 'apps/backend', 'run', name];

function runNpm(args, stdio = 'inherit') {
  const result = spawnSync('npm', args, { stdio, shell: isWindows });
  return result.status ?? 1;
}

const startStatus = runNpm(backendScript('db:start'));
if (startStatus !== 0) process.exit(startStatus);

let terminalClosed = false;
let databaseStopped = false;

function stopDatabase() {
  if (databaseStopped) return;
  databaseStopped = true;
  if (!terminalClosed) console.log('\nStopping the Postgres and Mailpit containers...');
  runNpm(backendScript('db:stop'), terminalClosed ? 'ignore' : 'inherit');
}

// Every workspace's `dev` is a persistent watcher that turbo must start at once,
// so dev needs a slot per workspace; turbo.json's per-core limit is for build and test.
const turbo = spawn('turbo', ['run', 'dev', '--concurrency=30'], {
  stdio: 'inherit',
  shell: isWindows,
});

// Ctrl+C and a closed terminal reach turbo directly (same process group), so
// this process only stays alive until turbo has shut the apps down.
process.on('SIGINT', () => {});
process.on('SIGHUP', () => {
  terminalClosed = true;
});
process.on('SIGTERM', () => turbo.kill('SIGTERM'));

turbo.on('error', (error) => {
  console.error(`Could not start turbo: ${error.message}`);
  stopDatabase();
  process.exit(1);
});

turbo.on('exit', (code, signal) => {
  stopDatabase();
  process.exit(code ?? (signal ? 130 : 0));
});
