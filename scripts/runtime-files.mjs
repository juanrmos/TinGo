import { constants, openSync, closeSync, fstatSync, lstatSync, readSync } from 'node:fs';
import { isAbsolute } from 'node:path';

const inputs = [
  ['TINGO_DATABASE_URL', 8192, false],
  ['TINGO_AUTH_SECRET', 512, false],
  ['TINGO_DATABASE_CA', 65536, true]
];

function readBoundedFile(path, limit) {
  if (!isAbsolute(path) || !lstatSync(path).isFile()) throw new Error();
  const descriptor = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = fstatSync(descriptor);
    if (!before.isFile() || before.size < 1 || before.size > limit) throw new Error();
    const buffer = Buffer.alloc(limit + 1);
    let length = 0, count;
    do {
      count = readSync(descriptor, buffer, length, buffer.length - length, null);
      length += count;
    } while (count && length < buffer.length);
    const after = fstatSync(descriptor);
    if (length !== before.size || length > limit || before.size !== after.size || before.mtimeMs !== after.mtimeMs) throw new Error();
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, length));
  } finally { closeSync(descriptor); }
}

// Resolve once at process startup. These values never enter build arguments.
export function resolveRuntimeFiles(environment) {
  const resolved = { ...environment };
  for (const [name, limit, multiline] of inputs) {
    const path = environment[name + '_FILE'];
    if (path === undefined) continue;
    if (environment[name] !== undefined) throw new Error('Conflicting runtime input');
    try {
      let value = readBoundedFile(path, limit);
      if (!multiline) value = value.replace(/\r?\n$/, '');
      if (!value.trim() || value.includes('\0') || (!multiline && (value !== value.trim() || /[\u0000-\u001f\u007f]/.test(value)))) throw new Error();
      resolved[name] = value;
    } catch { throw new Error('Invalid runtime file input'); }
  }
  return resolved;
}
