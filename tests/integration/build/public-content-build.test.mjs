import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));

test('isolated static build escapes descriptions, identifies fallback and excludes draft/private content', { timeout: 120000 }, async () => {
  const cache = path.join(root, '.cache', 'public-place-review');
  await mkdir(cache, { recursive: true });
  const fixture = await mkdtemp(path.join(cache, 'content-fixture-'));
  await cp(path.join(root, 'src'), path.join(fixture, 'src'), { recursive: true });
  await cp(path.join(root, 'public'), path.join(fixture, 'public'), { recursive: true });
  await writeFile(path.join(fixture, 'package.json'), '{"type":"module","private":true}\n');
  const fixtureConfig = path.join(fixture, 'content-test.config.mjs');
  await writeFile(fixtureConfig, "export default { output: 'static', site: 'https://tingo.example', trailingSlash: 'always', prefetch: false, devToolbar: { enabled: false } };\n");
  const places = JSON.parse(await readFile(path.join(fixture, 'src/data/places.json'), 'utf8'));
  // Test-only replacement lives in the ignored fixture copy, never in the real catalog.
  const hostileText = '<script>window.__testUnsafe=true</script> & "plain text"';
  places[0].description = hostileText;
  delete places[0].descriptionEn;
  places[0].privateEvidence = 'PRIVATE_EVIDENCE_SENTINEL';
  places[0].sources[0].privateEvidence = 'PRIVATE_SOURCE_SENTINEL';
  places[0].contacts = [{ id: 'test-only-phone', type: 'phone', number: '+12025550101', order: 0,
    privateEvidence: 'PRIVATE_CONTACT_SENTINEL' }];
  delete places[1].description;
  delete places[1].descriptionEn;
  places.push({ ...places[0], id: 'test-only-draft', status: 'draft', name: 'DRAFT_NAME_SENTINEL', description: 'DRAFT_TEXT_SENTINEL' });
  await writeFile(path.join(fixture, 'src/data/places.json'), JSON.stringify(places));

  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'node_modules/astro/astro.js'), 'build', '--root', fixture, '--config', './content-test.config.mjs'], {
      cwd: root, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('exit', (code) => resolve({ code, output }));
  });
  assert.equal(result.code, 0, result.output);
  const output = path.join(fixture, 'dist');
  const english = await readFile(path.join(output, 'en/places/sample-01/index.html'), 'utf8');
  assert.match(english, /This information is available in Spanish\./);
  assert.match(english, /<p lang="es">&lt;script&gt;window\.__testUnsafe=true&lt;\/script&gt;/);
  assert.match(english, /href="tel:\+12025550101"/);
  assert.match(english, /class="contact-number">\+12025550101</);
  const spanish = await readFile(path.join(output, 'es/places/sample-01/index.html'), 'utf8');
  assert.doesNotMatch(spanish, /This information is available in Spanish\./);
  const absent = await readFile(path.join(output, 'en/places/sample-02/index.html'), 'utf8');
  assert.doesNotMatch(absent, /<meta name="description"/);
  for (const locale of ['es', 'en']) {
    assert.deepEqual((await readdir(path.join(output, locale, 'places'))).sort(), places.filter((place) => place.status !== 'draft').map((place) => place.id).sort());
  }
  for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(html|json|js)$/.test(entry.name)) continue;
    const content = await readFile(path.join(entry.parentPath, entry.name), 'utf8');
    assert.doesNotMatch(content, /PRIVATE_EVIDENCE_SENTINEL|PRIVATE_SOURCE_SENTINEL|PRIVATE_CONTACT_SENTINEL|DRAFT_NAME_SENTINEL|DRAFT_TEXT_SENTINEL/);
  }
  console.log(`Isolated test build retained under ${path.relative(root, fixture)}`);
});
