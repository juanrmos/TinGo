import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Export small WebP files sized for 3x displays. Sources stay in
// public/app-icons/ (not shipped); outputs are bundled by Astro from
// src/assets/brand/. Logos are trimmed of their surrounding whitespace.
const sources = fileURLToPath(new URL('../public/app-icons/', import.meta.url));
const output = fileURLToPath(new URL('../src/assets/brand/', import.meta.url));
const images = [
  { source: 'tingo-navbar-logo-horizontal.png', name: 'logo-horizontal.webp', size: { height: 96 }, trim: true },
  { source: 'tingo-mark-circle.png', name: 'mark-circle.webp', size: { width: 264, height: 264, fit: 'contain', background: '#ffffff' }, trim: true }
];
await mkdir(output, { recursive: true });
for (const { source, name, size, trim, quality = 90 } of images) {
  let image = sharp(`${sources}${source}`);
  if (trim) image = image.trim({ background: '#ffffff', threshold: 12 });
  await image.resize(size).webp({ quality }).toFile(`${output}${name}`);
}
