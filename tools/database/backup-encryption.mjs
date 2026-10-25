import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportEncryptedBackup, verifyEncryptedBackup, recoverEncryptedBackup } from '../../src/infrastructure/backup/encrypted-files.ts';

async function main() {
  const [action, id, ...extra] = process.argv.slice(2), env = process.env;
  if (extra.length || !['export', 'verify', 'recover'].includes(action)) throw new Error('Invalid encrypted backup arguments');
  const options = { id, datasetId: env.TINGO_STORAGE_DATASET_ID, encryptedRoot: env.TINGO_BACKUP_ENCRYPTED_ROOT,
    keyFile: env.TINGO_BACKUP_KEY_FILE, offline: env.TINGO_BACKUP_OFFLINE === '1' };
  if (action === 'verify') return verifyEncryptedBackup(options);
  if (action === 'recover') return recoverEncryptedBackup({ ...options, recoveryRoot: env.TINGO_BACKUP_RECOVERY_ROOT });
  return exportEncryptedBackup({ ...options, backupRoot: env.TINGO_BACKUP_ROOT,
    mediaRoot: env.TINGO_MEDIA_ROOT, ledgerRoot: env.TINGO_REMOVAL_MANIFEST_DIR });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('Encrypted backup command failed; inspect private paths, key, identity, offline writers and incomplete attempts. Preserve the independent removal ledger for database recovery.');
  process.exitCode = 1;
});
