import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createUploadImages } from '../../../src/infrastructure/media/upload-images.ts';
import { MAX_UPLOAD_BYTES } from '../../../src/domain/catalog/media-policy.ts';

test('isolated decoder auto-orients, bounds derivatives and removes EXIF/ICC without upscaling', async (t) => {
  const root = await mkdtemp(resolve('.cache/upload-decoder-')); assert.ok(root.startsWith(resolve('.cache') + sep)); t.after(() => rm(root, { recursive: true, force: true }));
  const processor = createUploadImages(root);
  const input = await sharp({ create: { width: 800, height: 1200, channels: 3, background: '#336655' } })
    .withMetadata({ orientation: 6, exif: { IFD0: { Artist: 'Private synthetic author', ImageDescription: 'Private location evidence' } } }).jpeg().toBuffer();
  assert.ok((await sharp(input).metadata()).exif);
  const output = await processor.process(input, 'image/jpeg', 'jpg'), metadata = await sharp(output.bytes).metadata();
  assert.equal(output.width, 1200); assert.equal(output.height, 800); assert.equal(metadata.format, 'webp');
  assert.equal(metadata.exif, undefined); assert.equal(metadata.icc, undefined); assert.equal(metadata.orientation, undefined);
  const file = await processor.write(randomUUID(), output.bytes);
  assert.match(file.key, /^uploads\/[0-9a-f-]+\/[a-f0-9]{64}\.webp$/);
  assert.deepEqual((await processor.read(file.key)).bytes, Buffer.from(output.bytes));
  assert.deepEqual(await processor.write(file.key.split('/')[1], output.bytes), file);
  const large = await sharp({ create: { width: 2400, height: 1200, channels: 4, background: '#336655' } }).png().toBuffer();
  const resized = await processor.process(large, 'image/png', 'PNG');
  assert.equal(resized.width, 1600); assert.equal(resized.height, 800);
  const webp = await processor.process(output.bytes, 'image/webp', 'webp');
  assert.equal(webp.width, 1200); assert.equal(webp.height, 800);
  await assert.rejects(createUploadImages(resolve('public')).write(randomUUID(), output.bytes), (error) => error.code === 'temporarily_unavailable');
});

test('decoder rejects active/forged/corrupt/animated/oversized and undersized image inputs', async (t) => {
  const root = await mkdtemp(resolve('.cache/upload-negative-')); assert.ok(root.startsWith(resolve('.cache') + sep)); t.after(() => rm(root, { recursive: true, force: true }));
  const processor = createUploadImages(root);
  const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: 'red' } }).png().toBuffer();
  for (const [bytes, mime, ext] of [[Buffer.from('<svg onload="alert(1)"></svg>'), 'image/png', 'png'], [png, 'image/jpeg', 'jpg'], [png, 'image/png', 'webp'], [png.subarray(0, 20), 'image/png', 'png']])
    await assert.rejects(processor.process(bytes, mime, ext), (error) => ['invalid_image', 'unsupported_media_type'].includes(error.code));
  const small = await sharp({ create: { width: 400, height: 300, channels: 3, background: 'red' } }).webp().toBuffer();
  await assert.rejects(processor.process(small, 'image/webp', 'webp'), (error) => error.code === 'image_too_small');
  const frames = Buffer.concat([Buffer.alloc(800 * 600 * 3, 0), Buffer.alloc(800 * 600 * 3, 255)]);
  const animated = await sharp(frames, { raw: { width: 800, height: 1200, channels: 3, pageHeight: 600 } }).webp({ loop: 0, delay: [100, 100] }).toBuffer();
  assert.equal((await sharp(animated).metadata()).pages, 2);
  await assert.rejects(processor.process(animated, 'image/webp', 'webp'), (error) => error.code === 'invalid_image');
  const excessive = await sharp({ create: { width: 6400, height: 6400, channels: 3, background: 'red' } }).png().toBuffer();
  await assert.rejects(processor.process(excessive, 'image/png', 'png'), (error) => ['image_too_large', 'invalid_image'].includes(error.code));
  await assert.rejects(processor.process(Buffer.alloc(MAX_UPLOAD_BYTES + 1), 'image/png', 'png'), (error) => error.code === 'image_too_large');
});
