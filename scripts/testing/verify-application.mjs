import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, writeFile, rmdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), reportRoot = join(root, '.cache/application-acceptance');
// Fixed commands only: no caller DSN, live origin, deployment or remote backup
// action is accepted by this application acceptance entry point.
const stages = [
  ['types', ['node_modules/typescript/bin/tsc', '--noEmit']],
  ['unit', ['--test', 'tests/unit/**/*.test.mjs']],
  ['http-integration', ['--test', 'tests/integration/http/*.test.mjs']],
  ['migration-integrity', ['tools/database/verify.mjs']],
  ['database-artifacts', ['--test', 'tools/database/validation/verify.test.mjs']],
  ['media-integration', ['--test', 'tests/integration/media/upload-images.test.mjs']],
  ['public-build', ['--test', 'tests/integration/build/release-build.test.mjs']],
  ['public-content', ['--test', 'tests/integration/build/public-content-build.test.mjs']],
  ['public-browser', ['--test', 'tests/integration/build/discovery-browser.test.mjs']],
  ['connected-build', ['scripts/build-server.mjs']],
  ['database-workspace-browser', ['--test', 'tests/postgres/content-workspace.test.mjs']],
  ['database-removal-recovery', ['--test', 'tests/postgres/removal-execution.test.mjs']]
];
async function inputIdentity() {
  const inputs = {};
  async function visit(directory) {
    for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
      if (['.astro', '__pycache__', 'node_modules'].includes(entry.name)) continue;
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Linked acceptance input refused');
      if (entry.isDirectory()) await visit(path);
      else if (/\.(ts|mjs|astro|css|py|sql|json|webmanifest|svg|png|jpg|jpeg|webp)$/.test(entry.name)) inputs[path.replaceAll('\\', '/')] = createHash('sha256').update(await readFile(join(root, path))).digest('hex');
    }
  }
  for (const directory of ['src', 'scripts', 'database', 'tools/database', 'tests', 'public']) await visit(directory);
  for (const name of ['package.json', 'package-lock.json', 'astro.config.mjs', 'tsconfig.json']) inputs[name] = createHash('sha256').update(await readFile(join(root, name))).digest('hex');
  return Object.fromEntries(Object.entries(inputs).sort(([left], [right]) => left.localeCompare(right, 'en')));
}
async function run(name, args, environment) {
  const logPath = join(reportRoot, name + '.log'), log = createWriteStream(logPath, { flags: 'w', mode: 0o600 });
  const startedAt = new Date().toISOString(), started = Date.now();
  console.log(`Running ${name}…`);
  const result = await new Promise(accept => {
    const child = spawn(process.execPath, args, { cwd: root, env: environment, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGTERM'), name === 'public-browser' ? 300000 : 240000);
    child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false });
    child.once('error', () => { clearTimeout(timer); accept({ exitCode: 1, signal: null }); });
    child.once('close', (exitCode, signal) => { clearTimeout(timer); accept({ exitCode: exitCode ?? 1, signal }); });
  });
  await new Promise(accept => log.end(accept));
  console.log(`${name}: ${result.exitCode === 0 ? 'passed' : 'FAILED'} (${Date.now() - started} ms)`);
  return { name, command: ['node', ...args], startedAt, durationMs: Date.now() - started, ...result,
    log: relative(root, logPath).replaceAll('\\', '/') };
}
async function verify() {
  const report = { startedAt: new Date().toISOString(), outcome: 'running', scope: 'Local automated application acceptance; not full requirements or release acceptance',
    inputs: await inputIdentity(), stages: [], remainingGates: ['Nontext or standalone-resource/unlinked-note literal coverage and external copies', 'Real-device/PWA, screen-reader and target-host performance acceptance',
      'Content rights/location/tariff evidence', 'Production deployment and independent off-host removal-ledger recovery'] };
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(TINGO_|PUBLIC_SITE_URL$|NODE_OPTIONS$)/i.test(key)));
  environment.ASTRO_TELEMETRY_DISABLED = '1';
  const save = () => writeFile(join(reportRoot, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  await save();
  try {
    for (const [name, args] of stages) {
      const result = await run(name, args, environment); report.stages.push(result); await save();
      if (result.exitCode !== 0) { report.outcome = 'failed'; process.exitCode = 1; return; }
    }
    if (JSON.stringify(report.inputs) !== JSON.stringify(await inputIdentity())) throw new Error('Acceptance source changed during execution');
    report.outcome = 'passed';
  } finally { report.finishedAt = new Date().toISOString(); if (report.outcome === 'running') report.outcome = 'failed'; await save(); }
  console.log('Application acceptance passed. Manual and functional gates remain in docs/05-delivery/application-readiness.md.');
}
async function main() {
  if (process.argv.length !== 2) throw new Error('Application acceptance takes no arguments');
  await mkdir(reportRoot, { recursive: true, mode: 0o700 });
  const lock = join(reportRoot, '.run-lock'); await mkdir(lock, { mode: 0o700 });
  try { await verify(); } finally { await rmdir(lock); }
}
main().catch(() => { console.error('Application acceptance failed. Inspect .cache/application-acceptance/report.json and its private stage logs.'); process.exitCode = 1; });
