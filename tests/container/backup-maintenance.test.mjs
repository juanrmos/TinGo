import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('../../', import.meta.url)), context = process.env.TINGO_DOCKER_CONTEXT || 'desktop-linux';
async function docker(args) {
  return new Promise((accept, reject) => {
    const child = spawn('docker', ['--context', context, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '', errors = '';
    const timer = setTimeout(() => child.kill(), 60000);
    child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { errors += chunk; });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) accept(output.trim());
      else reject(new Error(args[0] === 'start' ? output + errors : 'Owned backup test Docker operation failed'));
    });
  });
}
test('offline backup, S3 contract, encryption/recovery and reviewed expiry run on Linux with a read-only source mount', { timeout: 90000 }, async () => {
  const image = process.env.TINGO_BACKUP_TEST_IMAGE;
  assert.match(image ?? '', /^[A-Za-z0-9][A-Za-z0-9_./:@-]{0,255}$/, 'Set TINGO_BACKUP_TEST_IMAGE to an existing reviewed connected image; no image is pulled');
  const cache = resolve(root, '.cache'); await mkdir(cache, { recursive: true });
  const fixture = await mkdtemp(join(cache, 'backup-maintenance-linux-'));
  let container;
  try {
    const files = ['package.json', 'scripts/runtime-files.mjs', 'src/config/server.ts',
      'src/domain/backup/retention.ts', 'src/domain/catalog/removal-manifest.ts',
      'src/infrastructure/backup/archive-files.ts', 'src/infrastructure/backup/retention-files.ts',
      'src/infrastructure/backup/encrypted-files.ts', 'tools/database/backup-encryption.mjs', 'tests/unit/backup/encrypted-backup.test.mjs',
      'src/infrastructure/backup/s3-client.ts', 'src/infrastructure/backup/s3-files.ts',
      'tools/database/backup-transfer.mjs', 'tests/unit/backup/s3-transfer.test.mjs',
      'src/infrastructure/removal/cleanup-files.ts', 'src/infrastructure/removal/manifest-files.ts',
      'src/infrastructure/postgres/removal-restore.ts', 'tools/database/roles.mjs', 'tools/database/backup.mjs',
      'tools/database/backup-maintenance.mjs', 'tests/unit/backup/coordinated-backup.test.mjs', 'tests/unit/backup/retention.test.mjs'];
    for (const file of files) {
      const target = join(fixture, file); await mkdir(dirname(target), { recursive: true }); await copyFile(join(root, file), target);
    }
    const name = 'tingo-backup-maintenance-' + randomUUID();
    container = await docker(['create', '--pull', 'never', '--name', name, '--label', 'dev.tingo.purpose=backup-maintenance-test',
      '--read-only', '--network', 'none', '--user', '1000:1000', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true',
      '--tmpfs', '/tmp:rw,noexec,nosuid,size=96m', '--memory', '256m', '--pids-limit', '64', '--workdir', '/app/operational-fixture',
      '--mount', `type=bind,source=${fixture},target=/app/operational-fixture,readonly`, '--entrypoint', 'node', image,
      '--test', '--test-concurrency=1', '--test-reporter=tap', 'tests/unit/backup/coordinated-backup.test.mjs', 'tests/unit/backup/retention.test.mjs',
      'tests/unit/backup/encrypted-backup.test.mjs', 'tests/unit/backup/s3-transfer.test.mjs']);
    assert.match(container, /^[0-9a-f]{64}$/);
    const output = await docker(['start', '--attach', container]);
    const state = JSON.parse(await docker(['inspect', container, '--format', '{{json .State}}']));
    assert.equal(state.ExitCode, 0, output); assert.match(output, /# fail 0\b/);
    const tests = Number(output.match(/# tests (\d+)/)?.[1]), passed = Number(output.match(/# pass (\d+)/)?.[1]);
    assert.ok(tests > 0); assert.equal(passed, tests);
    const imageId = await docker(['image', 'inspect', image, '--format', '{{.Id}}']);
    await writeFile(join(cache, 'backup-maintenance-linux-report.json'), JSON.stringify({ image, imageId,
      tests, passed, readOnlySource: true, network: 'none', user: '1000:1000' }, null, 2));
  } finally {
    if (container) {
      const labels = JSON.parse(await docker(['inspect', container, '--format', '{{json .Config.Labels}}']));
      assert.equal(labels['dev.tingo.purpose'], 'backup-maintenance-test'); await docker(['rm', '--force', container]);
    }
    assert.equal(dirname(resolve(fixture)), cache); assert.match(basename(fixture), /^backup-maintenance-linux-/);
    await rm(fixture, { recursive: true, force: true });
  }
});
