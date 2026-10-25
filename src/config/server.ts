import { isAbsolute } from 'node:path';
import { X509Certificate } from 'node:crypto';

function databaseCa(value: string | undefined) {
  if (value === undefined) return undefined;
  try {
    if (Buffer.byteLength(value, 'utf8') > 65536) throw new Error();
    const certificates = value.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
    if (!certificates.length || value.replace(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g, '').trim()) throw new Error();
    for (const certificate of certificates) new X509Certificate(certificate);
    return value;
  } catch { throw new Error('Invalid database CA configuration'); }
}

export function serverConfig(env: Record<string,string | undefined>) {
  if (env.TINGO_STORAGE_DATASET_ID !== undefined &&
      (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(env.TINGO_STORAGE_DATASET_ID) ||
       !env.TINGO_MEDIA_ROOT || !isAbsolute(env.TINGO_MEDIA_ROOT) || !env.TINGO_REMOVAL_MANIFEST_DIR)) {
    throw new Error('Invalid connected storage configuration');
  }
  if (env.TINGO_REMOVAL_MANIFEST_DIR !== undefined && (!env.TINGO_REMOVAL_MANIFEST_DIR.trim() || !isAbsolute(env.TINGO_REMOVAL_MANIFEST_DIR))) throw new Error('Removal manifest directory must be absolute');
  if (env.TINGO_AUTH_ENABLED!==undefined && !['0','1'].includes(env.TINGO_AUTH_ENABLED)) throw new Error('Invalid authentication setting');
  const authEnabled=env.TINGO_AUTH_ENABLED==='1';
  if (authEnabled && (!env.TINGO_AUTH_SECRET || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(env.TINGO_AUTH_SECRET))) throw new Error('Invalid authentication secret');
  if (!env.TINGO_DATABASE_URL || !env.TINGO_DATABASE_NAME || !env.TINGO_ORIGIN) throw new Error('Connected server configuration is incomplete');
  const database=new URL(env.TINGO_DATABASE_URL),origin=new URL(env.TINGO_ORIGIN);
  const loopback=['127.0.0.1','localhost','[::1]'].includes(database.hostname);
  const ca = databaseCa(env.TINGO_DATABASE_CA);
  if (!['postgres:','postgresql:'].includes(database.protocol) || decodeURIComponent(database.pathname.slice(1))!==env.TINGO_DATABASE_NAME ||
      !database.username || [...database.searchParams.keys()].some((key)=>!['application_name'].includes(key))) throw new Error('Invalid explicit database target');
  if (origin.origin!==env.TINGO_ORIGIN || origin.username || origin.password ||
      (origin.protocol!=='https:' && !(origin.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(origin.hostname)))) throw new Error('Invalid server origin');
  const max=env.TINGO_POOL_MAX===undefined?4:Number(env.TINGO_POOL_MAX);
  if (!Number.isInteger(max) || max<1 || max>10) throw new Error('Invalid connection budget');
  return { connectionString:database.href,databaseName:env.TINGO_DATABASE_NAME,origin:origin.origin,max,
    ssl:ca ? { rejectUnauthorized:true,ca,minVersion:'TLSv1.2' as const } : loopback?false:{ rejectUnauthorized:true },mediaRoot:env.TINGO_MEDIA_ROOT,removalManifestDirectory:env.TINGO_REMOVAL_MANIFEST_DIR,
    storageDatasetId:env.TINGO_STORAGE_DATASET_ID,auth:authEnabled?{ secret:env.TINGO_AUTH_SECRET! }:undefined };
}
