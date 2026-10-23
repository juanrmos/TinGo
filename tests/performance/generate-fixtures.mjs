// Test-only data. Never import these records into application source or publish them.
import { mkdir, writeFile } from 'node:fs/promises';
import { provinceRegion } from '../../src/data/province-region.ts';
import { DISCOVERY_CENTER } from '../../src/config/discovery.ts';

const output = new URL('../../.cache/performance/fixtures/', import.meta.url);
await mkdir(output, { recursive: true });
let seed = 20261019;
const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
const records = [];
const { west, east, south, north } = provinceRegion.bounds;
while (records.length < 200) {
  const clustered = records.length % 5 < 3;
  const point = clustered ? {
    latitude: DISCOVERY_CENTER.latitude + (random() - 0.5) * 0.04,
    longitude: DISCOVERY_CENTER.longitude + (random() - 0.5) * 0.04
  } : { latitude: south + random() * (north - south), longitude: west + random() * (east - west) };
  if (!provinceRegion.contains(point)) continue;
  const suffix = String(records.length + 1).padStart(3, '0');
  records.push({ id: `synthetic-${suffix}`, name: `SYNTHETIC TEST ONLY ${suffix}`, ...point });
}
for (const size of [30, 100, 200]) {
  await writeFile(new URL(`${size}.json`, output), JSON.stringify(records.slice(0, size)));
}
console.log('Created test-only nested 30/100/200 fixtures under .cache/performance/fixtures.');
