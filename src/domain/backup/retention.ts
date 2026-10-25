export interface RetentionPolicy {
  format: 1; datasetId: string; keepLatest: number; minAgeDays: number; maxAgeHours: number; holdIds: string[];
}
export interface BackupAge { id: string; createdAt: string }
export const backupUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function retentionPolicy(value: unknown): RetentionPolicy {
  const keys = ['format', 'datasetId', 'keepLatest', 'minAgeDays', 'maxAgeHours', 'holdIds'];
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join(',') !== keys.sort().join(',')) throw new Error('Invalid backup policy');
  const row = value as RetentionPolicy;
  if (row.format !== 1 || typeof row.datasetId !== 'string' || !backupUuid.test(row.datasetId) || !Number.isInteger(row.keepLatest) || row.keepLatest < 2 || row.keepLatest > 1000 ||
      !Number.isInteger(row.minAgeDays) || row.minAgeDays < 1 || row.minAgeDays > 3650 ||
      !Number.isInteger(row.maxAgeHours) || row.maxAgeHours < 1 || row.maxAgeHours > 8760 ||
      !Array.isArray(row.holdIds) || row.holdIds.length > 1000 || row.holdIds.some(id => typeof id !== 'string' || !backupUuid.test(id)) ||
      new Set(row.holdIds).size !== row.holdIds.length) throw new Error('Invalid backup policy');
  return { format: 1, datasetId: row.datasetId, keepLatest: row.keepLatest, minAgeDays: row.minAgeDays,
    maxAgeHours: row.maxAgeHours, holdIds: [...row.holdIds].sort() };
}
export function backupTime(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) throw new Error('Invalid backup time');
  return Date.parse(value);
}
export function retentionCandidates(backups: BackupAge[], policy: RetentionPolicy, now: number) {
  if (!Number.isFinite(now) || backups.length > 1000 || new Set(backups.map(item => item.id)).size !== backups.length ||
      backups.some(item => !backupUuid.test(item.id) || backupTime(item.createdAt) > now)) throw new Error('Invalid backup inventory age');
  const ordered = [...backups].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  const retained = new Set([...ordered.slice(0, policy.keepLatest).map(item => item.id), ...policy.holdIds]);
  return ordered.filter(item => !retained.has(item.id) && now - backupTime(item.createdAt) >= policy.minAgeDays * 86400000).map(item => item.id).sort();
}
export function backupFreshness(backups: BackupAge[], policy: RetentionPolicy, now: number) {
  retentionCandidates(backups, policy, now);
  const newest = backups.map(item => backupTime(item.createdAt)).sort((a, b) => b - a)[0];
  return { healthy: backups.length >= policy.keepLatest && newest !== undefined && now - newest <= policy.maxAgeHours * 3600000,
    backups: backups.length, newestAgeHours: newest === undefined ? null : Math.floor((now - newest) / 3600000) };
}
