import { createRuntimeDatabase } from '../infrastructure/postgres/runtime-database.ts';
import { createPublicStore } from '../infrastructure/postgres/public-store.ts';
import { serverConfig } from '../config/server.ts';

export function createRuntime(env: Record<string,string | undefined>) {
  const config=serverConfig(env);
  const { database,close }=createRuntimeDatabase(config);
  return { config,store:createPublicStore(database),close };
}

let runtime: ReturnType<typeof createRuntime> | undefined;
export function getRuntime() { return runtime??=createRuntime(process.env); }
