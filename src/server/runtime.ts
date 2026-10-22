import { Pool } from 'pg';
import { createPublicStore } from '../infrastructure/postgres/public-store.ts';

export function serverConfig(env: Record<string,string | undefined>) {
  if (!env.TINGO_DATABASE_URL || !env.TINGO_DATABASE_NAME || !env.TINGO_ORIGIN) throw new Error('Connected server configuration is incomplete');
  const database=new URL(env.TINGO_DATABASE_URL),origin=new URL(env.TINGO_ORIGIN);
  const loopback=['127.0.0.1','localhost','[::1]'].includes(database.hostname);
  if (!['postgres:','postgresql:'].includes(database.protocol) || decodeURIComponent(database.pathname.slice(1))!==env.TINGO_DATABASE_NAME ||
      !database.username || [...database.searchParams.keys()].some((key)=>!['application_name'].includes(key))) throw new Error('Invalid explicit database target');
  if (origin.origin!==env.TINGO_ORIGIN || origin.username || origin.password ||
      (origin.protocol!=='https:' && !(origin.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(origin.hostname)))) throw new Error('Invalid server origin');
  const max=env.TINGO_POOL_MAX===undefined?4:Number(env.TINGO_POOL_MAX);
  if (!Number.isInteger(max) || max<1 || max>10) throw new Error('Invalid connection budget');
  return { connectionString:database.href,databaseName:env.TINGO_DATABASE_NAME,origin:origin.origin,max,
    ssl:loopback?false:{ rejectUnauthorized:true },mediaRoot:env.TINGO_MEDIA_ROOT };
}

export function createRuntime(env: Record<string,string | undefined>) {
  const config=serverConfig(env);
  const pool=new Pool({ connectionString:config.connectionString,max:config.max,ssl:config.ssl,
    connectionTimeoutMillis:5000,idleTimeoutMillis:30000,statement_timeout:10000,lock_timeout:3000,
    application_name:'tingo_public_server',options:'-c timezone=UTC' });
  pool.on('error',()=>{ /* No driver details or credentials in public responses/logs. */ });
  let checked: Promise<void> | undefined;
  const database={ async query(sql: string,values: unknown[]) {
    checked??=(async()=>{
      const { rows:[row] }=await pool.query(`SELECT current_database() AS name,
        r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls AS privileged,
        pg_has_role(current_user,'tingo_runtime','member') AS runtime,
        pg_has_role(current_user,'tingo_migrator','member') AS migrator,
        has_table_privilege(current_user,'public.accounts','SELECT,INSERT,UPDATE,DELETE') AS private_access
        FROM pg_roles r WHERE r.rolname=current_user`);
      if (!row || row.name!==config.databaseName || row.privileged || !row.runtime || row.migrator || row.private_access) throw new Error('Unsafe runtime database identity');
    })().catch((error)=>{ checked=undefined;throw error; });
    await checked;
    return pool.query(sql,values);
  } };
  return { config,store:createPublicStore(database),close:()=>pool.end() };
}

let runtime: ReturnType<typeof createRuntime> | undefined;
export function getRuntime() { return runtime??=createRuntime(process.env); }
