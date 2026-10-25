import { copyFile, mkdir, mkdtemp } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const policy = JSON.parse(readFileSync(new URL('../src/config/public-media.json', import.meta.url), 'utf8'));

// A fresh allowlisted public directory prevents local evaluation media and stale
// files from entering a distributable build. Originals remain available locally.
export async function preparePublicAssets(includeFixtureImages = true) {
  const cache = path.join(root, '.cache', 'release-public');
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(path.join(cache, 'build-'));
  for (const relative of ['manifest.webmanifest', 'app-icons/icon.svg',
    'app-icons/icon-180.png', 'app-icons/icon-192.png', 'app-icons/icon-512.png']) {
    const destination = path.join(directory, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, 'public', relative), destination);
  }
  for (const asset of includeFixtureImages ? policy.approvedImages : []) {
    if (!/^\/images\/places\/[a-z0-9-]+\.(jpg|webp|png)$/.test(asset)) {
      throw new Error('Invalid approved public asset path.');
    }
    const relative = asset.slice(1);
    const destination = path.join(directory, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, 'public', relative), destination);
  }
  return pathToFileURL(`${directory}${path.sep}`);
}
