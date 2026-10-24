// Isolated decoder. Only bounded bytes/MIME/extension enter this child; no DB
// credentials, user filenames, remote fetches or filesystem writes are needed.
import sharp from 'sharp';
import { imageFormat, validateImageSignature, MAX_UPLOAD_BYTES, MAX_IMAGE_PIXELS, MAX_DERIVATIVE_EDGE, MediaPolicyError } from '../../src/domain/catalog/media-policy.ts';
sharp.cache(false); sharp.concurrency(1);
try {
  const chunks = []; let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length; if (length > MAX_UPLOAD_BYTES) throw new MediaPolicyError('image_too_large'); chunks.push(chunk);
  }
  const input = Buffer.concat(chunks), format = imageFormat(process.argv[2], process.argv[3]); validateImageSignature(input, format);
  const decoder = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: 'warning', sequentialRead: true });
  const metadata = await decoder.metadata();
  if (metadata.format !== format || (metadata.pages ?? 1) !== 1 || !metadata.width || !metadata.height) throw new MediaPolicyError('invalid_image');
  if (metadata.width * metadata.height > MAX_IMAGE_PIXELS) throw new MediaPolicyError('image_too_large');
  const { data, info } = await decoder.rotate().resize({ width: MAX_DERIVATIVE_EDGE, height: MAX_DERIVATIVE_EDGE, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb').webp({ quality: 85, effort: 4 }).toBuffer({ resolveWithObject: true });
  if (info.width < 640 || info.height < 360) throw new MediaPolicyError('image_too_small');
  if (data.length > MAX_UPLOAD_BYTES) throw new MediaPolicyError('image_too_large');
  process.stdout.write(JSON.stringify({ width: info.width, height: info.height }) + '\n'); process.stdout.write(data);
} catch (error) {
  process.stderr.write(error instanceof MediaPolicyError ? error.code : 'invalid_image'); process.exitCode = 1;
}
