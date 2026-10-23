import { randomUUID } from 'node:crypto';
import type { AuthThrottle } from '../../application/identity/contracts.ts';
import type { PostgresDatabase } from './database.ts';

export function createPostgresAuthThrottle(database: PostgresDatabase): AuthThrottle {
  return {
    async canonicalEmail(email) {
      const row=(await database.query('SELECT lower($1::text) AS identity',[email])).rows[0];
      if (!row || typeof row.identity!=='string') throw new Error('Invalid identity normalization');
      return row.identity;
    },
    async begin(accountKey, ipKey) {
      const row=(await database.query('SELECT * FROM tingo_http.begin_attempt($1,$2,$3)',[randomUUID(),accountKey,ipKey])).rows[0];
      if (!row || !Number.isInteger(row.retry_after) || Number(row.retry_after)<0) throw new Error('Invalid throttle response');
      return { id:row.id===null?null:String(row.id),retryAfter:Number(row.retry_after) };
    },
    async finish(id,succeeded) {
      const row=(await database.query('SELECT tingo_http.finish_attempt($1,$2) AS finished',[id,succeeded])).rows[0];
      if (row?.finished!==true) throw new Error('Authentication reservation expired');
    },
  };
}
