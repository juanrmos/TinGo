import { spawn } from 'node:child_process';
import { lstat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

export interface S3Configuration {
  executable: string; profile: string; region: string; bucket: string; accountId: string; prefix: string; retentionDays: number;
}
export interface S3Client {
  configuration: S3Configuration;
  check(): Promise<void>;
  put(key: string, source: string, sha256: string, retainUntil: string): Promise<string>;
  get(key: string, versionId: string, destination: string, maxBytes: number, retainUntil: string): Promise<void>;
}
export type AwsRunner = (executable: string, args: string[], environment: NodeJS.ProcessEnv) => Promise<unknown>;
export function s3Configuration(value: S3Configuration): S3Configuration {
  if (!isAbsolute(value.executable) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value.profile) ||
      !/^(us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+-\d$/.test(value.region) || !/^\d{12}$/.test(value.accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(value.bucket) ||
      !/^[a-z0-9][a-z0-9/_-]{0,127}$/.test(value.prefix) || value.prefix.split('/').some(part => !part) ||
      !Number.isInteger(value.retentionDays) || value.retentionDays < 30 || value.retentionDays > 3650) throw new Error('Explicit S3 backup configuration required');
  return { executable: value.executable, profile: value.profile, region: value.region, bucket: value.bucket, accountId: value.accountId,
    prefix: value.prefix, retentionDays: value.retentionDays };
}
export function s3Version(value: unknown): string {
  if (typeof value !== 'string' || value === 'null' || !/^[A-Za-z0-9._~+/=-]{1,1024}$/.test(value)) throw new Error('Versioned S3 object required');
  return value;
}
export async function runAwsCommand(executable: string, args: string[], environment: NodeJS.ProcessEnv, timeoutMs = 15 * 60 * 1000): Promise<unknown> {
  const info = await lstat(executable);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) throw new Error('Regular reviewed AWS CLI executable required');
  return new Promise((accept, reject) => {
    const child = spawn(executable, args, { env: environment, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks: Buffer[] = []; let bytes = 0, failed = false;
    const timer = setTimeout(() => { failed = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > 2 * 1024 * 1024) { failed = true; child.kill('SIGKILL'); } else chunks.push(chunk);
    });
    child.once('error', () => { clearTimeout(timer); reject(new Error('S3 client execution failed')); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code !== 0 || failed) return reject(new Error('S3 client execution failed'));
      try { accept(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Invalid S3 client response')); }
    });
  });
}
export function createS3Client(input: S3Configuration, run: AwsRunner = runAwsCommand): S3Client {
  const configuration = s3Configuration(input), { executable, profile, region, bucket } = configuration;
  // Use an explicitly reviewed profile, never ambient access keys, endpoint
  // overrides, debug flags or application credentials inherited by accident.
  const environment: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(AWS_|TINGO_|PG|NODE_OPTIONS$)/i.test(key)));
  Object.assign(environment, { AWS_PROFILE: profile, AWS_REGION: region, AWS_DEFAULT_REGION: region, AWS_MAX_ATTEMPTS: '1',
    AWS_EC2_METADATA_DISABLED: 'true', AWS_CLI_AUTO_PROMPT: 'off', AWS_PAGER: '' });
  const base = ['--profile', profile, '--region', region, '--endpoint-url', `https://s3.${region}.amazonaws.com`,
    '--no-cli-pager', '--output', 'json', '--cli-connect-timeout', '10', '--cli-read-timeout', '60', 's3api'];
  async function invoke(operation: string, args: string[] = []) {
    return await run(executable, [...base, operation, '--bucket', bucket, '--expected-bucket-owner', configuration.accountId, ...args], environment) as Record<string, unknown>;
  }
  function objectKey(key: string) {
    if (!key.startsWith(configuration.prefix + '/') || !/^[a-z0-9/_.-]{1,1024}$/.test(key) ||
        key.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid S3 backup object key');
    return key;
  }
  return {
    configuration,
    async check() {
      const versioning = await invoke('get-bucket-versioning');
      if (versioning.Status !== 'Enabled') throw new Error('S3 bucket versioning must be enabled');
      const lock = await invoke('get-object-lock-configuration');
      if ((lock.ObjectLockConfiguration as Record<string, unknown>)?.ObjectLockEnabled !== 'Enabled') throw new Error('S3 Object Lock must be enabled');
      const access = (await invoke('get-public-access-block')).PublicAccessBlockConfiguration as Record<string, unknown>;
      if (!access || ['BlockPublicAcls', 'IgnorePublicAcls', 'BlockPublicPolicy', 'RestrictPublicBuckets'].some(key => access[key] !== true)) throw new Error('S3 public access must be blocked');
    },
    async put(key, source, sha256, retainUntil) {
      if (!isAbsolute(source) || !/^[0-9a-f]{64}$/.test(sha256) || !Number.isFinite(Date.parse(retainUntil))) throw new Error('Invalid S3 upload');
      const checksum = Buffer.from(sha256, 'hex').toString('base64');
      const result = await invoke('put-object', ['--key', objectKey(key), '--body', source, '--if-none-match', '*',
        '--checksum-algorithm', 'SHA256', '--checksum-sha256', checksum, '--object-lock-mode', 'GOVERNANCE',
        '--object-lock-retain-until-date', retainUntil]);
      if (result.ChecksumSHA256 !== checksum) throw new Error('S3 upload checksum acknowledgement required');
      return s3Version(result.VersionId);
    },
    async get(key, versionId, destination, maxBytes, retainUntil) {
      if (!isAbsolute(destination) || !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 5_000_000_000) throw new Error('Invalid bounded S3 download');
      const result = await invoke('get-object', ['--key', objectKey(key), '--version-id=' + s3Version(versionId),
        '--range', `bytes=0-${maxBytes}`, destination]);
      if (result.VersionId !== versionId || !Number.isSafeInteger(result.ContentLength) || (result.ContentLength as number) > maxBytes ||
          !['GOVERNANCE', 'COMPLIANCE'].includes(result.ObjectLockMode as string) ||
          typeof result.ObjectLockRetainUntilDate !== 'string' || !Number.isFinite(Date.parse(retainUntil)) ||
          !(Date.parse(result.ObjectLockRetainUntilDate) >= Date.parse(retainUntil))) throw new Error('S3 object version/retention mismatch');
    }
  };
}
