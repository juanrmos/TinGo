import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createS3Client } from '../../src/infrastructure/backup/s3-client.ts';
import { uploadS3Backup, downloadS3Backup } from '../../src/infrastructure/backup/s3-files.ts';

async function main() {
  const [action, id, transferId, versionId, sha256, retainUntil, ...extra] = process.argv.slice(2), env = process.env;
  if (extra.length || !['upload', 'download'].includes(action) || action === 'upload' && transferId !== undefined ||
      action === 'download' && !retainUntil) throw new Error('Invalid S3 transfer arguments');
  const client = createS3Client({ executable: env.TINGO_AWS_CLI_PATH, profile: env.TINGO_BACKUP_S3_PROFILE,
    region: env.TINGO_BACKUP_S3_REGION, bucket: env.TINGO_BACKUP_S3_BUCKET, accountId: env.TINGO_BACKUP_S3_ACCOUNT_ID, prefix: env.TINGO_BACKUP_S3_PREFIX,
    retentionDays: Number(env.TINGO_BACKUP_S3_RETENTION_DAYS) });
  const options = { id, datasetId: env.TINGO_STORAGE_DATASET_ID, encryptedRoot: env.TINGO_BACKUP_ENCRYPTED_ROOT,
    keyFile: env.TINGO_BACKUP_KEY_FILE, scratchRoot: env.TINGO_BACKUP_TRANSFER_SCRATCH_ROOT };
  if (action === 'upload') return uploadS3Backup(options, client);
  return downloadS3Backup(options, client, { transferId, versionId, sha256, retainUntil });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('S3 backup transfer failed; inspect configured profile, private paths, versioning, retention and trusted checkpoint. Preserve incomplete attempts; no remote deletion was requested.');
  process.exitCode = 1;
});
