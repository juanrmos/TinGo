import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import service from 'astro/assets/services/sharp';

// Exercise the Astro/Sharp boundary affected by the security override, without
// accepting untrusted input or introducing generated assets into the release.
test('the patched Sharp binary works with Astro 5 image transforms', async () => {
  assert.equal(sharp.versions.sharp, '0.35.5');
  const original = await readFile(new URL('../../../public/images/places/cueva-lechuzas.jpg', import.meta.url));
  for (const format of ['jpeg', 'webp', 'avif']) {
    const transformed = await service.transform(original, { width: 80, format }, {
      service: { config: { limitInputPixels: 268402689 } }
    });
    const metadata = await sharp(transformed.data).metadata();
    assert.equal(metadata.width, 80);
    assert.equal(metadata.format, format === 'avif' ? 'heif' : format);
  }
  console.log(`Verified native image libraries: ${JSON.stringify(sharp.versions)}`);
});
