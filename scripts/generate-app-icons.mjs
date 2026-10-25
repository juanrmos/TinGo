import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

// Keep the existing map-pin shape inside the maskable icon's central safe area.
const source = fileURLToPath(new URL('../public/app-icons/icon.svg', import.meta.url));
for (const size of [180, 192, 512]) {
  const destination = fileURLToPath(new URL(`../public/app-icons/icon-${size}.png`, import.meta.url));
  await sharp(source).resize(size, size).flatten({ background: '#175e42' }).png().toFile(destination);
}
