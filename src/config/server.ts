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
