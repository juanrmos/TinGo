import { Pool, type PoolConfig } from 'pg';
import type { PostgresDatabase } from './database.ts';
import { verifyRemovalRestore } from './removal-restore.ts';

interface RuntimeDatabaseConfig {
  readonly connectionString: string;
  readonly databaseName: string;
  readonly max: number;
  readonly ssl: PoolConfig['ssl'];
  readonly removalManifestDirectory?: string;
}

export function createRuntimeDatabase(config: RuntimeDatabaseConfig) {
  const pool=new Pool({ connectionString:config.connectionString,max:config.max,ssl:config.ssl,
    connectionTimeoutMillis:5000,idleTimeoutMillis:30000,statement_timeout:10000,lock_timeout:3000,
    application_name:'tingo_public_server',options:'-c timezone=UTC' });
  pool.on('error',()=>{ /* No driver details or credentials in public responses/logs. */ });
  let checked: Promise<void> | undefined;
  const database: PostgresDatabase={ async query(sql: string,values: unknown[]) {
    checked??=(async()=>{
      const { rows:[row] }=await pool.query(`SELECT current_database() AS name,
        r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls AS privileged,
        pg_has_role(current_user,'tingo_runtime','member') AS runtime,
        pg_has_role(current_user,'tingo_migrator','member') AS migrator,
        has_table_privilege(current_user,'public.accounts','SELECT,INSERT,UPDATE,DELETE') AS private_access
        FROM pg_roles r WHERE r.rolname=current_user`);
      if (!row || row.name!==config.databaseName || row.privileged || !row.runtime || row.migrator || row.private_access) throw new Error('Unsafe runtime database identity');
      if (config.removalManifestDirectory) await verifyRemovalRestore(pool, config.removalManifestDirectory);
    })().catch((error)=>{ checked=undefined;throw error; });
    await checked;
    const available=(await pool.query('SELECT tingo_review.removal_runtime_available() AS available')).rows[0];
    if (available?.available!==true) throw new Error('Removal maintenance in progress');
    return pool.query(sql,values);
  } };
  return { database,close:()=>pool.end() };
}
