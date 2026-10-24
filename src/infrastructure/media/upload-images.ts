import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, join } from 'node:path';
import { MediaError, type MediaProcessor } from '../../application/catalog/media-service.ts';
import { MAX_UPLOAD_BYTES } from '../../domain/catalog/media-policy.ts';
import { readApprovedImage } from './approved-images.ts';

export function createUploadImages(root: string, worker = resolve('scripts/media/process-image.mjs')): MediaProcessor {
  return {
    process(bytes, mime, extension) {
      return new Promise((accept, reject) => {
        const child = spawn(process.execPath, ['--max-old-space-size=128', worker, mime, extension], {
          windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
          env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'production' }
        });
        const output: Buffer[] = []; let length = 0, failure = '', settled = false;
        const finish = (error?: MediaError) => { if (settled) return false; settled = true; clearTimeout(timer); if (error) reject(error); return true; };
        const timer = setTimeout(() => { if (finish(new MediaError('request_timeout'))) child.kill(); }, 15000);
        child.stdout.on('data', (chunk: Buffer) => { length += chunk.length; if (length > MAX_UPLOAD_BYTES + 256) { if (finish(new MediaError('image_too_large'))) child.kill(); } else output.push(chunk); });
        child.stderr.on('data', (chunk) => { if (failure.length < 256) failure += String(chunk); });
        child.stdin.on('error', () => {});
        child.on('error', () => finish(new MediaError('temporarily_unavailable')));
        child.on('close', (code) => {
          if (settled) return;
          if (code !== 0) {
            const known = ['invalid_image', 'unsupported_media_type', 'image_too_small', 'image_too_large'] as const;
            finish(new MediaError(known.find((value) => value === failure) ?? 'invalid_image')); return;
          }
          try {
            const buffer = Buffer.concat(output), separator = buffer.indexOf(10);
            if (separator < 0 || separator > 128) throw new Error('Invalid decoder response');
            const info = JSON.parse(buffer.subarray(0, separator).toString('utf8'));
            if (!Number.isInteger(info.width) || !Number.isInteger(info.height)) throw new Error('Invalid decoder dimensions');
            if (finish()) accept({ bytes: buffer.subarray(separator + 1), width: info.width, height: info.height });
          } catch { finish(new MediaError('invalid_image')); }
        });
        child.stdin.end(bytes);
      });
    },
    async write(id, bytes) {
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw new MediaError('invalid_input');
      const base = await realpath(root); let directory = base;
      for (const surface of ['public', 'dist', '.cache/connected-dist/client', '.cache/release-public']) {
        const boundary = await realpath(resolve(surface)).catch(() => resolve(surface));
        const child = relative(boundary, base);
        if (!child || !child.startsWith('..') && !isAbsolute(child)) throw new MediaError('temporarily_unavailable');
      }
      for (const segment of ['uploads', id]) {
        const next = join(directory, segment); await mkdir(next, { recursive: true, mode: 0o700 }); directory = await realpath(next);
        const child = relative(base, directory); if (!child || child.startsWith('..') || isAbsolute(child)) throw new MediaError('temporarily_unavailable');
      }
      const hash = createHash('sha256').update(bytes).digest('hex'), key = `uploads/${id}/${hash}.webp`;
      try { await writeFile(join(directory, hash + '.webp'), bytes, { flag: 'wx', mode: 0o600 }); }
      catch (error) {
        if ((error as { code?: string }).code !== 'EEXIST') throw error;
        const current = await readApprovedImage(base, key);
        if (createHash('sha256').update(current.bytes).digest('hex') !== hash) throw new MediaError('conflict');
      }
      return { key, hash };
    },
    read: (key) => readApprovedImage(root, key)
  };
}
