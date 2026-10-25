import { resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupUuid } from '../../src/domain/backup/retention.ts';
import { readRetentionPolicy, checkBackups, planBackupExpiry, expireBackups } from '../../src/infrastructure/backup/retention-files.ts';

async function main() {
  const [action, ...args] = process.argv.slice(2), env = process.env;
  if (!['check', 'plan', 'expire'].includes(action) || !backupUuid.test(env.TINGO_STORAGE_DATASET_ID ?? '') ||
      ['TINGO_BACKUP_ROOT', 'TINGO_MEDIA_ROOT', 'TINGO_REMOVAL_MANIFEST_DIR', 'TINGO_BACKUP_PLAN_DIR', 'TINGO_BACKUP_POLICY_FILE']
        .some(key => !env[key] || !isAbsolute(env[key]))) throw new Error('Explicit maintenance configuration required');
  const options = { datasetId: env.TINGO_STORAGE_DATASET_ID, backupRoot: env.TINGO_BACKUP_ROOT,
    mediaRoot: env.TINGO_MEDIA_ROOT, ledgerRoot: env.TINGO_REMOVAL_MANIFEST_DIR, planRoot: env.TINGO_BACKUP_PLAN_DIR,
    policy: await readRetentionPolicy(env.TINGO_BACKUP_POLICY_FILE) };
  if (action === 'check' && args.length === 0) {
    const result = await checkBackups(options);
    if (!result.healthy) process.exitCode = 1;
    return result;
  }
  if (action === 'plan' && args.length === 0) return planBackupExpiry(options);
  if (action === 'expire' && args.length === 2) return expireBackups(options, args[0], args[1], env.TINGO_BACKUP_OFFLINE === '1');
  throw new Error('Invalid maintenance arguments');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.error('Backup maintenance failed; inspect policy, verified inventory, locks and pending expiry. No services were started or stopped.');
  process.exitCode = 1;
});
